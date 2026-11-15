-- 0011_checkout.sql — M3 closes: every purchase is an order. Paying an accepted offer goes through
-- create_order(); disputes have their own table and an admin resolution; the ticket issued to the
-- buyer is recorded on the order; in-app notifications (also the e-mail outbox) are written by
-- triggers; and run_jobs() does the periodic work (expiries and automatic release).
-- Payment stays simulated (MockPaymentProvider) until the gateway question (PLAN R1) is resolved.

-- Helpers -----------------------------------------------------------------------------------------
create function public.clp(n integer) returns text
language sql immutable as $$ select '$' || regexp_replace(n::text, '(\d)(?=(\d{3})+$)', '\1.', 'g') $$;

-- Notifications: one row per thing a person should know. Also the e-mail outbox ---------------------
create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (char_length(kind) between 3 and 40),
  title text not null check (char_length(title) between 3 and 120),
  body text not null check (char_length(body) <= 400),
  href text not null default '/mi-perfil' check (href ~ '^/[^/\\]'),
  dedupe_key text not null unique,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  emailed_at timestamptz,
  email_attempts smallint not null default 0
);
alter table public.notifications enable row level security;
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_outbox_idx on public.notifications (created_at) where emailed_at is null;
create policy "notifications: owner reads" on public.notifications for select using (user_id = auth.uid());
-- No write policies: rows are written by notify() and marked read by mark_notifications_read().

