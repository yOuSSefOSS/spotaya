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
 * Production / staging: set DATABASE_URL to a Postgres connection string (e.g. Supabase pooler URL)
 * and run `npm run db:migrate && npm run db:seed` once.
 *
 * Local development without DATABASE_URL: an embedded Postgres (PGlite) is stored in `.data/pglite`,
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
  const url = process.env.DATABASE_URL;
  if (url) {
    const { default: postgres } = await import("postgres");
    const client = postgres(url, {
      max: Number(process.env.DATABASE_POOL_MAX ?? 5),
      // Supabase transaction pooler (port 6543) does not support prepared statements.
      prepare: false,
    });
    return drizzlePostgres(client, { schema });
  }

  if (process.env.NODE_ENV === "production" && process.env.ALLOW_PGLITE_IN_PRODUCTION !== "1") {
    throw new Error("DATABASE_URL is not set. Configure a Postgres database for production.");
  }

  const dataDir = process.env.PGLITE_DIR ?? path.join(process.cwd(), ".data", "pglite");
  return createPgliteDb(dataDir, { seed: true });
}

/** Creates an embedded Postgres database. Pass `memory://` for an ephemeral in-memory DB (tests). */
export async function createPgliteDb(dataDir: string, opts: { seed: boolean }): Promise<DB> {
  if (dataDir !== "memory://") {
    fs.mkdirSync(path.dirname(dataDir), { recursive: true });
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const client = dataDir === "memory://" ? new PGlite() : new PGlite(dataDir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  const typed = db as unknown as DB;
  if (opts.seed) {
    const { seedIfEmpty } = await import("./seed");
    await seedIfEmpty(typed);
  }
  return typed;
}

export { schema };
