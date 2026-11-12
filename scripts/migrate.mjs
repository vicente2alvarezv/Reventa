import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

/**
 * Applies pending SQL migrations and the catalog seed before each build. Runs on Vercel when a
 * database URL is present (the Vercel ↔ Supabase integration sets POSTGRES_URL_NON_POOLING);
 * without one it does nothing, so local builds and the demo are unaffected.
 *
 * - Each migration runs once, in its own transaction, recorded in revent_meta.migrations.
 * - supabase/seed.sql runs every time (idempotent upserts of the code catalog).
 * - Any error fails the build: Vercel then keeps serving the previous deployment.
 */
const url = process.env.POSTGRES_URL_NON_POOLING || process.env.DATABASE_URL || process.env.POSTGRES_URL;
// Preview deployments (any branch other than main) share the production database: never migrate from them.
if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") {
  console.log(`migrate: ${process.env.VERCEL_ENV} deployment, skipping (only production migrates the database)`);
  process.exit(0);
}
if (!url) {
  console.log("migrate: no database URL, skipping (demo mode)");
  process.exit(0);
}

const dir = "supabase/migrations";
const files = readdirSync(dir).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();
// Supabase requires TLS; its certificate chain is not in Node's default store on every runtime.
const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
const client = new pg.Client({ connectionString: url.replace(/[?&]sslmode=[^&]*/g, ""), ssl: local ? false : { rejectUnauthorized: false } });

try {
  await client.connect();
  await client.query("create schema if not exists revent_meta");
  await client.query("create table if not exists revent_meta.migrations (name text primary key, applied_at timestamptz not null default now())");
  await client.query("revoke all on schema revent_meta from public");
  // One build at a time: concurrent deploys wait here instead of racing.
  await client.query("select pg_advisory_lock(727274)");
  const done = new Set((await client.query("select name from revent_meta.migrations")).rows.map((r) => r.name));
  for (const f of files) {
    if (done.has(f)) continue;
    const sql = readFileSync(join(dir, f), "utf8");
    await client.query("begin");
    try {
      await client.query(sql);
      await client.query("insert into revent_meta.migrations (name) values ($1)", [f]);
      await client.query("commit");
      console.log(`migrate: applied ${f}`);
    } catch (e) {
      await client.query("rollback");
      throw new Error(`${f}: ${e.message}`);
    }
  }
  await client.query(readFileSync("supabase/seed.sql", "utf8"));
  console.log(`migrate: up to date (${files.length} migrations), catalog seeded`);
} catch (e) {
  console.error(`migrate: FAILED ${e.message}`);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
