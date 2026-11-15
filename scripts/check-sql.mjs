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

await db.exec(`create schema auth; create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, phone text, phone_confirmed_at timestamptz, raw_user_meta_data jsonb default '{}'::jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.sub', true),'')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true),''),'{}')::jsonb $$;
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema if not exists storage;
create table storage.buckets(id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
-- Like Supabase: API roles get table privileges by default, BEFORE migrations run, so a
-- migration's REVOKE/column GRANT is what decides (and what this script must prove).
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;`);
for (const f of files) {
  await db.exec(readFileSync(f, "utf8"));
  console.log(`applied ${f}`);
}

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

// M2: accounts, consent, tickets, verifications (only when 0004 is applied) ------------------------
const hasM2 = (await db.query(`select to_regclass('public.tickets') is not null as yes`)).rows[0].yes;
if (hasM2) {
  const NEW = "00000000-0000-0000-0000-0000000000aa";
  await db.exec(`insert into auth.users(id, email, email_confirmed_at, raw_user_meta_data) values ('${NEW}', 'vale@ejemplo.cl', now(), '{"full_name":"Valentina"}')`);
  const p = (await db.query(`select display_name, email, email_verified, phone_verified from public.profiles where user_id = '${NEW}'`)).rows[0];
  if (p?.display_name === "Valentina" && p.email === "vale@ejemplo.cl" && p.email_verified === true && p.phone_verified === false) ok("a profile is created for every new auth user");
  else fail(`profile not created as expected: ${JSON.stringify(p)}`);

  await as(NEW, async () => {
    await db.exec(`update public.profiles set display_name = 'Vale R.', phone = '+56912345678' where user_id = '${NEW}'`);
    ok("user updates their name and phone");
  });
  await as(NEW, () => rejects("user cannot raise their own KYC level", `update public.profiles set kyc_level = 3 where user_id = '${NEW}'`));
  await as(NEW, () => rejects("user cannot mark their phone as verified", `update public.profiles set phone_verified = true where user_id = '${NEW}'`));
  await as(NEW, () => rejects("user cannot rewrite the phone format", `update public.profiles set phone = '12345' where user_id = '${NEW}'`));

  await db.exec(`update auth.users set phone = '56912345678', phone_confirmed_at = now() where id = '${NEW}'`);
  const pv = (await db.query(`select phone, phone_verified from public.profiles where user_id = '${NEW}'`)).rows[0];
  if (pv.phone === "+56912345678" && pv.phone_verified === true) ok("a phone confirmed in Auth marks the profile as verified");
  else fail(`phone sync: ${JSON.stringify(pv)}`);
  await as(NEW, async () => {
    await db.exec(`update public.profiles set phone = '+56987654321' where user_id = '${NEW}'`);
  });
  const pr = (await db.query(`select phone_verified from public.profiles where user_id = '${NEW}'`)).rows[0];
  if (pr.phone_verified === false) ok("changing the phone makes it unverified again");
  else fail("changed phone stayed verified");

  await as(NEW, async () => {
    await db.exec(`insert into public.consents(user_id, kind, version) values ('${NEW}', 'terminos', '2026-11-borrador')`);
    ok("user records their own consent");
  });
  await as(NEW, () => rejects("nobody records consent for someone else", `insert into public.consents(user_id, kind, version) values ('${u}', 'terminos', 'x')`));

  await as(NEW, () => rejects("users cannot create listings directly any more", `insert into public.listings(event_id,ticket_type_id,seller_id,price,paid_price) values ('${E1}','${T1}','${NEW}',60000,64000)`));
  await as(NEW, () => rejects("users cannot insert tickets (only the server does, after verification)", `insert into public.tickets(owner_id,event_id,ticket_type_id,file_path,file_mime,phash) values ('${NEW}','${E1}','${T1}','${NEW}/${L}.pdf','application/pdf','0000000000000000')`));

  const fp = "a".repeat(64);
  const TK = "40000000-0000-0000-0000-000000000001";
  await db.exec(`insert into public.tickets(id,owner_id,event_id,ticket_type_id,file_path,file_mime,code_fingerprint,phash) values ('${TK}','${NEW}','${E1}','${T1}','${NEW}/${TK}.pdf','application/pdf','${fp}','0123456789abcdef')`);
  ok("server stores a verified ticket");
  await rejects("the same code cannot be active twice", `insert into public.tickets(owner_id,event_id,ticket_type_id,file_path,file_mime,code_fingerprint,phash) values ('${u}','${E1}','${T1}','${u}/${L}.png','image/png','${fp}','0123456789abcdee')`);
  await rejects("ticket type must belong to the ticket's event", `insert into public.tickets(owner_id,event_id,ticket_type_id,file_path,file_mime,phash) values ('${u}','${E2}','${T1}','${u}/${L}.png','image/png','0123456789abcdee')`);
  await db.exec(`insert into public.verifications(ticket_id, decision, risk_score, ai_mode, duration_ms) values ('${TK}', 'revision', 45, 'mock', 1200)`);

  await as(NEW, async () => {
    const t = await db.query(`select count(*)::int as n from public.tickets`);
    const v = await db.query(`select count(*)::int as n from public.verifications`);
    if (t.rows[0].n === 1 && v.rows[0].n === 1) ok("owner reads their ticket and its verification");
    else fail(`owner sees ${t.rows[0].n} tickets / ${v.rows[0].n} verifications`);
  });
  await as(other, async () => {
    const t = await db.query(`select count(*)::int as n from public.tickets`);
    const v = await db.query(`select count(*)::int as n from public.verifications`);
    const c = await db.query(`select count(*)::int as n from public.consents`);
    if (t.rows[0].n === 0 && v.rows[0].n === 0 && c.rows[0].n === 0) ok("nobody else reads tickets, verifications or consents");
    else fail("another user can read private rows");
  });
  await db.exec(`set role authenticated; select set_config('request.jwt.sub', '${other}', false); select set_config('request.jwt.claims', '{"app_metadata":{"role":"admin"}}', false);`);
  const adminSees = (await db.query(`select count(*)::int as n from public.verifications`)).rows[0].n;
  await db.exec(`reset role; select set_config('request.jwt.sub', '', false); select set_config('request.jwt.claims', '', false);`);
  if (adminSees === 1) ok("admins read the review queue");
  else fail("admin cannot read verifications");
}

