-- 0005_offers.sql — real offers between users (PLAN §4 "Oferta", §5.8).
-- Every change goes through a SECURITY DEFINER function that checks who is calling and what state
-- the offer is in; users can only read their own offers (as buyer or seller). Nothing is charged here:
-- payment stays simulated until the payment provider (R1) is resolved.

create type public.offer_status as enum ('pendiente', 'contraoferta', 'aceptada', 'rechazada', 'vencida', 'retirada', 'pagada');

create table public.offers (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  buyer_id uuid not null references auth.users (id),
  seller_id uuid not null references auth.users (id),
  amount integer not null check (amount > 0),
  counter_amount integer check (counter_amount is null or counter_amount > 0),
  status public.offer_status not null default 'pendiente',
  rounds smallint not null default 1 check (rounds between 1 and 2),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (buyer_id <> seller_id)
);
alter table public.offers enable row level security;
create index offers_seller_idx on public.offers (seller_id, created_at desc);
create index offers_buyer_idx on public.offers (buyer_id, created_at desc);
create index offers_open_expiry_idx on public.offers (expires_at) where status in ('pendiente', 'contraoferta', 'aceptada');
-- One open offer per buyer and listing.
create unique index offers_one_open_per_buyer on public.offers (listing_id, buyer_id) where status in ('pendiente', 'contraoferta', 'aceptada');

create policy "offers: parties read" on public.offers for select
  using (buyer_id = auth.uid() or seller_id = auth.uid() or public.is_admin());
-- No insert/update/delete policies: only the functions below change offers.

-- Expiry (lazy: every offer function runs it first) ------------------------------------------
create function public.expire_offers() returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in
    update public.offers set status = 'vencida', updated_at = now()
     where status in ('pendiente', 'contraoferta', 'aceptada') and expires_at < now()
    returning listing_id, status
  loop
    -- An accepted offer that was not paid in time gives the ticket back to the market.
    update public.listings l set status = 'publicada'
     where l.id = r.listing_id and l.status = 'reservada'
       and not exists (select 1 from public.offers o where o.listing_id = l.id and o.status = 'aceptada');
  end loop;
end $$;

create function public.offer_min(price integer) returns integer
language sql immutable as $$ select (ceil(price * 0.3 / 100.0) * 100)::integer $$;

-- Buyer: make an offer ----------------------------------------------------------------------
create function public.make_offer(p_listing uuid, p_amount integer) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  l record;
  deadline timestamptz;
  new_id uuid;
