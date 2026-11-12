-- 0009_direct_deals.sql — "trato directo": an exception only for events flagged direct_deal (the
-- Gala Comercial UC, 12-nov-2026). Its tickets are sold by Early, which allows gifting but not
-- resale, and Revent cannot charge yet. So the buyer reserves the ticket, both sides get each other's
-- name and WhatsApp (with explicit consent), the seller gifts the ticket in Early, the buyer transfers
-- the money directly, and the seller marks it sold so it leaves the site. No money passes through
-- Revent and no fee is charged. Everything else on the platform keeps the normal flow.

alter table public.events add column direct_deal boolean not null default false;

-- Consent to share one's phone with the other party of a direct deal (Ley 21.719: explicit, versioned).
alter table public.consents drop constraint if exists consents_kind_check;
alter table public.consents add constraint consents_kind_check check (kind in ('terminos', 'privacidad', 'marketing', 'contacto_trato_directo'));

create type public.direct_deal_status as enum ('reservada', 'vendida', 'cancelada', 'vencida', 'reportada');

create table public.direct_deals (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  buyer_id uuid not null references auth.users (id),
  seller_id uuid not null references auth.users (id),
  price integer not null check (price > 0),
  status public.direct_deal_status not null default 'reservada',
  expires_at timestamptz not null,
  closed_by uuid references auth.users (id),
  report text check (report is null or char_length(report) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (buyer_id <> seller_id)
);
alter table public.direct_deals enable row level security;
create unique index direct_deals_one_open_per_listing on public.direct_deals (listing_id) where status = 'reservada';
create index direct_deals_buyer_idx on public.direct_deals (buyer_id, created_at desc);
create index direct_deals_seller_idx on public.direct_deals (seller_id, created_at desc);
create policy "direct_deals: parties read" on public.direct_deals for select
  using (buyer_id = auth.uid() or seller_id = auth.uid() or public.is_admin());
-- No write policies: only the functions below.

-- Hours a reservation lasts while buyer and seller coordinate on WhatsApp.
create function public.direct_deal_hours() returns integer language sql immutable as $$ select 12 $$;

create function public.expire_direct_deals() returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in
    update public.direct_deals set status = 'vencida', updated_at = now()
     where status = 'reservada' and expires_at < now()
    returning listing_id
  loop
    update public.listings set status = 'publicada' where id = r.listing_id and status = 'reservada';
  end loop;
end $$;

-- Buyer: reserve a ticket and get the seller's contact ----------------------------------------
create function public.request_direct_deal(p_listing uuid, p_version text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  l record;
  new_id uuid;
begin
  if me is null then raise exception 'sesion' using errcode = '28000'; end if;
  perform public.expire_direct_deals();
  if (select phone from public.profiles where user_id = me) is null then raise exception 'sin_celular' using errcode = 'P0001'; end if;
  select li.id, li.seller_id, li.price, li.status, e.direct_deal into l
    from public.listings li join public.events e on e.id = li.event_id
   where li.id = p_listing
     for update of li;
  if not found or not l.direct_deal then raise exception 'no_aplica' using errcode = 'P0001'; end if;
  if l.status <> 'publicada' then raise exception 'no_disponible' using errcode = 'P0001'; end if;
  if l.seller_id = me then raise exception 'propia' using errcode = 'P0001'; end if;
  if (select count(*) from public.direct_deals where buyer_id = me and status = 'reservada') >= 2 then raise exception 'limite' using errcode = 'P0001'; end if;
  if (select count(*) from public.direct_deals where buyer_id = me and created_at > now() - interval '1 day') >= 6 then raise exception 'limite' using errcode = 'P0001'; end if;

  insert into public.consents (user_id, kind, version) values (me, 'contacto_trato_directo', coalesce(nullif(p_version, ''), 'sin-version'));
  insert into public.direct_deals (listing_id, buyer_id, seller_id, price, expires_at)
  values (l.id, me, l.seller_id, l.price, now() + make_interval(hours => public.direct_deal_hours()))
  returning id into new_id;
  update public.listings set status = 'reservada' where id = l.id;
  return new_id;
end $$;

-- Either party: the deal feed, with the other party's name and phone ---------------------------
create function public.my_direct_deals()
returns table (
  id uuid, role text, status public.direct_deal_status, price integer, expires_at timestamptz, created_at timestamptz,
  listing_id uuid, event_slug text, event_name text, ticket_type text, counterpart text, counterpart_phone text
)
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  perform public.expire_direct_deals();
  return query
    select d.id, case when d.buyer_id = auth.uid() then 'comprador' else 'vendedor' end, d.status, d.price, d.expires_at, d.created_at,
           l.id, e.slug, e.name, t.name, p.display_name,
           -- The phone is shared only while the deal is open or once it closed as sold.
           case when d.status in ('reservada', 'vendida', 'reportada') then p.phone end
      from public.direct_deals d
      join public.listings l on l.id = d.listing_id
      join public.events e on e.id = l.event_id
      join public.ticket_types t on t.id = l.ticket_type_id
      join public.profiles p on p.user_id = case when d.buyer_id = auth.uid() then d.seller_id else d.buyer_id end
     where d.buyer_id = auth.uid() or d.seller_id = auth.uid()
     order by d.created_at desc
     limit 50;
end $$;

-- Close a deal: seller marks sold or not done; buyer can cancel; either can report -------------
create function public.close_direct_deal(p_deal uuid, p_action text, p_report text default null) returns public.direct_deal_status
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  d public.direct_deals%rowtype;
  to_status public.direct_deal_status;
begin
  if me is null then raise exception 'sesion' using errcode = '28000'; end if;
  perform public.expire_direct_deals();
  select * into d from public.direct_deals where id = p_deal for update;
  if not found or (d.buyer_id <> me and d.seller_id <> me) then raise exception 'no_encontrado' using errcode = 'P0001'; end if;

  if p_action = 'reportar' then
    if p_report is null or char_length(trim(p_report)) < 10 then raise exception 'motivo_corto' using errcode = 'P0001'; end if;
    if d.status not in ('reservada', 'vendida') then raise exception 'cerrado' using errcode = 'P0001'; end if;
    update public.direct_deals set status = 'reportada', report = left(trim(p_report), 1000), closed_by = me, updated_at = now() where id = d.id;
    return 'reportada';
  end if;

  if d.status <> 'reservada' then raise exception 'cerrado' using errcode = 'P0001'; end if;
  if p_action = 'vendida' and me = d.seller_id then
    to_status := 'vendida';
    update public.listings set status = 'vendida' where id = d.listing_id;
    update public.tickets t set status = 'vendida' from public.listings l where l.id = d.listing_id and t.id = l.ticket_id and t.status = 'activa';
    update public.profiles set completed_sales = completed_sales + 1 where user_id = d.seller_id;
  elsif p_action = 'cancelar' then
    to_status := 'cancelada';
    update public.listings set status = 'publicada' where id = d.listing_id and status = 'reservada';
  else
    raise exception 'accion_invalida' using errcode = 'P0001';
  end if;
  update public.direct_deals set status = to_status, closed_by = me, updated_at = now() where id = d.id;
  return to_status;
end $$;

revoke all on function public.expire_direct_deals() from public, anon, authenticated;
revoke all on function public.request_direct_deal(uuid, text) from public, anon;
revoke all on function public.my_direct_deals() from public, anon;
revoke all on function public.close_direct_deal(uuid, text, text) from public, anon;
grant execute on function public.request_direct_deal(uuid, text) to authenticated;
grant execute on function public.my_direct_deals() to authenticated;
grant execute on function public.close_direct_deal(uuid, text, text) to authenticated;