// M3-lite: real offers (only when 0005 is applied) ---------------------------------------------
const hasOffers = (await db.query(`select to_regclass('public.offers') is not null as yes`)).rows[0].yes;
if (hasOffers) {
  const SELLER = "00000000-0000-0000-0000-0000000000b1";
  const BUYER = "00000000-0000-0000-0000-0000000000b2";
  const OTHER = "00000000-0000-0000-0000-0000000000b3";
  const EV = "10000000-0000-0000-0000-0000000000f1";
  const TT = "20000000-0000-0000-0000-0000000000f1";
  const LI = "30000000-0000-0000-0000-0000000000f1";
  const LI_FUT = "30000000-0000-0000-0000-0000000000f2";
  await db.exec(`insert into auth.users(id, email, email_confirmed_at) values ('${SELLER}','s@x.cl',now()),('${BUYER}','b@x.cl',now()),('${OTHER}','o@x.cl',now());
    insert into public.events(id,slug,name,category,venue,city,starts_at,cap_pct) values ('${EV}','ofertas','Ofertas','concierto','V','Santiago',now() + interval '10 days',10);
    insert into public.ticket_types(id,event_id,name,official_price) values ('${TT}','${EV}','General',20000);
    insert into public.listings(id,event_id,ticket_type_id,seller_id,price,paid_price,status) values ('${LI}','${EV}','${TT}','${SELLER}',20000,20000,'publicada');
    insert into public.events(id,slug,name,category,venue,city,starts_at,cap_pct,regulated) values ('10000000-0000-0000-0000-0000000000f2','clasico','Clásico','deporte','Estadio','Santiago',now() + interval '10 days',10,'ley_19327');
    insert into public.ticket_types(id,event_id,name,official_price) values ('20000000-0000-0000-0000-0000000000f2','10000000-0000-0000-0000-0000000000f2','Galería',12000);
    insert into public.listings(id,event_id,ticket_type_id,seller_id,price,paid_price,status) values ('${LI_FUT}','10000000-0000-0000-0000-0000000000f2','20000000-0000-0000-0000-0000000000f2','${SELLER}',12000,12000,'publicada');`);

  let offerId;
  await as(BUYER, async () => {
    offerId = (await db.query(`select public.make_offer('${LI}', 16000) as id`)).rows[0].id;
    ok("buyer makes an offer on a real listing");
  });
  await as(SELLER, () => rejects("seller cannot offer on their own listing", `select public.make_offer('${LI}', 16000)`));
  await as(BUYER, () => rejects("one open offer per listing and buyer", `select public.make_offer('${LI}', 17000)`));
  await as(OTHER, () => rejects("offers below 30% are refused", `select public.make_offer('${LI}', 5000)`));
  await as(OTHER, () => rejects("football offers above the official price are refused (Ley 19.327)", `select public.make_offer('${LI_FUT}', 12500)`));
  await as(OTHER, () => rejects("nobody can insert offers directly", `insert into public.offers(listing_id,buyer_id,seller_id,amount,expires_at) values ('${LI}','${OTHER}','${SELLER}',19000,now()+interval '1 hour')`));

  await as(OTHER, async () => {
    const n = (await db.query(`select count(*)::int as n from public.offers`)).rows[0].n;
    const feed = (await db.query(`select count(*)::int as n from public.my_offers()`)).rows[0].n;
    if (n === 0 && feed === 0) ok("third parties do not see other people's offers");
    else fail("a third party sees offers");
  });
  await as(SELLER, async () => {
    const rows = (await db.query(`select role, status, counterpart from public.my_offers()`)).rows;
    if (rows.length === 1 && rows[0].role === "vendedor" && rows[0].status === "pendiente") ok("seller sees the offer they received");
    else fail(`seller feed ${JSON.stringify(rows)}`);
  });
  await as(BUYER, () => rejects("the buyer cannot accept their own offer", `select public.respond_offer('${offerId}', 'aceptar')`));
  await as(SELLER, () => rejects("a counter must be between the offer and the listing price", `select public.respond_offer('${offerId}', 'contraofertar', 25000)`));
  await as(SELLER, async () => {
    await db.exec(`select public.respond_offer('${offerId}', 'contraofertar', 18000)`);
    ok("seller counters");
  });
  await as(SELLER, () => rejects("an offer is answered only once", `select public.respond_offer('${offerId}', 'aceptar')`));
  await as(BUYER, async () => {
    await db.exec(`select public.buyer_offer_action('${offerId}', 'aceptar_contra')`);
    const o = (await db.query(`select status, amount from public.offers where id = '${offerId}'`)).rows[0];
    if (o.status === "aceptada" && o.amount === 18000) ok("buyer accepts the counter: agreed at the counter amount");
    else fail(`after counter ${JSON.stringify(o)}`);
  });
  const reserved = (await db.query(`select status from public.listings where id = '${LI}'`)).rows[0].status;
  if (reserved === "reservada") ok("an accepted offer reserves the listing");
  else fail(`listing is ${reserved}`);
  await as(OTHER, async () => {
    const visible = (await db.query(`select count(*)::int as n from public.listings where id = '${LI}'`)).rows[0].n;
    if (visible === 0) ok("a reserved listing leaves the public catalog");
    else fail("reserved listing still public");
  });
  await as(OTHER, () => rejects("nobody can offer on a reserved listing", `select public.make_offer('${LI}', 19000)`));

  // Expiry: an accepted offer not paid in 15 minutes frees the listing.
  await db.exec(`update public.offers set expires_at = now() - interval '1 minute' where id = '${offerId}'`);
  await as(BUYER, () => rejects("an expired acceptance cannot be paid", `select public.buyer_offer_action('${offerId}', 'pagar')`));
  // The failed call rolled back with its error; the next read (the Mi perfil feed) applies the expiry.
  await as(BUYER, () => db.query(`select * from public.my_offers()`));
  const back = (await db.query(`select (select status from public.listings where id = '${LI}') as l, (select status from public.offers where id = '${offerId}') as o`)).rows[0];
  if (back.l === "publicada" && back.o === "vencida") ok("unpaid acceptance expires and the listing goes back on sale");
  else fail(`after expiry ${JSON.stringify(back)}`);

  // Full happy path: offer → accept → pay.
  let second;
  await as(OTHER, async () => {
    second = (await db.query(`select public.make_offer('${LI}', 19000) as id`)).rows[0].id;
  });
  await as(SELLER, async () => {
    await db.exec(`select public.respond_offer('${second}', 'aceptar')`);
  });
  await as(OTHER, () => rejects("an accepted offer is no longer 'paid' directly: it needs an order", `select public.buyer_offer_action('${second}', 'pagar')`));
  let paidOrder;
  await as(OTHER, async () => {
    paidOrder = (await db.query(`select public.create_order('${LI}', '${second}') as id`)).rows[0].id;
  });
  await db.exec(`select public.transition_escrow('${paidOrder}', 'payment_approved', 'provider', 'check-sql-pay-${paidOrder}')`);
  const sold =(await db.query(`select (select status from public.listings where id = '${LI}') as l, (select status from public.offers where id = '${second}') as o`)).rows[0];
  if (sold.l === "vendida" && sold.o === "pagada") ok("offer → accept → pay sells the listing");
  else fail(`after payment ${JSON.stringify(sold)}`);

  await db.exec(`set role anon`);
  try {
    for (const fn of ["public.my_offers()", "public.expire_offers()"]) {
      try {
        await db.query(`select * from ${fn}`);
        fail(`anonymous visitors can call ${fn}`);
      } catch {
        ok(`anonymous visitors cannot call ${fn}`);
      }
    }
  } finally {
    await db.exec(`reset role`);
  }
}

