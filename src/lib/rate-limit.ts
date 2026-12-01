import { NextResponse } from "next/server";

type BucketEntry = {
  count: number;
  resetAt: number;
};

type GlobalRateStore = {
  buckets: Map<string, BucketEntry>;
  lastCleanup: number;
};

const g = globalThis as unknown as { __spotayaRateLimit?: GlobalRateStore };
g.__spotayaRateLimit ??= { buckets: new Map(), lastCleanup: Date.now() };

export function getClientIp(request: Request): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp.slice(0, 64);
  return "local";
}

export type RateLimitResult = {
  ok: boolean;
  remaining: number;
  resetAfterSeconds: number;
};

/**
 * Fixed-window rate limiter.
 * Uses Upstash Redis REST API when `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` are set,
 * otherwise uses a bounded in-memory store (effective per Node/serverless warm instance).
 */
export async function checkRateLimit(opts: {
  key: string;
  limit: number;
  windowSeconds: number;
}): Promise<RateLimitResult> {
  const { key, limit, windowSeconds } = opts;

  // Optional distributed Upstash Redis REST rate limiting for multi-instance Vercel deployments
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (redisUrl && redisToken) {
    try {
      const fullKey = `spotaya:rl:${key}`;
      const res = await fetch(`${redisUrl.replace(/\/+$/, "")}/pipeline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${redisToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          ["INCR", fullKey],
          ["TTL", fullKey],
        ]),
        cache: "no-store",
        signal: AbortSignal.timeout(1500),
      });
      if (res.ok) {
        const data = (await res.json()) as Array<{ result?: number }>;
        const count = Number(data[0]?.result ?? 1);
        let ttl = Number(data[1]?.result ?? -1);
        if (ttl < 0) {
          await fetch(`${redisUrl.replace(/\/+$/, "")}/expire/${encodeURIComponent(fullKey)}/${windowSeconds}`, {
            method: "POST",
            headers: { Authorization: `Bearer ${redisToken}` },
            cache: "no-store",
            signal: AbortSignal.timeout(1500),
          });
          ttl = windowSeconds;
        }
        return {
          ok: count <= limit,
          remaining: Math.max(0, limit - count),
          resetAfterSeconds: Math.max(1, ttl),
        };
      }
    } catch {
      // Fall back to in-memory limiter if Upstash is temporarily unreachable
    }
  }

  const now = Date.now();
  const store = g.__spotayaRateLimit!;

  // Periodic cleanup of expired buckets to keep memory bounded
  if (now - store.lastCleanup > 60_000 || store.buckets.size > 5000) {
    for (const [k, v] of store.buckets.entries()) {
      if (v.resetAt <= now) store.buckets.delete(k);
    }
    store.lastCleanup = now;
  }

  const existing = store.buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    store.buckets.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    return {
      ok: true,
      remaining: Math.max(0, limit - 1),
      resetAfterSeconds: windowSeconds,
    };
  }

  existing.count += 1;
  const resetAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
  return {
    ok: existing.count <= limit,
    remaining: Math.max(0, limit - existing.count),
    resetAfterSeconds,
  };
}

export function rateLimitExceededResponse(resetAfterSeconds: number) {
  return NextResponse.json(
    {
      error: "rate_limited",
      message: "Too many requests. Please try again shortly.",
      retryAfter: resetAfterSeconds,
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(resetAfterSeconds),
      },
    },
  );
}

/** Test helper to clear in-memory rate-limit buckets. */
export function resetRateLimitStore() {
  g.__spotayaRateLimit?.buckets.clear();
}
