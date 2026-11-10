import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
// Applies a migration to an embedded Postgres with a minimal Supabase auth stub and checks cap + RLS.
const db = new PGlite();
await db.exec(`create schema auth; create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.sub', true),'')::uuid $$;`);
await db.exec(readFileSync(process.argv[2], "utf8"));
const u = "00000000-0000-0000-0000-000000000001";
await db.exec(`insert into auth.users values ('${u}');
insert into public.events(id,slug,name,category,venue,city,starts_at,cap_pct) values ('10000000-0000-0000-0000-000000000001','x','X','concierto','V','Santiago',now(),10);
insert into public.ticket_types(id,event_id,name,official_price) values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','General',64000);`);
await db.exec(`insert into public.listings(event_id,ticket_type_id,seller_id,price,paid_price) values ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','${u}',70400,64000)`);
console.log("cap ok at limit");
try { await db.exec(`insert into public.listings(event_id,ticket_type_id,seller_id,price,paid_price) values ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','${u}',70410,64000)`); console.log("FAIL: over cap accepted"); }
catch (e) { console.log("cap rejects over limit:", e.message); }
const r = await db.query(`select tablename, rowsecurity from pg_tables where schemaname='public'`);
console.log(r.rows);