// Direct deals (only events flagged direct_deal, i.e. the Gala) ------------------------------------
const hasDeals = (await db.query(`select to_regclass('public.direct_deals') is not null as yes`)).rows[0].yes;
if (hasDeals) {
  const S = "00000000-0000-0000-0000-0000000000d1";
  const B = "00000000-0000-0000-0000-0000000000d2";
  const NOPHONE = "00000000-0000-0000-0000-0000000000d3";
  const EVG = "10000000-0000-0000-0000-0000000000d1";
  const TTG = "20000000-0000-0000-0000-0000000000d1";
  const LG = "30000000-0000-0000-0000-0000000000d1";
  const LN = "30000000-0000-0000-0000-0000000000d2";
  await db.exec(`insert into auth.users(id, email, email_confirmed_at) values ('${S}','sd@x.cl',now()),('${B}','bd@x.cl',now()),('${NOPHONE}','np@x.cl',now());
    update public.profiles set phone = '+56911111111', display_name = 'Sofía' where user_id = '${S}';
    update public.profiles set phone = '+56922222222', display_name = 'Benja' where user_id = '${B}';
    insert into public.events(id,slug,name,category,venue,city,starts_at,cap_pct,direct_deal) values ('${EVG}','gala-test','Gala','fiesta','Botánico','Santiago',now() + interval '8 days',10,true);
    insert into public.ticket_types(id,event_id,name,official_price) values ('${TTG}','${EVG}','General',25500);
    insert into public.listings(id,event_id,ticket_type_id,seller_id,price,paid_price,status) values ('${LG}','${EVG}','${TTG}','${S}',25000,25500,'publicada'),
      ('${LN}','${E1}','${T1}','${S}',60000,64000,'publicada');`);

  await as(B, () => rejects("direct deals only exist for direct-deal events", `select public.request_direct_deal('${LN}', 'v1')`));
  await as(NOPHONE, () => rejects("a buyer needs a phone to be contacted", `select public.request_direct_deal('${LG}', 'v1')`));
  await as(S, () => rejects("nobody reserves their own ticket", `select public.request_direct_deal('${LG}', 'v1')`));
  let deal;
  await as(B, async () => {
    deal = (await db.query(`select public.request_direct_deal('${LG}', 'v1') as id`)).rows[0].id;
    ok("buyer reserves a Gala ticket");
  });
  const reservedL = (await db.query(`select status from public.listings where id = '${LG}'`)).rows[0].status;
  if (reservedL === "reservada") ok("the reserved ticket leaves the public listing");
  else fail(`listing is ${reservedL}`);
  await as(NOPHONE, () => rejects("a reserved ticket cannot be reserved again", `select public.request_direct_deal('${LG}', 'v1')`));

  await as(B, async () => {
    const r = (await db.query(`select role, counterpart, counterpart_phone from public.my_direct_deals()`)).rows[0];
    if (r?.role === "comprador" && r.counterpart === "Sofía" && r.counterpart_phone === "+56911111111") ok("buyer gets the seller's name and WhatsApp");
    else fail(`buyer feed ${JSON.stringify(r)}`);
  });
  await as(S, async () => {
    const r = (await db.query(`select role, counterpart, counterpart_phone from public.my_direct_deals()`)).rows[0];
    if (r?.role === "vendedor" && r.counterpart === "Benja" && r.counterpart_phone === "+56922222222") ok("seller gets the buyer's name and WhatsApp");
    else fail(`seller feed ${JSON.stringify(r)}`);
  });
  await as(NOPHONE, async () => {
    const n = (await db.query(`select count(*)::int as n from public.my_direct_deals()`)).rows[0].n;
    const t = (await db.query(`select count(*)::int as n from public.direct_deals`)).rows[0].n;
    if (n === 0 && t === 0) ok("nobody else sees the deal or the phones");
    else fail("a third party sees a direct deal");
  });
  const consent = (await db.query(`select count(*)::int as n from public.consents where user_id = '${B}' and kind = 'contacto_trato_directo'`)).rows[0].n;
  if (consent === 1) ok("the buyer's consent to share their phone is recorded");
  else fail(`consent rows ${consent}`);

  await as(B, () => rejects("only the seller can mark it sold", `select public.close_direct_deal('${deal}', 'vendida')`));
  await as(S, async () => {
    await db.exec(`select public.close_direct_deal('${deal}', 'vendida')`);
  });
  const sold = (await db.query(`select (select status from public.listings where id = '${LG}') as l, (select status from public.direct_deals where id = '${deal}') as d`)).rows[0];
  if (sold.l === "vendida" && sold.d === "vendida") ok("marked sold: the ticket is gone from the site");
  else fail(`after sale ${JSON.stringify(sold)}`);

  // Expiry and cancel put the ticket back on sale.
  await db.exec(`update public.listings set status = 'publicada' where id = '${LG}'`);
  let second;
  await as(B, async () => {
    second = (await db.query(`select public.request_direct_deal('${LG}', 'v1') as id`)).rows[0].id;
  });
  await db.exec(`update public.direct_deals set expires_at = now() - interval '1 minute' where id = '${second}'`);
  await as(B, () => db.query(`select * from public.my_direct_deals()`));
  const back = (await db.query(`select (select status from public.listings where id = '${LG}') as l, (select status from public.direct_deals where id = '${second}') as d`)).rows[0];
  if (back.l === "publicada" && back.d === "vencida") ok("an unanswered reservation expires and the ticket goes back on sale");
  else fail(`after expiry ${JSON.stringify(back)}`);
  let third;
  await as(B, async () => {
    third = (await db.query(`select public.request_direct_deal('${LG}', 'v1') as id`)).rows[0].id;
    await db.exec(`select public.close_direct_deal('${third}', 'cancelar')`);
  });
  if ((await db.query(`select status from public.listings where id = '${LG}'`)).rows[0].status === "publicada") ok("a cancelled deal puts the ticket back on sale");
  else fail("cancel did not free the ticket");
  await as(B, () => rejects("a report needs a reason", `select public.close_direct_deal('${third}', 'reportar', 'mal')`));

  // Gift confirmation (0010): the buyer says "received in Early" before paying.
  const hasGift = (await db.query(`select count(*)::int as n from information_schema.columns where table_name = 'direct_deals' and column_name = 'gift_received_at'`)).rows[0].n === 1;
  if (hasGift) {
    let gifted;
    await as(B, async () => {
      gifted = (await db.query(`select public.request_direct_deal('${LG}', 'v1') as id`)).rows[0].id;
    });
    await as(S, () => rejects("only the buyer confirms the gift", `select public.close_direct_deal('${gifted}', 'recibida')`));
    await as(B, async () => {
      await db.exec(`select public.close_direct_deal('${gifted}', 'recibida')`);
    });
    const g = (await db.query(`select gift_received_at is not null as got, expires_at > now() + interval '23 hours' as extended from public.direct_deals where id = '${gifted}'`)).rows[0];
    if (g.got && g.extended) ok("buyer confirms the gift: recorded, and 24 more hours to pay");
    else fail(`gift ${JSON.stringify(g)}`);
    await as(S, async () => {
      const r = (await db.query(`select gift_received_at from public.my_direct_deals() where id = '${gifted}'`)).rows[0];
      if (r?.gift_received_at) ok("the seller sees that the buyer received it");
      else fail("seller does not see the confirmation");
    });
    await as(B, () => rejects("a gifted ticket cannot be cancelled back onto the market", `select public.close_direct_deal('${gifted}', 'cancelar')`));
    await as(S, async () => {
      await db.exec(`select public.close_direct_deal('${gifted}', 'vendida')`);
    });
    ok("after the gift, the seller marks it sold");
  }
  await db.exec(`set role anon`);
  try {
    await db.query(`select * from public.my_direct_deals()`);
    fail("anonymous visitors can call my_direct_deals");
  } catch {
    ok("anonymous visitors cannot call the direct-deal functions");
  } finally {
    await db.exec(`reset role`);
  }
}

if (!process.argv.slice(2).length) {
  const seed = readFileSync("supabase/seed.sql", "utf8");
  await db.exec(seed);
  await db.exec(seed); // idempotent
  const n = (await db.query(`select count(*)::int as n from public.events where slug <> 'x' and slug <> 'futbol'`)).rows[0].n;
  if (n >= 30) ok(`seed.sql loads the catalog (${n} events) and can run twice`);
  else fail(`seed.sql loaded ${n} events`);
}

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