create function public.notify(p_user uuid, p_kind text, p_title text, p_body text, p_href text, p_key text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_user is null then return; end if;
  insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
  values (p_user, p_kind, left(p_title, 120), left(p_body, 400), p_href, p_key)
  on conflict (dedupe_key) do nothing;
end $$;

create function public.my_notifications()
returns table (id bigint, kind text, title text, body text, href text, created_at timestamptz, read_at timestamptz)
language sql stable security definer set search_path = public as $$
  select n.id, n.kind, n.title, n.body, n.href, n.created_at, n.read_at
    from public.notifications n
   where n.user_id = auth.uid()
   order by n.created_at desc
   limit 30
$$;

create function public.mark_notifications_read() returns void
language sql security definer set search_path = public as $$
  update public.notifications set read_at = now() where user_id = auth.uid() and read_at is null
$$;

-- Orders: the ticket the buyer ends up holding ------------------------------------------------------
alter table public.orders
  add column holder_name text,
  add column ticket_code text unique check (ticket_code is null or ticket_code ~ '^RVT-[0-9A-Z]{7,12}$'),
  add column issued_at timestamptz,
  add column provider text;

-- Disputes ------------------------------------------------------------------------------------------
create table public.disputes (
  order_id uuid primary key references public.orders (id),
  opened_by uuid not null references auth.users (id),
  reason text not null check (char_length(reason) between 10 and 1000),
  prior_state public.escrow_state not null,
  status text not null default 'abierta' check (status in ('abierta', 'reembolsada', 'liberada')),
  resolution_note text check (resolution_note is null or char_length(resolution_note) <= 1000),
  resolved_by uuid references auth.users (id),
  opened_at timestamptz not null default now(),
  resolved_at timestamptz
);
alter table public.disputes enable row level security;
create index disputes_open_idx on public.disputes (opened_at) where status = 'abierta';
create policy "disputes: parties read" on public.disputes for select
  using (public.is_admin() or exists (select 1 from public.orders o where o.id = order_id and (o.buyer_id = auth.uid() or o.seller_id = auth.uid())));

-- An accepted offer whose order is being paid is not released by the offer clock ------------------
create or replace function public.expire_offers() returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in
    update public.offers set status = 'vencida', updated_at = now()
     where status in ('pendiente', 'contraoferta', 'aceptada') and expires_at < now()
    returning listing_id, status
  loop
    update public.listings l set status = 'publicada'
     where l.id = r.listing_id and l.status = 'reservada'
       and not exists (select 1 from public.offers o where o.listing_id = l.id and o.status = 'aceptada')
       and not exists (select 1 from public.orders ord where ord.listing_id = l.id and ord.state = 'pending_payment');
  end loop;
end $$;

-- Paying an accepted offer no longer marks the ticket sold: it must become an order ------------------
create or replace function public.buyer_offer_action(p_offer uuid, p_action text) returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  o record;
begin
  if me is null then raise exception 'sesion' using errcode = '28000'; end if;
  perform public.expire_offers();
  select ofr.*, li.status as listing_status into o
    from public.offers ofr join public.listings li on li.id = ofr.listing_id
   where ofr.id = p_offer
     for update of ofr;
  if not found or o.buyer_id <> me then raise exception 'no_encontrada' using errcode = 'P0001'; end if;

  if p_action = 'retirar' then
    if o.status not in ('pendiente', 'contraoferta') then raise exception 'ya_respondida' using errcode = 'P0001'; end if;
    update public.offers set status = 'retirada', updated_at = now() where id = p_offer;
  elsif p_action = 'aceptar_contra' then
    if o.status <> 'contraoferta' then raise exception 'ya_respondida' using errcode = 'P0001'; end if;
    if o.listing_status <> 'publicada' then raise exception 'no_disponible' using errcode = 'P0001'; end if;
    update public.offers
       set status = 'aceptada', amount = counter_amount, rounds = 2, expires_at = now() + interval '15 minutes', updated_at = now()
     where id = p_offer;
    update public.listings set status = 'reservada' where id = o.listing_id;
  elsif p_action = 'pagar' then
    raise exception 'usa_orden' using errcode = 'P0001';
  else
    raise exception 'accion_invalida' using errcode = 'P0001';
  end if;
end $$;

-- create_order: direct-deal events never get an order; the offer waits for its order ---------------
create or replace function public.create_order(p_listing uuid, p_offer uuid default null) returns uuid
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
  select li.id, li.seller_id, li.price, li.status, e.direct_deal, e.starts_at
    into l
    from public.listings li join public.events e on e.id = li.event_id
   where li.id = p_listing
     for update of li;
  if not found then raise exception 'no_disponible' using errcode = 'P0001'; end if;
  if l.direct_deal then raise exception 'trato_directo' using errcode = 'P0001'; end if;
  if l.seller_id = me then raise exception 'propia' using errcode = 'P0001'; end if;
  if l.starts_at < now() then raise exception 'evento_pasado' using errcode = 'P0001'; end if;
  if (select count(*) from public.orders where buyer_id = me and state = 'pending_payment') >= 2 then raise exception 'limite' using errcode = 'P0001'; end if;

  if p_offer is not null then
    select * into ofr from public.offers where id = p_offer and listing_id = p_listing and buyer_id = me and status = 'aceptada';
    if not found then raise exception 'oferta_no_vigente' using errcode = 'P0001'; end if;
    if l.status <> 'reservada' then raise exception 'no_disponible' using errcode = 'P0001'; end if;
    amount := ofr.amount;
    -- The offer stays accepted while its order can still be paid.
    update public.offers set expires_at = greatest(expires_at, now() + interval '10 minutes 30 seconds') where id = p_offer;
  else
    if l.status <> 'publicada' then raise exception 'no_disponible' using errcode = 'P0001'; end if;
    amount := l.price;
    update public.listings set status = 'reservada' where id = l.id;
  end if;

  fee := public.service_fee(amount);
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

-- transition_escrow: same rules; a refund also takes the listing off the market ------------------
create or replace function public.transition_escrow(p_order uuid, p_event text, p_actor text, p_key text, p_actor_id uuid default null, p_ref text default null)
returns public.escrow_state
language plpgsql security definer set search_path = public as $$
declare
  o public.orders%rowtype;
  rule public.escrow_rules%rowtype;
  prior public.escrow_state;
  ev record;
begin
  if p_key is null or length(p_key) < 6 then raise exception 'clave_invalida' using errcode = 'P0001'; end if;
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
         expires_at = null,
         updated_at = now()
   where id = o.id;

  if rule.to_state = 'held' then
    update public.listings set status = 'vendida' where id = o.listing_id;
    update public.tickets t set status = 'vendida' from public.listings l where l.id = o.listing_id and t.id = l.ticket_id and t.status = 'activa';
    if o.offer_id is not null then update public.offers set status = 'pagada', updated_at = now() where id = o.offer_id; end if;
    update public.offers set status = 'vencida', updated_at = now()
     where listing_id = o.listing_id and status in ('pendiente', 'contraoferta') and (o.offer_id is null or id <> o.offer_id);
    select e.starts_at into ev from public.listings l join public.events e on e.id = l.event_id where l.id = o.listing_id;
    -- Released 24 h after the event ends (start + 6 h) if nobody disputes.
    update public.orders set release_at = ev.starts_at + interval '30 hours' where id = o.id;
  elsif rule.to_state = 'cancelled' then
    update public.listings set status = 'publicada' where id = o.listing_id and status = 'reservada';
    if o.offer_id is not null then update public.offers set status = 'vencida', updated_at = now() where id = o.offer_id and status = 'aceptada'; end if;
  elsif rule.to_state = 'released' then
    update public.profiles set completed_sales = completed_sales + 1 where user_id = o.seller_id;
  elsif rule.to_state = 'refunded' then
    -- The ticket did not work for the buyer: it does not go back on sale by itself.
    update public.listings set status = 'retirada' where id = o.listing_id and status = 'vendida';
    update public.tickets t set status = 'anulada' from public.listings l where l.id = o.listing_id and t.id = l.ticket_id and t.status = 'vendida';
  end if;

  insert into public.escrow_transactions (order_id, event, from_state, to_state, actor, actor_id, provider_ref, idempotency_key)
  values (o.id, p_event, o.state, rule.to_state, p_actor, p_actor_id, p_ref, p_key);
  perform public.audit_write(p_actor, p_actor_id, 'escrow.' || p_event, 'order', o.id::text,
    jsonb_build_object('state', o.state), jsonb_build_object('state', rule.to_state, 'ref', p_ref));
  return rule.to_state;
end $$;

-- Issuer result (server only): the ticket re-issued in the buyer's name, or the failure -------------
create function public.issue_ticket(p_order uuid, p_ok boolean, p_code text, p_key text) returns public.escrow_state
language plpgsql security definer set search_path = public as $$
declare
  holder text;
begin
  if p_ok then
    select p.display_name into holder from public.orders o join public.profiles p on p.user_id = o.buyer_id where o.id = p_order;
    update public.orders set holder_name = holder, ticket_code = p_code, issued_at = now()
     where id = p_order and state = 'held' and ticket_code is null;
    return public.transition_escrow(p_order, 'reissue_ok', 'issuer', p_key);
  end if;
  return public.transition_escrow(p_order, 'reissue_failed', 'issuer', p_key);
end $$;

-- Disputes: the buyer opens, an admin resolves ----------------------------------------------------
create or replace function public.open_dispute(p_order uuid, p_reason text) returns public.escrow_state
language plpgsql security definer set search_path = public as $$
declare o record;
begin
  select buyer_id, state into o from public.orders where id = p_order for update;
  if not found or o.buyer_id is distinct from auth.uid() then raise exception 'no_encontrada' using errcode = 'P0001'; end if;
  if p_reason is null or char_length(trim(p_reason)) < 10 then raise exception 'motivo_corto' using errcode = 'P0001'; end if;
  if o.state not in ('held', 'reissued', 'transferred', 'checked_in') then raise exception 'estado_invalido' using errcode = 'P0001'; end if;
  insert into public.disputes (order_id, opened_by, reason, prior_state) values (p_order, auth.uid(), left(trim(p_reason), 1000), o.state)
  on conflict (order_id) do nothing;
  perform public.audit_write('buyer', auth.uid(), 'dispute.reason', 'order', p_order::text, null, jsonb_build_object('reason', left(trim(p_reason), 1000)));
  return public.transition_escrow(p_order, 'dispute_opened', 'buyer', 'dispute:' || p_order::text, auth.uid());
end $$;

create function public.resolve_dispute(p_order uuid, p_action text, p_note text) returns public.escrow_state
language plpgsql security definer set search_path = public as $$
declare
  o record;
  result public.escrow_state;
begin
  if not public.is_admin() then raise exception 'solo_admin' using errcode = '42501'; end if;
  if p_action not in ('reembolsar', 'liberar') then raise exception 'accion_invalida' using errcode = 'P0001'; end if;
  if p_note is null or char_length(trim(p_note)) < 10 then raise exception 'motivo_corto' using errcode = 'P0001'; end if;
  select seller_id into o from public.orders where id = p_order;
  if not found then raise exception 'no_encontrada' using errcode = 'P0001'; end if;
  -- A dispute is resolved once: the second click of a second reviewer changes nothing.
  perform 1 from public.disputes where order_id = p_order and status = 'abierta' for update;
  if not found then raise exception 'estado_invalido' using errcode = 'P0001'; end if;
  result := public.transition_escrow(p_order, case p_action when 'reembolsar' then 'dispute_refund' else 'dispute_release' end, 'admin', 'resolve:' || p_order::text, auth.uid());
  update public.disputes
     set status = case p_action when 'reembolsar' then 'reembolsada' else 'liberada' end,
         resolution_note = left(trim(p_note), 1000), resolved_by = auth.uid(), resolved_at = now()
   where order_id = p_order and status = 'abierta';
  -- A refunded dispute counts against the seller's public record.
  if p_action = 'reembolsar' then update public.profiles set claims = claims + 1 where user_id = o.seller_id; end if;
  return result;
end $$;

-- Periodic work: expiries and automatic release. Safe to run at any time, any number of times -------
create function public.run_jobs() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r record;
  expired integer;
  released integer := 0;
begin
  perform public.expire_offers();
  perform public.expire_direct_deals();
  expired := public.expire_orders();
  for r in select id, state from public.orders
            where (state in ('reissued', 'transferred') and release_at < now()) or state = 'checked_in'
            for update skip locked loop
    perform public.transition_escrow(r.id, case when r.state = 'checked_in' then 'release' else 'auto_release' end, 'system', 'release:' || r.id::text);
    released := released + 1;
  end loop;
  return jsonb_build_object('expired_orders', expired, 'released', released);
end $$;

-- Feed for Mis entradas, sales and the wallet -------------------------------------------------------
drop function public.my_orders();
create function public.my_orders()
returns table (
  id uuid, role text, state public.escrow_state, price integer, fee integer, total integer,
  expires_at timestamptz, release_at timestamptz, created_at timestamptz, updated_at timestamptz,
  listing_id uuid, offer_id uuid, event_slug text, event_name text, event_starts_at timestamptz, venue text, city text,
  allied boolean, ticket_type text, counterpart text,
  holder_name text, ticket_code text, issued_at timestamptz,
  dispute_reason text, dispute_status text, dispute_note text
)
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  perform public.run_jobs();
  return query
    select o.id, case when o.buyer_id = auth.uid() then 'comprador' else 'vendedor' end, o.state, o.price, o.fee, o.total,
           o.expires_at, o.release_at, o.created_at, o.updated_at,
           l.id, o.offer_id, e.slug, e.name, e.starts_at, e.venue, e.city, e.allied, t.name,
           (select p.display_name from public.profiles p where p.user_id = case when o.buyer_id = auth.uid() then o.seller_id else o.buyer_id end),
           -- The code that lets someone in is only ever sent to the buyer.
           o.holder_name, case when o.buyer_id = auth.uid() then o.ticket_code end, o.issued_at,
           d.reason, d.status, d.resolution_note
      from public.orders o
      join public.listings l on l.id = o.listing_id
      join public.events e on e.id = l.event_id
      join public.ticket_types t on t.id = l.ticket_type_id
      left join public.disputes d on d.order_id = o.id
     where o.buyer_id = auth.uid() or o.seller_id = auth.uid()
     order by o.created_at desc
     limit 100;
end $$;

-- Server only: what the payment and issuer steps need to know about an order ------------------------
create function public.order_context(p_order uuid)
returns table (id uuid, state public.escrow_state, total integer, buyer_id uuid, seller_id uuid, allied boolean, event_slug text, event_name text, ticket_type text, payment_ref text, buyer_name text)
language sql stable security definer set search_path = public as $$
  select o.id, o.state, o.total, o.buyer_id, o.seller_id, e.allied, e.slug, e.name, t.name, o.payment_ref,
         (select p.display_name from public.profiles p where p.user_id = o.buyer_id)
    from public.orders o
    join public.listings l on l.id = o.listing_id
    join public.events e on e.id = l.event_id
    join public.ticket_types t on t.id = l.ticket_type_id
   where o.id = p_order
$$;

-- Server only: the e-mail outbox (notifications not sent yet, newest day only) ---------------------
create function public.email_outbox(p_limit integer default 20)
returns table (id bigint, email text, name text, title text, body text, href text)
language sql security definer set search_path = public as $$
  update public.notifications n set email_attempts = n.email_attempts + 1
   where n.id in (
     select x.id from public.notifications x
      where x.emailed_at is null and x.email_attempts < 3 and x.created_at > now() - interval '24 hours'
      order by x.created_at
      limit least(greatest(p_limit, 1), 50)
      for update skip locked)
  returning n.id,
    (select p.email from public.profiles p where p.user_id = n.user_id),
    (select p.display_name from public.profiles p where p.user_id = n.user_id),
    n.title, n.body, n.href
$$;

create function public.mark_emailed(p_ids bigint[]) returns void
language sql security definer set search_path = public as $$
  update public.notifications set emailed_at = now() where id = any (p_ids)
$$;

-- Notification triggers -----------------------------------------------------------------------------
create function public.offers_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  ctx record;
  actor uuid := auth.uid();
begin
  if tg_op = 'UPDATE' and new.status = old.status then return new; end if;
  select e.name as event_name, t.name as type_name into ctx
    from public.listings l join public.events e on e.id = l.event_id join public.ticket_types t on t.id = l.ticket_type_id
   where l.id = new.listing_id;
  if tg_op = 'INSERT' then
    perform public.notify(new.seller_id, 'oferta_nueva', 'Te ofrecieron ' || public.clp(new.amount) || ' por tu entrada',
      ctx.event_name || ' · ' || ctx.type_name || '. Tienes 2 horas para aceptar, rechazar o proponer otro monto.', '/mi-perfil#ofertas', 'offer:' || new.id || ':nueva');
  elsif new.status = 'aceptada' then
    if actor is not distinct from new.buyer_id then
      perform public.notify(new.seller_id, 'oferta_aceptada', 'Aceptaron tu contraoferta de ' || public.clp(new.amount),
        ctx.event_name || ' · ' || ctx.type_name || '. El comprador tiene 15 minutos para pagar.', '/mi-perfil#ofertas', 'offer:' || new.id || ':aceptada');
    else
      perform public.notify(new.buyer_id, 'oferta_aceptada', 'Aceptaron tu oferta de ' || public.clp(new.amount),
        ctx.event_name || ' · ' || ctx.type_name || '. Tienes 15 minutos para pagar ' || public.clp(new.amount + public.service_fee(new.amount)) || ' en total.', '/mi-perfil#ofertas', 'offer:' || new.id || ':aceptada');
    end if;
  elsif new.status = 'contraoferta' then
    perform public.notify(new.buyer_id, 'oferta_contra', 'Te propusieron ' || public.clp(new.counter_amount),
      ctx.event_name || ' · ' || ctx.type_name || '. Tienes 2 horas para aceptar o retirar tu oferta.', '/mi-perfil#ofertas', 'offer:' || new.id || ':contra');
  elsif new.status = 'rechazada' then
    perform public.notify(new.buyer_id, 'oferta_rechazada', 'No aceptaron tu oferta',
      ctx.event_name || ' · ' || ctx.type_name || '. Puedes comprarla al precio publicado o buscar otra entrada.', '/mi-perfil#ofertas', 'offer:' || new.id || ':rechazada');
  end if;
  return new;
end $$;
create trigger offers_notify after insert or update of status on public.offers
  for each row execute function public.offers_notify();

create function public.orders_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare ctx record;
begin
  if new.state = old.state then return new; end if;
  select e.name as event_name, e.allied, t.name as type_name into ctx
    from public.listings l join public.events e on e.id = l.event_id join public.ticket_types t on t.id = l.ticket_type_id
   where l.id = new.listing_id;
  if new.state = 'held' then
    perform public.notify(new.buyer_id, 'compra_pagada', 'Pago recibido: tu plata está retenida',
      ctx.event_name || ' · ' || ctx.type_name || '. El vendedor no recibe nada hasta que tengas tu entrada y pase el evento.', '/mis-entradas', 'order:' || new.id || ':held:b');
    perform public.notify(new.seller_id, 'venta', 'Vendiste tu entrada en ' || public.clp(new.price),
      ctx.event_name || ' · ' || ctx.type_name || case when ctx.allied then '. La productora la reemite al comprador; no tienes que hacer nada.' else '. Transfiérele la entrada al comprador y márcalo en Mi perfil.' end,
      '/mi-perfil#ventas', 'order:' || new.id || ':held:s');
  elsif new.state in ('reissued', 'transferred') then
    perform public.notify(new.buyer_id, 'entrada_lista', 'Tu entrada está lista',
      ctx.event_name || ' · ' || ctx.type_name || '. Revísala en Mis entradas.', '/mis-entradas', 'order:' || new.id || ':lista');
  elsif new.state = 'disputed' then
    perform public.notify(new.seller_id, 'reclamo', 'El comprador reportó un problema',
      ctx.event_name || ' · ' || ctx.type_name || '. El pago sigue retenido mientras lo revisamos.', '/mi-perfil#ventas', 'order:' || new.id || ':disputa');
  elsif new.state = 'released' then
    perform public.notify(new.seller_id, 'pago_liberado', 'Se liberó tu pago de ' || public.clp(new.price),
      ctx.event_name || ' · ' || ctx.type_name || '.', '/mi-perfil#billetera', 'order:' || new.id || ':liberado');
    perform public.notify(new.buyer_id, 'opina', '¿Cómo te fue con tu entrada?',
      ctx.event_name || '. Califica al vendedor: ayuda a quienes compran después.', '/mis-entradas', 'order:' || new.id || ':opina');
  elsif new.state = 'refunded' then
    perform public.notify(new.buyer_id, 'reembolso', 'Te devolvimos ' || public.clp(new.total),
      ctx.event_name || ' · ' || ctx.type_name || '. Al vendedor no se le pagó nada.', '/mis-entradas', 'order:' || new.id || ':reembolso:b');
    perform public.notify(new.seller_id, 'venta_reembolsada', 'Una venta fue reembolsada',
      ctx.event_name || ' · ' || ctx.type_name || '. El comprador recuperó su plata.', '/mi-perfil#ventas', 'order:' || new.id || ':reembolso:s');
  end if;
  return new;
end $$;
create trigger orders_notify after update of state on public.orders
  for each row execute function public.orders_notify();

create function public.direct_deals_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare ctx record;
begin
  select e.name as event_name, t.name as type_name into ctx
    from public.listings l join public.events e on e.id = l.event_id join public.ticket_types t on t.id = l.ticket_type_id
   where l.id = new.listing_id;
  if tg_op = 'INSERT' then
    perform public.notify(new.seller_id, 'trato_reserva', 'Reservaron tu entrada',
      ctx.event_name || ' · ' || ctx.type_name || '. Escríbele al comprador por WhatsApp desde Mi perfil.', '/mi-perfil#tratos', 'deal:' || new.id || ':reserva');
  elsif new.gift_received_at is not null and old.gift_received_at is null then
    perform public.notify(new.seller_id, 'trato_recibida', 'Confirmaron que recibieron la entrada',
      ctx.event_name || '. Ya te pueden transferir ' || public.clp(new.price) || '. Cuando te llegue, márcala vendida.', '/mi-perfil#tratos', 'deal:' || new.id || ':recibida');
  elsif new.status = 'reportada' and old.status <> 'reportada' then
    perform public.notify(case when new.closed_by = new.buyer_id then new.seller_id else new.buyer_id end, 'trato_reporte', 'Reportaron un problema en un trato',
      ctx.event_name || '. Lo estamos revisando.', '/mi-perfil#tratos', 'deal:' || new.id || ':reporte');
  end if;
  return new;
end $$;
create trigger direct_deals_notify after insert or update on public.direct_deals
  for each row execute function public.direct_deals_notify();

-- Every five minutes when pg_cron is available (Supabase). Elsewhere the feeds and the daily HTTP
-- job run the same function, so nothing depends on it.
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('revent-jobs', '*/5 * * * *', 'select public.run_jobs()');
exception when others then
  raise notice 'pg_cron not scheduled: %', sqlerrm;
end $$;

-- Privileges ----------------------------------------------------------------------------------------
revoke all on function public.notify(uuid, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.issue_ticket(uuid, boolean, text, text) from public, anon, authenticated;
revoke all on function public.run_jobs() from public, anon, authenticated;
revoke all on function public.order_context(uuid) from public, anon, authenticated;
revoke all on function public.email_outbox(integer) from public, anon, authenticated;
revoke all on function public.mark_emailed(bigint[]) from public, anon, authenticated;
revoke all on function public.offers_notify() from public, anon, authenticated;
revoke all on function public.orders_notify() from public, anon, authenticated;
revoke all on function public.direct_deals_notify() from public, anon, authenticated;
revoke all on function public.my_notifications() from public, anon;
revoke all on function public.mark_notifications_read() from public, anon;
revoke all on function public.resolve_dispute(uuid, text, text) from public, anon;
revoke all on function public.my_orders() from public, anon;
grant execute on function public.my_notifications() to authenticated;
grant execute on function public.mark_notifications_read() to authenticated;
grant execute on function public.resolve_dispute(uuid, text, text) to authenticated;
grant execute on function public.my_orders() to authenticated;
-- 0007 left these two callable by signed-out visitors through the default grant.
revoke all on function public.create_order(uuid, uuid) from public, anon;
revoke all on function public.open_dispute(uuid, text) from public, anon;
