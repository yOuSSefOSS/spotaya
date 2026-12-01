import { NextResponse } from "next/server";
import { loadPricingContext } from "@/lib/catalog";
import { priceCart } from "@/lib/pricing";
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from "@/lib/rate-limit";
import { priceCartSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = await checkRateLimit({
    key: `cart:price:${ip}`,
    limit: 120,
    windowSeconds: 60,
  });
  if (!rl.ok) {
    return rateLimitExceededResponse(rl.resetAfterSeconds);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = priceCartSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid cart payload", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const ctx = await loadPricingContext({
    promoCode: parsed.data.promoCode,
    governorateCode: parsed.data.governorateCode,
  });

  const priced = priceCart(
    {
      items: parsed.data.items,
      promoCode: parsed.data.promoCode,
      freeGameProductId: parsed.data.freeGameProductId,
    },
    ctx,
  );

  return NextResponse.json(priced);
}
