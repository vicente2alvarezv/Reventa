-- 0007_orders_escrow.sql — M3: orders, escrow state machine, append-only ledger, hash-chained audit
-- log and idempotent webhooks (PLAN §1 decisions, §4 escrow).
--
-- Rules mirror lib/domain/escrow.ts (a unit test compares both). Money-moving transitions run only
-- through transition_escrow(), which validates origin → destination and actor, is idempotent by key,
-- and writes the ledger and the audit log in the same transaction. Payment stays simulated
-- (MockPaymentProvider) until the payment provider question (R1) is resolved.

create type public.escrow_state as enum ('pending_payment', 'held', 'reissued', 'transferred', 'checked_in', 'disputed', 'released', 'refunded', 'cancelled');

-- Rules table (read-only reference) ----------------------------------------------------------
create table public.escrow_rules (
  event text not null,
  from_state public.escrow_state not null,
  to_state public.escrow_state not null,
  actors text[] not null,
  primary key (from_state, event)
);
alter table public.escrow_rules enable row level security;
create policy "escrow_rules: public read" on public.escrow_rules for select using (true);
insert into public.escrow_rules (event, from_state, to_state, actors) values
  ('payment_approved', 'pending_payment', 'held', '{provider}'),
  ('payment_rejected', 'pending_payment', 'cancelled', '{provider}'),
  ('payment_expired', 'pending_payment', 'cancelled', '{system}'),
  ('reissue_ok', 'held', 'reissued', '{issuer}'),
  ('reissue_failed', 'held', 'refunded', '{issuer}'),
  ('seller_transferred', 'held', 'transferred', '{seller}'),
  ('checkin', 'reissued', 'checked_in', '{issuer,admin}'),
  ('checkin', 'transferred', 'checked_in', '{issuer,admin}'),
  ('release', 'checked_in', 'released', '{system}'),
  ('auto_release', 'reissued', 'released', '{system}'),
  ('auto_release', 'transferred', 'released', '{system}'),
  ('dispute_opened', 'held', 'disputed', '{buyer}'),
  ('dispute_opened', 'reissued', 'disputed', '{buyer}'),
  ('dispute_opened', 'transferred', 'disputed', '{buyer}'),
  ('dispute_opened', 'checked_in', 'disputed', '{buyer}'),
  ('dispute_refund', 'disputed', 'refunded', '{admin}'),
  ('dispute_release', 'disputed', 'released', '{admin}');

-- Orders --------------------------------------------------------------------------------------
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id),
  offer_id uuid references public.offers (id),
  buyer_id uuid not null references auth.users (id),
  seller_id uuid not null references auth.users (id),
  price integer not null check (price > 0),
  fee integer not null check (fee >= 0),
  total integer not null,
  fee_model text not null default 'percent' check (fee_model in ('percent', 'fixed')),
  state public.escrow_state not null default 'pending_payment',
  expires_at timestamptz,
  release_at timestamptz,
  payment_ref text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (total = price + fee),
  check (buyer_id <> seller_id)
);
alter table public.orders enable row level security;
-- A listing has at most one live order: the ticket cannot be sold twice.
create unique index orders_one_live_per_listing on public.orders (listing_id) where state not in ('cancelled', 'refunded');
create index orders_buyer_idx on public.orders (buyer_id, created_at desc);
create index orders_seller_idx on public.orders (seller_id, created_at desc);
create index orders_pending_idx on public.orders (expires_at) where state = 'pending_payment';
create index orders_release_idx on public.orders (release_at) where state in ('reissued', 'transferred');
create policy "orders: parties read" on public.orders for select using (buyer_id = auth.uid() or seller_id = auth.uid() or public.is_admin());

-- Ledger: one row per transition, never updated -------------------------------------------------
create table public.escrow_transactions (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id),
  event text not null,
  from_state public.escrow_state not null,
  to_state public.escrow_state not null,
  actor text not null,
  actor_id uuid,
  provider_ref text,
  idempotency_key text not null unique,
  created_at timestamptz not null default now()
);
alter table public.escrow_transactions enable row level security;
create policy "escrow_transactions: parties read" on public.escrow_transactions for select
  using (public.is_admin() or exists (select 1 from public.orders o where o.id = order_id and (o.buyer_id = auth.uid() or o.seller_id = auth.uid())));

