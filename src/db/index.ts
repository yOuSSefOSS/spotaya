import fs from "node:fs";
import path from "node:path";
import { drizzle as drizzlePostgres, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "./schema";

export type DB = PostgresJsDatabase<typeof schema>;
/** Transaction handle (same query API as DB). */
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
export type DBOrTx = DB | Tx;

const MIGRATIONS_FOLDER = path.join(process.cwd(), "drizzle");

type GlobalDb = { promise?: Promise<DB> };
const g = globalThis as unknown as { __spotayaDb?: GlobalDb };
g.__spotayaDb ??= {};

/**
 * Resolves the runtime Postgres connection URL, supporting Vercel + Supabase auto-injected env vars.
 * Prefers pooled transaction URLs for serverless request handling.
 */
export function resolveRuntimeDatabaseUrl(): string | undefined {
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.POSTGRES_URL ||
    undefined
  );
}

/**
 * Resolves the direct (non-pooling) Postgres URL for Drizzle migrations.
 */
export function resolveDirectDatabaseUrl(): string | undefined {
  return (
    process.env.DIRECT_DATABASE_URL ||
    process.env.POSTGRES_URL_NON_POOLING ||
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    undefined
  );
}

/**
 * Production / staging: set DATABASE_URL (or Vercel-Supabase POSTGRES_PRISMA_URL / POSTGRES_URL)
 * and run `npm run db:setup` once.
 *
 * Local development without a Postgres URL: an embedded Postgres (PGlite) is stored in `.data/pglite`,
 * migrated and seeded automatically on first use.
 */
export function getDb(): Promise<DB> {
  g.__spotayaDb!.promise ??= createDb().catch((err) => {
    g.__spotayaDb!.promise = undefined;
    throw err;
  });
  return g.__spotayaDb!.promise;
}

async function createDb(): Promise<DB> {
  const url = resolveRuntimeDatabaseUrl();
  if (url) {
    const { default: postgres } = await import("postgres");
    const isLocal = url.includes("localhost") || url.includes("127.0.0.1");
    // Disable prepared statements (`prepare: false`) for Supabase's transaction pooler (Supavisor on port 6543).
    // Do NOT set `max_pipeline: 0` (or `1`): in postgres.js `connection.js`, `sent.length < max_pipeline`
    // short-circuits before `q.options.onexecute(connection)`, which `sql.begin()` relies on to reserve
    // the connection—causing every `db.transaction()` to crash with `Cannot set properties of undefined (setting 'onclose')`.
    const baseOptions = {
      prepare: false,
      fetch_types: false,
      idle_timeout: 20,
      connect_timeout: 10,
      max_lifetime: 60 * 30,
      ...(isLocal ? {} : { ssl: "require" as const }),
    };
    const client = postgres(url, {
      ...baseOptions,
      max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    });
    // Zero-downtime idempotent column guard for live Supabase deployments before manual `db:setup`.
    // Runs only a tiny read when already present; uses the direct (non-pooling) URL if DDL is needed.
    try {
      const existing = await client`
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'product_variants'
          AND column_name = 'gallery_urls'
        LIMIT 1
      `;
      if (existing.length === 0) {
        const directUrl = resolveDirectDatabaseUrl() ?? url;
        const ddlClient =
          directUrl === url
            ? client
            : postgres(directUrl, {
                ...baseOptions,
                max: 1,
              });
        try {
          await ddlClient`
            ALTER TABLE "product_variants"
            ADD COLUMN IF NOT EXISTS "gallery_urls" jsonb DEFAULT '[]'::jsonb NOT NULL
          `;
        } finally {
          if (ddlClient !== client) {
            await ddlClient.end({ timeout: 5 }).catch(() => {});
          }
        }
      }
    } catch (err) {
      console.warn("[spotaya] Could not auto-verify product_variants.gallery_urls:", err);
    }
    return drizzlePostgres(client, { schema });
  }

  if (process.env.NODE_ENV === "production" && process.env.ALLOW_PGLITE_IN_PRODUCTION !== "1") {
    throw new Error(
      "DATABASE_URL (or POSTGRES_URL / POSTGRES_PRISMA_URL) is not set. Configure a Postgres database for production.",
    );
  }

  const dataDir = process.env.PGLITE_DIR ?? path.join(process.cwd(), ".data", "pglite");
  return createPgliteDb(dataDir, { seed: true });
}

/**
 * Creates an embedded Postgres database and returns a handle with `close()`.
 * Pass `memory://` for an ephemeral in-memory DB (tests).
 */
export async function createPgliteHandle(
  dataDir: string,
  opts: { seed: boolean },
): Promise<{ db: DB; close: () => Promise<void> }> {
  if (dataDir !== "memory://") {
    fs.mkdirSync(path.dirname(dataDir), { recursive: true });
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const client = dataDir === "memory://" ? new PGlite() : new PGlite(dataDir);
  try {
    const db = drizzle(client, { schema });
    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
    const typed = db as unknown as DB;
    if (opts.seed) {
      const { seedIfEmpty } = await import("./seed");
      await seedIfEmpty(typed);
    }
    return { db: typed, close: () => client.close() };
  } catch (err) {
    await client.close().catch(() => {});
    throw err;
  }
}

/** Creates an embedded Postgres database. Pass `memory://` for an ephemeral in-memory DB (tests). */
export async function createPgliteDb(dataDir: string, opts: { seed: boolean }): Promise<DB> {
  const { db } = await createPgliteHandle(dataDir, opts);
  return db;
}

export { schema };
