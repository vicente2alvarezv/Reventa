import { execFile } from "node:child_process";
import { readdirSync } from "node:fs";
import { promisify } from "node:util";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Runs scripts/migrate.mjs (what Vercel runs before each build) against an embedded Postgres
 * served over the wire protocol, with a minimal Supabase auth/storage stub.
 */
const run = promisify(execFile);
const MIGRATIONS = readdirSync("supabase/migrations").filter((f) => /^\d{4}_.+\.sql$/.test(f)).length;
const PORT = 54329;
let db: PGlite;
let server: PGLiteSocketServer;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`create schema auth; create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, phone text, phone_confirmed_at timestamptz, raw_user_meta_data jsonb default '{}'::jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.sub', true),'')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
    create role anon nologin; create role authenticated nologin;
    create schema storage;
    create table storage.buckets(id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
    alter table storage.objects enable row level security;
    create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;`);
  server = new PGLiteSocketServer({ db, port: PORT, host: "127.0.0.1" });
  await server.start();
});

afterAll(async () => {
  await server?.stop();
  await db?.close();
});

const migrate = () => run(process.execPath, ["scripts/migrate.mjs"], { env: { ...process.env, DATABASE_URL: `postgresql://postgres@127.0.0.1:${PORT}/postgres`, POSTGRES_URL_NON_POOLING: "", POSTGRES_URL: "" } });

describe("scripts/migrate.mjs", () => {
  it("applies every migration once and loads the catalog", async () => {
    const first = await migrate();
    expect(first.stdout).toContain("applied 0001_catalog.sql");
    expect(first.stdout).toContain("applied 0004_accounts_verification.sql");
    const applied = await db.query<{ n: number }>("select count(*)::int as n from revent_meta.migrations");
    expect(applied.rows[0].n).toBe(MIGRATIONS);
    const events = await db.query<{ n: number }>("select count(*)::int as n from public.events");
    expect(events.rows[0].n).toBeGreaterThanOrEqual(30);
  }, 60_000);

  it("is a no-op the second time (and re-seeds safely)", async () => {
    const second = await migrate();
    expect(second.stdout).not.toContain("applied");
    expect(second.stdout).toContain(`up to date (${MIGRATIONS} migrations)`);
  }, 60_000);

  it("never migrates from a Vercel preview deployment", async () => {
    const r = await run(process.execPath, ["scripts/migrate.mjs"], { env: { ...process.env, VERCEL_ENV: "preview", DATABASE_URL: `postgresql://postgres@127.0.0.1:${PORT}/postgres` } });
    expect(r.stdout).toContain("preview deployment, skipping");
  });

  it("skips cleanly without a database URL", async () => {
    const r = await run(process.execPath, ["scripts/migrate.mjs"], { env: { ...process.env, DATABASE_URL: "", POSTGRES_URL_NON_POOLING: "", POSTGRES_URL: "" } });
    expect(r.stdout).toContain("skipping");
  });
});
