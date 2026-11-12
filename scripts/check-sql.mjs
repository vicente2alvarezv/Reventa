import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
// Applies every migration (or the files given) to an embedded Postgres with a minimal Supabase
// auth stub, then checks the price cap, the Ley 19.327 cap, listing integrity and RLS.
// Exits with code 1 on the first failed expectation.

const dir = "supabase/migrations";
const files = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync(dir).filter((f) => f.endsWith(".sql")).sort().map((f) => join(dir, f));

const db = new PGlite();
let failures = 0;
const ok = (msg) => console.log(`ok   ${msg}`);
const fail = (msg) => {
  failures++;
  console.log(`FAIL ${msg}`);
};
async function rejects(label, sql) {
  try {
    await db.exec(sql);
    fail(`${label} (was accepted)`);
  } catch (e) {
    ok(`${label}: ${e.message.split("\n")[0]}`);
  }
}

await db.exec(`create schema auth; create table auth.users(id uuid primary key, email text, phone text, raw_user_meta_data jsonb default '{}'::jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.sub', true),'')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true),''),'{}')::jsonb $$;
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema if not exists storage;
create table storage.buckets(id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;`);
for (const f of files) {
  await db.exec(readFileSync(f, "utf8"));
  console.log(`applied ${f}`);
}
await db.exec(`grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant select on all tables in schema public to anon;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;`);

const u = "00000000-0000-0000-0000-000000000001";
const other = "00000000-0000-0000-0000-000000000002";
const E1 = "10000000-0000-0000-0000-000000000001";
const E2 = "10000000-0000-0000-0000-000000000002";
const T1 = "20000000-0000-0000-0000-000000000001";
const T2 = "20000000-0000-0000-0000-000000000002";
await db.exec(`insert into auth.users(id) values ('${u}'), ('${other}');
insert into public.events(id,slug,name,category,venue,city,starts_at,cap_pct) values ('${E1}','x','X','concierto','V','Santiago',now(),10);
insert into public.ticket_types(id,event_id,name,official_price) values ('${T1}','${E1}','General',64000);
insert into public.events(id,slug,name,category,venue,city,starts_at,cap_pct,regulated) values ('${E2}','futbol','F','deporte','Estadio','Santiago',now(),10,'ley_19327');
insert into public.ticket_types(id,event_id,name,official_price) values ('${T2}','${E2}','Galería',12000);`);

// Price caps --------------------------------------------------------------------
await db.exec(`insert into public.listings(event_id,ticket_type_id,seller_id,price,paid_price) values ('${E1}','${T1}','${u}',70400,64000)`);
ok("cap accepts the exact limit");
await rejects("cap rejects over limit", `insert into public.listings(event_id,ticket_type_id,seller_id,price,paid_price) values ('${E1}','${T1}','${u}',70410,64000)`);
await rejects("football cap rejects above official", `insert into public.listings(event_id,ticket_type_id,seller_id,price,paid_price) values ('${E2}','${T2}','${u}',12500,12000)`);
await rejects("ticket type must belong to the listing's event", `insert into public.listings(event_id,ticket_type_id,seller_id,price,paid_price) values ('${E2}','${T1}','${u}',12000,64000)`);

// RLS as a signed-in seller -----------------------------------------------------
async function as(user, fn) {
  await db.exec(`set role authenticated; select set_config('request.jwt.sub', '${user}', false);`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.sub', '', false);`);
  }
}
const L = "30000000-0000-0000-0000-000000000001";
const SOLD = "30000000-0000-0000-0000-000000000002";
await db.exec(`insert into public.listings(id,event_id,ticket_type_id,seller_id,price,paid_price,status) values
  ('${L}','${E1}','${T1}','${u}',60000,64000,'publicada'),
  ('${SOLD}','${E1}','${T1}','${u}',60000,64000,'vendida')`);

await as(u, async () => {
  const r = await db.query(`update public.listings set price = 1000 where id = '${L}' returning id`);
  if (r.rows.length === 0) ok("seller cannot update a listing directly");
  else fail("seller updated a listing directly");
  await db.exec(`select public.withdraw_listing('${L}')`);
  ok("seller withdraws an open listing");
});
const st = await db.query(`select status, price from public.listings where id = '${L}'`);
if (st.rows[0].status === "retirada" && st.rows[0].price === 60000) ok("withdraw only changed the status");
else fail(`unexpected row ${JSON.stringify(st.rows[0])}`);
await as(u, () => rejects("a sold listing cannot be withdrawn", `select public.withdraw_listing('${SOLD}')`));
await as(other, () => rejects("nobody withdraws someone else's listing", `select public.withdraw_listing('${SOLD}')`));

const r = await db.query(`select tablename, rowsecurity from pg_tables where schemaname='public' order by tablename`);
for (const row of r.rows) {
  if (row.rowsecurity) ok(`RLS on ${row.tablename}`);
  else fail(`RLS missing on ${row.tablename}`);
}

if (failures) {
  console.log(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log("\nall SQL checks passed");
