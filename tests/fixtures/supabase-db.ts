import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

/**
 * Embedded Postgres shaped like Supabase enough for our migrations: auth.uid()/jwt() stubs, API
 * roles with Supabase's default privileges (granted BEFORE migrations, so REVOKEs are what count),
 * and a minimal storage schema. Then every migration in order.
 */
export async function supabaseLikeDb(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(`create schema auth;
    create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, phone text, phone_confirmed_at timestamptz, raw_user_meta_data jsonb default '{}'::jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.sub', true),'')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true),''),'{}')::jsonb $$;
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema storage;
    create table storage.buckets(id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
    alter table storage.objects enable row level security;
    create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
    grant usage on schema public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
    grant usage on schema auth to anon, authenticated, service_role;
    grant execute on all functions in schema auth to anon, authenticated, service_role;`);
  const dir = "supabase/migrations";
  for (const f of readdirSync(dir).filter((x) => /^\d{4}_.+\.sql$/.test(x)).sort()) await db.exec(readFileSync(join(dir, f), "utf8"));
  return db;
}

/** Runs `fn` as a signed-in user (role authenticated, auth.uid() = user). */
export async function asUser<T>(db: PGlite, user: string, fn: () => Promise<T>, claims: Record<string, unknown> = {}): Promise<T> {
  await db.exec(`set role authenticated; select set_config('request.jwt.sub', '${user}', false); select set_config('request.jwt.claims', '${JSON.stringify(claims)}', false);`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.sub', '', false); select set_config('request.jwt.claims', '', false);`);
  }
}

export async function errorOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return "no error";
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}
