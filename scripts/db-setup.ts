/**
 * Applies migrations and seeds the database.
 *   - With DATABASE_URL: targets that Postgres (e.g. Supabase).
 *   - Without: targets the local PGlite database in .data/pglite (stop `npm run dev` first).
 *
 * Usage: npm run db:setup            (migrate + seed if empty)
 *        npm run db:setup -- --reset (local PGlite only: wipe and recreate)
 */
import fs from "node:fs";
import path from "node:path";

async function main() {
  const reset = process.argv.includes("--reset");
  const url = process.env.DATABASE_URL;

  if (url) {
    if (reset) throw new Error("--reset is only supported for the local PGlite database.");
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const schema = await import("../src/db/schema");
    const { seedIfEmpty } = await import("../src/db/seed");
    const client = postgres(url, { max: 1, prepare: false });
    const db = drizzle(client, { schema });
    await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
    const seeded = await seedIfEmpty(db);
    console.log(seeded ? "Migrated and seeded." : "Migrated (already seeded).");
    await client.end();
    return;
  }

  const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), ".data", "pglite");
  if (reset && fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
    console.log(`Removed ${dir}`);
  }
  const { createPgliteDb } = await import("../src/db/index");
  await createPgliteDb(dir, { seed: true });
  console.log(`Local PGlite database ready at ${dir}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
