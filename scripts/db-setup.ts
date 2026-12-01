/**
 * Applies migrations and seeds the database.
 *   - With DIRECT_DATABASE_URL / POSTGRES_URL_NON_POOLING / DATABASE_URL / POSTGRES_URL:
 *     targets that Postgres (e.g. Supabase direct connection on port 5432).
 *   - Without: targets the local PGlite database in .data/pglite (stop `npm run dev` first).
 *
 * Usage: npm run db:setup            (migrate + seed if empty)
 *        npm run db:setup -- --reset (local PGlite only: wipe and recreate)
 */
import fs from "node:fs";
import path from "node:path";

async function main() {
  const reset = process.argv.includes("--reset");
  const { resolveDirectDatabaseUrl, createPgliteHandle } = await import("../src/db/index");
  const url = resolveDirectDatabaseUrl();

  if (url) {
    if (reset) throw new Error("--reset is only supported for the local PGlite database.");
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const schema = await import("../src/db/schema");
    const { seedIfEmpty } = await import("../src/db/seed");
    const isLocal = url.includes("localhost") || url.includes("127.0.0.1");
    const client = postgres(url, {
      max: 1,
      prepare: false,
      connect_timeout: 15,
      ...(isLocal ? {} : { ssl: "require" }),
    });
    try {
      const db = drizzle(client, { schema });
      await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
      const seeded = await seedIfEmpty(db);
      console.log(seeded ? "Migrated and seeded." : "Migrated (already seeded).");
    } finally {
      await client.end();
    }
    return;
  }

  const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), ".data", "pglite");
  if (reset && fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
    console.log(`Removed ${dir}`);
  }
  const handle = await createPgliteHandle(dir, { seed: true });
  try {
    console.log(`Local PGlite database ready at ${dir}`);
  } finally {
    await handle.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