begin
  if me is null then raise exception 'sesion' using errcode = '28000'; end if;
  perform public.expire_offers();
  select li.id, li.seller_id, li.price, li.status, e.starts_at, e.regulated, t.official_price
    into l
    from public.listings li
    join public.events e on e.id = li.event_id
    join public.ticket_types t on t.id = li.ticket_type_id
   where li.id = p_listing;
  if not found or l.status <> 'publicada' then raise exception 'no_disponible' using errcode = 'P0001'; end if;
  if l.seller_id = me then raise exception 'propia' using errcode = 'P0001'; end if;
  if p_amount is null or p_amount < public.offer_min(l.price) then raise exception 'muy_bajo' using errcode = 'P0001'; end if;
  -- Ley 19.327: professional football can never be paid above the official price.
  if l.regulated = 'ley_19327' and p_amount > l.official_price then raise exception 'sobre_maximo' using errcode = 'P0001'; end if;
  if p_amount > 5000000 then raise exception 'muy_alto' using errcode = 'P0001'; end if;
  if (select count(*) from public.offers where buyer_id = me and status in ('pendiente', 'contraoferta', 'aceptada')) >= 3 then
    raise exception 'limite' using errcode = 'P0001';
  end if;
  if (select count(*) from public.offers where buyer_id = me and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'limite' using errcode = 'P0001';
  end if;
  -- The seller has 2 hours, or until 3 hours before the event, whichever comes first.
  deadline := least(now() + interval '2 hours', l.starts_at - interval '3 hours');
  if deadline < now() + interval '10 minutes' then raise exception 'muy_tarde' using errcode = 'P0001'; end if;
  begin
    insert into public.offers (listing_id, buyer_id, seller_id, amount, expires_at)
    values (p_listing, me, l.seller_id, p_amount, deadline)
    returning id into new_id;
  exception when unique_violation then
    raise exception 'ya_ofertaste' using errcode = 'P0001';
  end;
  return new_id;
end $$;

-- Seller: accept, reject or counter -----------------------------------------------------------
create function public.respond_offer(p_offer uuid, p_action text, p_counter integer default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  o record;
begin
  if me is null then raise exception 'sesion' using errcode = '28000'; end if;
  perform public.expire_offers();
  select ofr.*, li.price, li.status as listing_status, e.regulated, t.official_price
    into o
    from public.offers ofr
    join public.listings li on li.id = ofr.listing_id
    join public.events e on e.id = li.event_id
    join public.ticket_types t on t.id = li.ticket_type_id
   where ofr.id = p_offer
     for update of ofr;
  if not found or o.seller_id <> me then raise exception 'no_encontrada' using errcode = 'P0001'; end if;
  if o.status <> 'pendiente' then raise exception 'ya_respondida' using errcode = 'P0001'; end if;

  if p_action = 'aceptar' then
    if o.listing_status <> 'publicada' then raise exception 'no_disponible' using errcode = 'P0001'; end if;
    update public.offers set status = 'aceptada', expires_at = now() + interval '15 minutes', updated_at = now() where id = p_offer;
    update public.listings set status = 'reservada' where id = o.listing_id;
  elsif p_action = 'rechazar' then
    update public.offers set status = 'rechazada', updated_at = now() where id = p_offer;
  elsif p_action = 'contraofertar' then
    if o.rounds >= 2 then raise exception 'sin_rondas' using errcode = 'P0001'; end if;
    if p_counter is null or p_counter <= o.amount or p_counter > o.price then raise exception 'contra_invalida' using errcode = 'P0001'; end if;
    if o.regulated = 'ley_19327' and p_counter > o.official_price then raise exception 'sobre_maximo' using errcode = 'P0001'; end if;
    update public.offers
       set status = 'contraoferta', counter_amount = p_counter, expires_at = now() + interval '2 hours', updated_at = now()
     where id = p_offer;
  else
    raise exception 'accion_invalida' using errcode = 'P0001';
  end if;
end $$;

-- Buyer: accept a counter-offer, withdraw, or pay an accepted offer (payment simulated) -------------
create function public.buyer_offer_action(p_offer uuid, p_action text) returns void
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
    if o.status <> 'aceptada' then raise exception 'no_pagable' using errcode = 'P0001'; end if;
    update public.offers set status = 'pagada', updated_at = now() where id = p_offer;
    update public.listings set status = 'vendida' where id = o.listing_id and status = 'reservada';
    update public.tickets t set status = 'vendida' from public.listings li where li.id = o.listing_id and t.id = li.ticket_id and t.status = 'activa';
    -- Anyone else waiting on this ticket is told it is gone.
    update public.offers set status = 'vencida', updated_at = now()
     where listing_id = o.listing_id and id <> p_offer and status in ('pendiente', 'contraoferta');
  else
    raise exception 'accion_invalida' using errcode = 'P0001';
  end if;
end $$;

-- Feed for Mi perfil: offers I sent and offers I received, with what the page needs to show -----
create function public.my_offers()
returns table (
  id uuid, role text, status public.offer_status, amount integer, counter_amount integer, rounds smallint,
  expires_at timestamptz, created_at timestamptz, updated_at timestamptz,
  listing_id uuid, listing_price integer, event_slug text, event_name text, ticket_type text, counterpart text
)
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  perform public.expire_offers();
  return query
    select o.id, case when o.buyer_id = auth.uid() then 'comprador' else 'vendedor' end,
           o.status, o.amount, o.counter_amount, o.rounds, o.expires_at, o.created_at, o.updated_at,
           li.id, li.price, e.slug, e.name, t.name,
           -- Only the other party's display name, never contact data.
           (select p.display_name from public.profiles p where p.user_id = case when o.buyer_id = auth.uid() then o.seller_id else o.buyer_id end)
      from public.offers o
      join public.listings li on li.id = o.listing_id
      join public.events e on e.id = li.event_id
      join public.ticket_types t on t.id = li.ticket_type_id
     where o.buyer_id = auth.uid() or o.seller_id = auth.uid()
     order by o.updated_at desc
     limit 100;
end $$;

revoke all on function public.expire_offers() from public;
revoke all on function public.make_offer(uuid, integer) from public;
revoke all on function public.respond_offer(uuid, text, integer) from public;
revoke all on function public.buyer_offer_action(uuid, text) from public;
revoke all on function public.my_offers() from public;
grant execute on function public.make_offer(uuid, integer) to authenticated;
grant execute on function public.respond_offer(uuid, text, integer) to authenticated;
grant execute on function public.buyer_offer_action(uuid, text) to authenticated;
grant execute on function public.my_offers() to authenticated;