-- Audit log: hash-chained, append-only ------------------------------------------------------------
create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default clock_timestamp(),
  actor text not null,
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id text not null,
  before jsonb,
  after jsonb,
  hash_prev text,
  hash text not null
);
alter table public.audit_log enable row level security;
create policy "audit_log: admins read" on public.audit_log for select using (public.is_admin());

create function public.audit_log_immutable() returns trigger language plpgsql as $$
begin
  raise exception 'audit_log is append-only' using errcode = '42501';
end $$;
create trigger audit_log_no_update before update or delete on public.audit_log
  for each row execute function public.audit_log_immutable();

create function public.audit_write(p_actor text, p_actor_id uuid, p_action text, p_entity text, p_entity_id text, p_before jsonb, p_after jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  prev text;
  ts timestamptz := clock_timestamp();
begin
  -- Serialize writers so the chain has no forks.
  perform pg_advisory_xact_lock(727275);
  select hash into prev from public.audit_log order by id desc limit 1;
  insert into public.audit_log (at, actor, actor_id, action, entity, entity_id, before, after, hash_prev, hash)
  values (ts, p_actor, p_actor_id, p_action, p_entity, p_entity_id, p_before, p_after, prev,
    encode(sha256(convert_to(concat_ws('|', coalesce(prev, ''), ts::text, p_actor, coalesce(p_actor_id::text, ''), p_action, p_entity, p_entity_id, coalesce(p_before::text, ''), coalesce(p_after::text, '')), 'UTF8')), 'hex'));
end $$;

-- Recomputes the chain; returns the id of the first broken row, or null when intact.
create function public.audit_verify() returns bigint
language plpgsql security definer set search_path = public as $$
declare
  r record;
  prev text := null;
  expected text;
begin
  for r in select * from public.audit_log order by id loop
    expected := encode(sha256(convert_to(concat_ws('|', coalesce(prev, ''), r.at::text, r.actor, coalesce(r.actor_id::text, ''), r.action, r.entity, r.entity_id, coalesce(r.before::text, ''), coalesce(r.after::text, '')), 'UTF8')), 'hex');
    if r.hash <> expected or r.hash_prev is distinct from prev then return r.id; end if;
    prev := r.hash;
  end loop;
  return null;
end $$;

-- Webhooks: each provider event is processed once ---------------------------------------------
create table public.webhook_events (
  provider text not null,
  external_id text not null,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  primary key (provider, external_id)
);
alter table public.webhook_events enable row level security;
-- No policies: only the server (service role) reads or writes it.

create function public.record_webhook(p_provider text, p_external_id text, p_payload jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  insert into public.webhook_events (provider, external_id, payload) values (p_provider, p_external_id, p_payload);
  return true;
exception when unique_violation then
  return false; -- already seen: the caller must not process it again
end $$;

-- The one function that moves an order between states ------------------------------------------
create function public.transition_escrow(p_order uuid, p_event text, p_actor text, p_key text, p_actor_id uuid default null, p_ref text default null)
returns public.escrow_state
language plpgsql security definer set search_path = public as $$
declare
  o public.orders%rowtype;
  rule public.escrow_rules%rowtype;
  prior public.escrow_state;
  ev record;
begin
  if p_key is null or length(p_key) < 6 then raise exception 'clave_invalida' using errcode = 'P0001'; end if;
  -- Idempotency: the same key returns the state it produced, without doing anything twice.
  select to_state into prior from public.escrow_transactions where idempotency_key = p_key;
  if found then return prior; end if;

  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'orden_no_existe' using errcode = 'P0001'; end if;
  select * into rule from public.escrow_rules where from_state = o.state and event = p_event;
  if not found then raise exception 'estado_invalido' using errcode = 'P0001'; end if;
  if not (p_actor = any (rule.actors)) then raise exception 'actor_no_permitido' using errcode = 'P0001'; end if;

  update public.orders
     set state = rule.to_state,
         payment_ref = coalesce(p_ref, payment_ref),
         expires_at = case when rule.to_state = 'pending_payment' then expires_at else null end,
         updated_at = now()
   where id = o.id;

  -- Side effects on the listing, ticket, offer and seller record.
  if rule.to_state = 'held' then
    update public.listings set status = 'vendida' where id = o.listing_id;
    update public.tickets t set status = 'vendida' from public.listings l where l.id = o.listing_id and t.id = l.ticket_id and t.status = 'activa';
    if o.offer_id is not null then update public.offers set status = 'pagada', updated_at = now() where id = o.offer_id; end if;
    update public.offers set status = 'vencida', updated_at = now()
     where listing_id = o.listing_id and status in ('pendiente', 'contraoferta') and (o.offer_id is null or id <> o.offer_id);
    select e.starts_at into ev from public.listings l join public.events e on e.id = l.event_id where l.id = o.listing_id;
    update public.orders set release_at = ev.starts_at + interval '30 hours' where id = o.id;
  elsif rule.to_state = 'cancelled' then
    update public.listings set status = 'publicada' where id = o.listing_id and status = 'reservada';
    if o.offer_id is not null then update public.offers set status = 'vencida', updated_at = now() where id = o.offer_id and status = 'aceptada'; end if;
  elsif rule.to_state = 'released' then
    update public.profiles set completed_sales = completed_sales + 1 where user_id = o.seller_id;
  end if;

  insert into public.escrow_transactions (order_id, event, from_state, to_state, actor, actor_id, provider_ref, idempotency_key)
  values (o.id, p_event, o.state, rule.to_state, p_actor, p_actor_id, p_ref, p_key);
  perform public.audit_write(p_actor, p_actor_id, 'escrow.' || p_event, 'order', o.id::text,
    jsonb_build_object('state', o.state), jsonb_build_object('state', rule.to_state, 'ref', p_ref));
  return rule.to_state;
end $$;

-- Buyer: create an order (from a published listing, or from an accepted offer) ------------------
create function public.expire_orders() returns integer
language plpgsql security definer set search_path = public as $$
declare
  r record;
  n integer := 0;
begin
  for r in select id from public.orders where state = 'pending_payment' and expires_at < now() for update skip locked loop
    perform public.transition_escrow(r.id, 'payment_expired', 'system', 'expire:' || r.id::text);
    n := n + 1;
  end loop;
  return n;
end $$;

create function public.create_order(p_listing uuid, p_offer uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  l record;
  ofr record;
  amount integer;
  fee integer;
  new_id uuid;
begin
  if me is null then raise exception 'sesion' using errcode = '28000'; end if;
  perform public.expire_offers();
  perform public.expire_orders();
  select li.id, li.seller_id, li.price, li.status into l from public.listings li where li.id = p_listing for update;
  if not found then raise exception 'no_disponible' using errcode = 'P0001'; end if;
  if l.seller_id = me then raise exception 'propia' using errcode = 'P0001'; end if;
  if (select count(*) from public.orders where buyer_id = me and state = 'pending_payment') >= 2 then raise exception 'limite' using errcode = 'P0001'; end if;

  if p_offer is not null then
    select * into ofr from public.offers where id = p_offer and listing_id = p_listing and buyer_id = me and status = 'aceptada';
    if not found then raise exception 'oferta_no_vigente' using errcode = 'P0001'; end if;
    if l.status <> 'reservada' then raise exception 'no_disponible' using errcode = 'P0001'; end if;
    amount := ofr.amount;
  else
    if l.status <> 'publicada' then raise exception 'no_disponible' using errcode = 'P0001'; end if;
    amount := l.price;
    update public.listings set status = 'reservada' where id = l.id;
  end if;

  -- Same rule as lib/domain/pricing.ts serviceFee(): 10%, rounded up to $10.
  fee := (ceil(amount * 10 / 100.0 / 10) * 10)::integer;
  begin
    insert into public.orders (listing_id, offer_id, buyer_id, seller_id, price, fee, total, expires_at)
    values (l.id, p_offer, me, l.seller_id, amount, fee, amount + fee, now() + interval '10 minutes')
    returning id into new_id;
  exception when unique_violation then
    raise exception 'no_disponible' using errcode = 'P0001';
  end;
  perform public.audit_write('buyer', me, 'order.created', 'order', new_id::text, null, jsonb_build_object('listing', l.id, 'offer', p_offer, 'total', amount + fee));
  return new_id;
end $$;

-- Seller / buyer actions with their own checks --------------------------------------------------
create function public.seller_mark_transferred(p_order uuid) returns public.escrow_state
language plpgsql security definer set search_path = public as $$
declare o record;
begin
  select ord.seller_id, e.allied into o
    from public.orders ord join public.listings l on l.id = ord.listing_id join public.events e on e.id = l.event_id
   where ord.id = p_order;
  if not found or o.seller_id is distinct from auth.uid() then raise exception 'no_encontrada' using errcode = 'P0001'; end if;
  if o.allied then raise exception 'reemision_oficial' using errcode = 'P0001'; end if;
  return public.transition_escrow(p_order, 'seller_transferred', 'seller', 'transfer:' || p_order::text, auth.uid());
end $$;

create function public.open_dispute(p_order uuid, p_reason text) returns public.escrow_state
language plpgsql security definer set search_path = public as $$
declare o record;
begin
  select buyer_id into o from public.orders where id = p_order;
  if not found or o.buyer_id is distinct from auth.uid() then raise exception 'no_encontrada' using errcode = 'P0001'; end if;
  if p_reason is null or char_length(trim(p_reason)) < 10 then raise exception 'motivo_corto' using errcode = 'P0001'; end if;
  perform public.audit_write('buyer', auth.uid(), 'dispute.reason', 'order', p_order::text, null, jsonb_build_object('reason', left(p_reason, 1000)));
  return public.transition_escrow(p_order, 'dispute_opened', 'buyer', 'dispute:' || p_order::text, auth.uid());
end $$;

-- Feed for Mis entradas and the seller's sales ------------------------------------------------
create function public.my_orders()
returns table (
  id uuid, role text, state public.escrow_state, price integer, fee integer, total integer,
  expires_at timestamptz, release_at timestamptz, created_at timestamptz, updated_at timestamptz,
  listing_id uuid, event_slug text, event_name text, event_starts_at timestamptz, allied boolean, ticket_type text, counterpart text
)
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  perform public.expire_orders();
  return query
    select o.id, case when o.buyer_id = auth.uid() then 'comprador' else 'vendedor' end, o.state, o.price, o.fee, o.total,
           o.expires_at, o.release_at, o.created_at, o.updated_at,
           l.id, e.slug, e.name, e.starts_at, e.allied, t.name,
           (select p.display_name from public.profiles p where p.user_id = case when o.buyer_id = auth.uid() then o.seller_id else o.buyer_id end)
      from public.orders o
      join public.listings l on l.id = o.listing_id
      join public.events e on e.id = l.event_id
      join public.ticket_types t on t.id = l.ticket_type_id
     where o.buyer_id = auth.uid() or o.seller_id = auth.uid()
     order by o.created_at desc
     limit 100;
end $$;

-- Privileges: server-only functions are not callable from the browser -----------------------------
revoke all on function public.transition_escrow(uuid, text, text, text, uuid, text) from public, anon, authenticated;
revoke all on function public.audit_write(text, uuid, text, text, text, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.audit_verify() from public, anon, authenticated;
revoke all on function public.record_webhook(text, text, jsonb) from public, anon, authenticated;
revoke all on function public.expire_orders() from public, anon, authenticated;
revoke all on function public.create_order(uuid, uuid) from public, anon;
revoke all on function public.seller_mark_transferred(uuid) from public, anon;
revoke all on function public.open_dispute(uuid, text) from public, anon;
revoke all on function public.my_orders() from public, anon;
grant execute on function public.create_order(uuid, uuid) to authenticated;
grant execute on function public.seller_mark_transferred(uuid) to authenticated;
grant execute on function public.open_dispute(uuid, text) to authenticated;
grant execute on function public.my_orders() to authenticated;
