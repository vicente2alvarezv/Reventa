-- 0012_waitlist_reviews_chat_panels.sql — M4 and M5.
--   M4: waiting list with alerts, reviews after a completed order.
--   M5: private chat per order with contact data masked (PLAN §6, H7), organizer panel
--       (settings, traceability, export), admin panel (disputes, metrics, export, organizer members).
-- RLS on every new table. Everything users do goes through SECURITY DEFINER functions that check
-- who is calling; server-only helpers are revoked from the API roles.

-- ============================== M4 · Waiting list =================================================
create table public.waitlist (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  max_price integer check (max_price is null or max_price > 0),
  created_at timestamptz not null default now(),
  last_alert_at timestamptz,
  unique (user_id, event_id)
);
alter table public.waitlist enable row level security;
create index waitlist_event_idx on public.waitlist (event_id);
create policy "waitlist: owner reads" on public.waitlist for select using (user_id = auth.uid());

create function public.join_waitlist(p_event_slug text, p_max_price integer default null) returns void
language plpgsql security definer set search_path = public as $$
declare ev uuid;
begin
  if auth.uid() is null then raise exception 'sesion' using errcode = '28000'; end if;
  select id into ev from public.events where slug = p_event_slug and starts_at > now();
  if not found then raise exception 'evento_no_disponible' using errcode = 'P0001'; end if;
  if p_max_price is not null and (p_max_price < 1000 or p_max_price > 5000000) then raise exception 'monto_invalido' using errcode = 'P0001'; end if;
  if (select count(*) from public.waitlist where user_id = auth.uid()) >= 20 then raise exception 'limite' using errcode = 'P0001'; end if;
  insert into public.waitlist (user_id, event_id, max_price) values (auth.uid(), ev, p_max_price)
  on conflict (user_id, event_id) do update set max_price = excluded.max_price;
end $$;

create function public.leave_waitlist(p_event_slug text) returns void
language sql security definer set search_path = public as $$
  delete from public.waitlist w using public.events e where e.id = w.event_id and e.slug = p_event_slug and w.user_id = auth.uid()
$$;

create function public.my_waitlist()
returns table (event_slug text, event_name text, starts_at timestamptz, max_price integer, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select e.slug, e.name, e.starts_at, w.max_price, w.created_at
    from public.waitlist w join public.events e on e.id = w.event_id
   where w.user_id = auth.uid() and e.starts_at > now()
   order by e.starts_at
$$;

-- A listing that goes on sale alerts everyone waiting for that event (within their price, if set).
create function public.waitlist_alert() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  ev record;
  type_name text;
  w record;
begin
  if new.status <> 'publicada' or (tg_op = 'UPDATE' and old.status = 'publicada') then return new; end if;
  select e.slug, e.name, e.direct_deal into ev from public.events e where e.id = new.event_id;
  select t.name into type_name from public.ticket_types t where t.id = new.ticket_type_id;
  for w in
    update public.waitlist set last_alert_at = now()
     where event_id = new.event_id and user_id <> new.seller_id
       and (max_price is null or new.price <= max_price)
       -- At most one alert per person, event and hour: a listing reserved and released does not nag.
       and (last_alert_at is null or last_alert_at < now() - interval '1 hour')
    returning user_id
  loop
    perform public.notify(w.user_id, 'lista_espera', 'Hay una entrada para ' || ev.name,
      type_name || ' a ' || public.clp(case when ev.direct_deal then new.price else new.price + public.service_fee(new.price) end) || ' en total. Las entradas se van rápido.',
      '/evento/' || ev.slug, 'wait:' || new.id || ':' || w.user_id);
  end loop;
  return new;
end $$;
create trigger waitlist_alert after insert or update of status on public.listings
  for each row execute function public.waitlist_alert();

-- ============================== Shared · contact masking ============================================
-- Same rules as lib/domain/chat.ts maskContact() (a unit test compares both).
create function public.mask_contact(p_text text) returns text
language sql immutable as $$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(p_text,
    '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '•••', 'g'),
    '(https?://|www\.|wa\.me/|instagram\.com/|t\.me/)\S*', '•••', 'gi'),
    '@[A-Za-z0-9_.]{3,}', '•••', 'g'),
    '\+?\d(?:[\s().-]*\d){7,}', '•••', 'g')
$$;

-- ============================== M4 · Reviews ========================================================
create table public.reviews (
  order_id uuid primary key references public.orders (id),
  seller_id uuid not null references auth.users (id),
  buyer_id uuid not null references auth.users (id),
  rating smallint not null check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 500),
  seller_reply text check (seller_reply is null or char_length(seller_reply) <= 500),
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  replied_at timestamptz
);
alter table public.reviews enable row level security;
create index reviews_seller_idx on public.reviews (seller_id, created_at desc);
create policy "reviews: parties and admins read" on public.reviews for select
  using (buyer_id = auth.uid() or seller_id = auth.uid() or public.is_admin());

-- Only the buyer of a completed order, once. Contact data in the comment is masked.
create function public.leave_review(p_order uuid, p_rating integer, p_comment text default '') returns void
language plpgsql security definer set search_path = public as $$
declare o record;
begin
  select buyer_id, seller_id, state into o from public.orders where id = p_order;
  if not found or o.buyer_id is distinct from auth.uid() then raise exception 'no_encontrada' using errcode = 'P0001'; end if;
  if o.state <> 'released' then raise exception 'aun_no' using errcode = 'P0001'; end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then raise exception 'nota_invalida' using errcode = 'P0001'; end if;
  begin
    insert into public.reviews (order_id, seller_id, buyer_id, rating, comment)
    values (p_order, o.seller_id, o.buyer_id, p_rating, left(public.mask_contact(trim(coalesce(p_comment, ''))), 500));
  exception when unique_violation then
    raise exception 'ya_opinaste' using errcode = 'P0001';
  end;
  perform public.notify(o.seller_id, 'resena', 'Te dejaron una reseña de ' || p_rating || (case when p_rating = 1 then ' estrella' else ' estrellas' end),
    'Aparece en tu perfil público. Puedes responderla desde Mi perfil.', '/mi-perfil#ventas', 'review:' || p_order);
end $$;

create function public.reply_review(p_order uuid, p_reply text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_reply is null or char_length(trim(p_reply)) < 3 then raise exception 'respuesta_corta' using errcode = 'P0001'; end if;
  update public.reviews set seller_reply = left(public.mask_contact(trim(p_reply)), 500), replied_at = now()
   where order_id = p_order and seller_id = auth.uid() and seller_reply is null;
  if not found then raise exception 'no_encontrada' using errcode = 'P0001'; end if;
end $$;

-- Public: a seller's reviews as buyers see them (first name and initial only, month, no exact date).
create function public.seller_reviews(p_seller uuid)
returns table (order_id uuid, rating smallint, comment text, buyer_name text, event_name text, month text, seller_reply text)
language sql stable security definer set search_path = public as $$
  select r.order_id, r.rating, r.comment,
         split_part(p.display_name, ' ', 1) || coalesce(' ' || nullif(left(split_part(p.display_name, ' ', 2), 1), '') || '.', ''),
         e.name, to_char(r.created_at, 'YYYY-MM'), r.seller_reply
    from public.reviews r
    join public.profiles p on p.user_id = r.buyer_id
    join public.orders o on o.id = r.order_id
    join public.listings l on l.id = o.listing_id
    join public.events e on e.id = l.event_id
   where r.seller_id = p_seller and not r.hidden
   order by r.created_at desc
   limit 100
$$;

create function public.seller_ratings(p_sellers uuid[])
returns table (seller_id uuid, rating_avg float8, review_count integer)
language sql stable security definer set search_path = public as $$
  select r.seller_id, avg(r.rating)::float8, count(*)::integer
    from public.reviews r
   where r.seller_id = any (p_sellers) and not r.hidden
   group by r.seller_id
$$;

-- What the buyer or seller of an order needs to show the review box.
create function public.my_reviews()
returns table (order_id uuid, role text, rating smallint, comment text, seller_reply text)
language sql stable security definer set search_path = public as $$
  select r.order_id, case when r.buyer_id = auth.uid() then 'comprador' else 'vendedor' end, r.rating, r.comment, r.seller_reply
    from public.reviews r
   where r.buyer_id = auth.uid() or r.seller_id = auth.uid()
$$;

-- ============================== M5 · Private chat per order ==========================================
create table public.order_messages (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  sender_id uuid not null references auth.users (id),
  -- What the other party sees: contact data replaced. The original is kept for admins only (disputes).
  body text not null check (char_length(body) between 1 and 500),
  body_original text not null check (char_length(body_original) between 1 and 500),
  flagged boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.order_messages enable row level security;
create index order_messages_order_idx on public.order_messages (order_id, id);
create policy "order_messages: admins read" on public.order_messages for select using (public.is_admin());
-- Parties read only through order_chat(), which never returns body_original.

create function public.send_order_message(p_order uuid, p_body text) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  o record;
  clean text := trim(coalesce(p_body, ''));
  shown text;
  ctx text;
begin
  if me is null then raise exception 'sesion' using errcode = '28000'; end if;
  select buyer_id, seller_id, state, listing_id into o from public.orders where id = p_order;
  if not found or (o.buyer_id <> me and o.seller_id <> me) then raise exception 'no_encontrada' using errcode = 'P0001'; end if;
  if o.state in ('pending_payment', 'cancelled') then raise exception 'chat_cerrado' using errcode = 'P0001'; end if;
  if char_length(clean) < 1 or char_length(clean) > 500 then raise exception 'mensaje_invalido' using errcode = 'P0001'; end if;
  if (select count(*) from public.order_messages where sender_id = me and created_at > now() - interval '1 hour') >= 40 then raise exception 'limite' using errcode = 'P0001'; end if;
  shown := public.mask_contact(clean);
  insert into public.order_messages (order_id, sender_id, body, body_original, flagged) values (p_order, me, shown, clean, shown <> clean);
  select e.name into ctx from public.listings l join public.events e on e.id = l.event_id where l.id = o.listing_id;
  -- One notice per conversation and quarter of an hour, not one per message.
  perform public.notify(case when me = o.buyer_id then o.seller_id else o.buyer_id end, 'mensaje', 'Tienes un mensaje nuevo',
    ctx || '. Respóndelo desde ' || case when me = o.buyer_id then 'Mi perfil, en Mis ventas.' else 'Mis entradas.' end,
    case when me = o.buyer_id then '/mi-perfil#ventas' else '/mis-entradas' end,
    'msg:' || p_order || ':' || case when me = o.buyer_id then 's' else 'b' end || ':' || floor(extract(epoch from now()) / 900)::bigint);
  -- true when contact data was hidden, so the page can explain why.
  return shown <> clean;
end $$;

create function public.order_chat(p_order uuid)
returns table (id bigint, mine boolean, body text, masked boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from public.orders o where o.id = p_order and (o.buyer_id = auth.uid() or o.seller_id = auth.uid())) then
    raise exception 'no_encontrada' using errcode = 'P0001';
  end if;
  return query
    select m.id, m.sender_id = auth.uid(), m.body, m.flagged, m.created_at
      from public.order_messages m
     where m.order_id = p_order
     order by m.id
     limit 200;
end $$;

-- ============================== M5 · Organizer panel =================================================
-- What an organizer decides about resale lives apart from the catalog, so re-seeding never undoes it.
create table public.event_settings (
  event_id uuid primary key references public.events (id) on delete cascade,
  cap_pct numeric(5,2) not null check (cap_pct between 0 and 100),
  resale_enabled boolean not null default true,
  updated_by uuid references auth.users (id),
  updated_at timestamptz not null default now()
);
alter table public.event_settings enable row level security;
create policy "event_settings: public read" on public.event_settings for select using (true);

-- The cap the trigger enforces is the organizer's, when they set one.
create or replace function public.enforce_listing_cap() returns trigger language plpgsql as $$
declare
  cap numeric;
  reg text;
  official integer;
  max_price integer;
  enabled boolean;
begin
  select coalesce(s.cap_pct, e.cap_pct), e.regulated, coalesce(s.resale_enabled, e.resale_enabled)
    into cap, reg, enabled
    from public.events e left join public.event_settings s on s.event_id = e.id
   where e.id = new.event_id;
  if tg_op = 'INSERT' and not enabled then
    raise exception 'resale is disabled for event %', new.event_id using errcode = 'check_violation';
  end if;
  select t.official_price into official from public.ticket_types t where t.id = new.ticket_type_id;
  max_price := floor(round(new.paid_price * (1 + cap / 100)) / 10) * 10;
  if reg = 'ley_19327' then
    max_price := least(max_price, official);
  end if;
  if new.price > max_price then
    raise exception 'listing price % exceeds cap % for event %', new.price, max_price, new.event_id
      using errcode = 'check_violation';
  end if;
  return new;
end $$;

create function public.my_organizations()
returns table (organizer_id uuid, name text, role public.organizer_role)
language sql stable security definer set search_path = public as $$
  select o.id, o.name, m.role
    from public.organizer_members m join public.organizers o on o.id = m.organizer_id
   where m.user_id = auth.uid()
   order by o.name
$$;

create function public.organizer_events(p_org uuid)
returns table (
  event_id uuid, slug text, name text, starts_at timestamptz, direct_deal boolean, cap_pct numeric, resale_enabled boolean,
  official_from integer, published integer, price_avg integer, price_min integer,
  sold integer, volume integer, reserved integer, waiting integer, disputes integer
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_organizer_member(p_org) and not public.is_admin() then raise exception 'sin_permiso' using errcode = '42501'; end if;
  return query
    select e.id, e.slug, e.name, e.starts_at, e.direct_deal, coalesce(s.cap_pct, e.cap_pct), coalesce(s.resale_enabled, e.resale_enabled),
           (select min(t.official_price) from public.ticket_types t where t.event_id = e.id),
           (select count(*)::integer from public.listings l where l.event_id = e.id and l.status = 'publicada'),
           (select avg(l.price)::integer from public.listings l where l.event_id = e.id and l.status = 'publicada'),
           (select min(l.price) from public.listings l where l.event_id = e.id and l.status = 'publicada'),
           -- Sold: paid orders that were not refunded, plus direct deals closed as sold.
           (select count(*)::integer from public.orders o join public.listings l on l.id = o.listing_id where l.event_id = e.id and o.state in ('held', 'reissued', 'transferred', 'checked_in', 'disputed', 'released'))
             + (select count(*)::integer from public.direct_deals d join public.listings l on l.id = d.listing_id where l.event_id = e.id and d.status = 'vendida'),
           (select coalesce(sum(o.price), 0)::integer from public.orders o join public.listings l on l.id = o.listing_id where l.event_id = e.id and o.state in ('held', 'reissued', 'transferred', 'checked_in', 'disputed', 'released'))
             + (select coalesce(sum(d.price), 0)::integer from public.direct_deals d join public.listings l on l.id = d.listing_id where l.event_id = e.id and d.status = 'vendida'),
           (select count(*)::integer from public.direct_deals d join public.listings l on l.id = d.listing_id where l.event_id = e.id and d.status = 'reservada')
             + (select count(*)::integer from public.listings l where l.event_id = e.id and l.status = 'reservada' and not e.direct_deal),
           (select count(*)::integer from public.waitlist w where w.event_id = e.id),
           (select count(*)::integer from public.disputes d join public.orders o on o.id = d.order_id join public.listings l on l.id = o.listing_id where l.event_id = e.id)
             + (select count(*)::integer from public.direct_deals d join public.listings l on l.id = d.listing_id where l.event_id = e.id and d.status = 'reportada')
      from public.events e left join public.event_settings s on s.event_id = e.id
     where e.organizer_id = p_org
     order by e.starts_at;
end $$;

create function public.organizer_update_event(p_event uuid, p_cap numeric, p_resale boolean) returns void
language plpgsql security definer set search_path = public as $$
declare e record;
begin
  select ev.organizer_id, ev.cap_pct, ev.resale_enabled into e from public.events ev where ev.id = p_event;
  if not found or e.organizer_id is null or not public.is_organizer_member(e.organizer_id, array['owner', 'ops']::public.organizer_role[]) then
    raise exception 'sin_permiso' using errcode = '42501';
  end if;
  if p_cap is null or p_cap < 0 or p_cap > 100 then raise exception 'tope_invalido' using errcode = 'P0001'; end if;
  insert into public.event_settings (event_id, cap_pct, resale_enabled, updated_by) values (p_event, p_cap, coalesce(p_resale, true), auth.uid())
  on conflict (event_id) do update set cap_pct = excluded.cap_pct, resale_enabled = excluded.resale_enabled, updated_by = excluded.updated_by, updated_at = now();
  perform public.audit_write('organizer', auth.uid(), 'organizer.settings', 'event', p_event::text,
    jsonb_build_object('cap_pct', e.cap_pct, 'resale_enabled', e.resale_enabled), jsonb_build_object('cap_pct', p_cap, 'resale_enabled', coalesce(p_resale, true)));
end $$;

-- Traceability: who holds each resold ticket of an event. Door staff ("puerta") can read it too.
create function public.organizer_holders(p_event uuid)
returns table (holder text, ticket_type text, code text, channel text, status text, at timestamptz)
language plpgsql security definer set search_path = public as $$
declare org uuid;
begin
  select ev.organizer_id into org from public.events ev where ev.id = p_event;
  if org is null or not public.is_organizer_member(org) then raise exception 'sin_permiso' using errcode = '42501'; end if;
  perform public.audit_write('organizer', auth.uid(), 'organizer.holders_read', 'event', p_event::text, null, null);
  return query
    select coalesce(o.holder_name, p.display_name), t.name, o.ticket_code, 'Pago protegido'::text, o.state::text, coalesce(o.issued_at, o.updated_at)
      from public.orders o
      join public.listings l on l.id = o.listing_id
      join public.ticket_types t on t.id = l.ticket_type_id
      join public.profiles p on p.user_id = o.buyer_id
     where l.event_id = p_event and o.state in ('reissued', 'transferred', 'checked_in', 'released')
    union all
    select p.display_name, t.name, null::text, 'Trato directo'::text, d.status::text, d.updated_at
      from public.direct_deals d
      join public.listings l on l.id = d.listing_id
      join public.ticket_types t on t.id = l.ticket_type_id
      join public.profiles p on p.user_id = d.buyer_id
     where l.event_id = p_event and d.status = 'vendida'
    order by 6 desc
    limit 5000;
end $$;

-- ============================== M5 · Admin panel =======================================================
create function public.admin_disputes()
returns table (
  order_id uuid, status text, reason text, opened_at timestamptz, resolution_note text, resolved_at timestamptz,
  prior_state public.escrow_state, state public.escrow_state, price integer, total integer,
  event_name text, ticket_type text, allied boolean, buyer text, seller text, seller_sales integer, seller_claims integer, messages integer
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'solo_admin' using errcode = '42501'; end if;
  return query
    select d.order_id, d.status, d.reason, d.opened_at, d.resolution_note, d.resolved_at, d.prior_state, o.state, o.price, o.total,
           e.name, t.name, e.allied, pb.display_name, ps.display_name, ps.completed_sales, ps.claims,
           (select count(*)::integer from public.order_messages m where m.order_id = o.id)
      from public.disputes d
      join public.orders o on o.id = d.order_id
      join public.listings l on l.id = o.listing_id
      join public.events e on e.id = l.event_id
      join public.ticket_types t on t.id = l.ticket_type_id
      join public.profiles pb on pb.user_id = o.buyer_id
      join public.profiles ps on ps.user_id = o.seller_id
     order by (d.status = 'abierta') desc, d.opened_at desc
     limit 200;
end $$;

-- The conversation of a disputed order, originals included: only for admins.
create function public.admin_order_chat(p_order uuid)
returns table (id bigint, from_buyer boolean, body text, body_original text, flagged boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'solo_admin' using errcode = '42501'; end if;
  return query
    select m.id, m.sender_id = o.buyer_id, m.body, m.body_original, m.flagged, m.created_at
      from public.order_messages m join public.orders o on o.id = m.order_id
     where m.order_id = p_order
     order by m.id;
end $$;

create function public.admin_metrics() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare result jsonb;
begin
  if not public.is_admin() then raise exception 'solo_admin' using errcode = '42501'; end if;
  select jsonb_build_object(
    'users', (select count(*) from public.profiles),
    'listings', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select status::text, count(*) as n from public.listings group by 1) x),
    'orders', (select coalesce(jsonb_object_agg(state, n), '{}'::jsonb) from (select state::text, count(*) as n from public.orders group by 1) x),
    'gmv_paid', (select coalesce(sum(price), 0) from public.orders where state in ('held', 'reissued', 'transferred', 'checked_in', 'disputed', 'released')),
    'gmv_released', (select coalesce(sum(price), 0) from public.orders where state = 'released'),
    'fees_earned', (select coalesce(sum(fee), 0) from public.orders where state = 'released'),
    'fees_pending', (select coalesce(sum(fee), 0) from public.orders where state in ('held', 'reissued', 'transferred', 'checked_in', 'disputed')),
    'refunded', (select coalesce(sum(total), 0) from public.orders where state = 'refunded'),
    'offers', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select status::text, count(*) as n from public.offers group by 1) x),
    -- H7: how far below the asking price accepted offers close.
    'offer_discount_pct', (select round(avg((l.price - o.amount) * 100.0 / l.price), 1) from public.offers o join public.listings l on l.id = o.listing_id where o.status in ('aceptada', 'pagada')),
    'direct_deals', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select status::text, count(*) as n from public.direct_deals group by 1) x),
    'direct_volume', (select coalesce(sum(price), 0) from public.direct_deals where status = 'vendida'),
    'chat_messages', (select count(*) from public.order_messages),
    'chat_bypass_attempts', (select count(*) from public.order_messages where flagged),
    'disputes_open', (select count(*) from public.disputes where status = 'abierta'),
    'disputes_refunded', (select count(*) from public.disputes where status = 'reembolsada'),
    'disputes_released', (select count(*) from public.disputes where status = 'liberada'),
    'reviews', (select count(*) from public.reviews),
    'rating_avg', (select round(avg(rating), 2) from public.reviews),
    'waitlist', (select count(*) from public.waitlist),
    -- H4: what the automatic verification decided and how often a person overrode it.
    'verifications', (select coalesce(jsonb_object_agg(decision, n), '{}'::jsonb) from (select decision::text, count(*) as n from public.verifications group by 1) x),
    'verification_overrides', (select count(*) from public.verifications where review_decision is not null and review_decision::text <> decision::text),
    'verification_ms_avg', (select round(avg(duration_ms)) from public.verifications),
    -- H3: organizers using their panel.
    'organizers_with_members', (select count(distinct organizer_id) from public.organizer_members),
    'organizer_settings_changes', (select count(*) from public.audit_log where action = 'organizer.settings'),
    'organizer_holder_reads', (select count(*) from public.audit_log where action = 'organizer.holders_read'),
    'notifications_emailed', (select count(*) from public.notifications where emailed_at is not null),
    'audit_broken_at', public.audit_verify()
  ) into result;
  return result;
end $$;

create function public.admin_orders_export()
returns table (
  order_id uuid, created_at timestamptz, state public.escrow_state, event_name text, ticket_type text,
  price integer, fee integer, total integer, buyer text, seller text, via_offer boolean, released_at timestamptz
)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'solo_admin' using errcode = '42501'; end if;
  perform public.audit_write('admin', auth.uid(), 'admin.orders_export', 'orders', 'all', null, null);
  return query
    select o.id, o.created_at, o.state, e.name, t.name, o.price, o.fee, o.total, pb.display_name, ps.display_name, o.offer_id is not null,
           (select max(x.created_at) from public.escrow_transactions x where x.order_id = o.id and x.to_state = 'released')
      from public.orders o
      join public.listings l on l.id = o.listing_id
      join public.events e on e.id = l.event_id
      join public.ticket_types t on t.id = l.ticket_type_id
      join public.profiles pb on pb.user_id = o.buyer_id
      join public.profiles ps on ps.user_id = o.seller_id
     order by o.created_at desc
     limit 20000;
end $$;

create function public.admin_organizers()
returns table (organizer_id uuid, name text, events integer, members jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'solo_admin' using errcode = '42501'; end if;
  return query
    select o.id, o.name,
           (select count(*)::integer from public.events e where e.organizer_id = o.id),
           coalesce((select jsonb_agg(jsonb_build_object('name', p.display_name, 'email', p.email, 'role', m.role) order by p.display_name)
                       from public.organizer_members m join public.profiles p on p.user_id = m.user_id where m.organizer_id = o.id), '[]'::jsonb)
      from public.organizers o
     order by o.name;
end $$;

-- Gives (or removes, with p_role null) a person's access to an organizer's panel, by their account e-mail.
create function public.admin_set_organizer_member(p_org uuid, p_email text, p_role text) returns void
language plpgsql security definer set search_path = public as $$
declare who uuid;
begin
  if not public.is_admin() then raise exception 'solo_admin' using errcode = '42501'; end if;
  select user_id into who from public.profiles where lower(email) = lower(trim(p_email));
  if not found then raise exception 'cuenta_no_existe' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.organizers where id = p_org) then raise exception 'no_encontrada' using errcode = 'P0001'; end if;
  if p_role is null then
    delete from public.organizer_members where organizer_id = p_org and user_id = who;
  else
    if p_role not in ('owner', 'ops', 'puerta') then raise exception 'rol_invalido' using errcode = 'P0001'; end if;
    insert into public.organizer_members (organizer_id, user_id, role) values (p_org, who, p_role::public.organizer_role)
    on conflict (organizer_id, user_id) do update set role = excluded.role;
  end if;
  perform public.audit_write('admin', auth.uid(), 'admin.organizer_member', 'organizer', p_org::text, null, jsonb_build_object('user', who, 'role', p_role));
end $$;

-- ============================== Privileges =============================================================
revoke all on function public.waitlist_alert() from public, anon, authenticated;
revoke all on function public.join_waitlist(text, integer) from public, anon;
revoke all on function public.leave_waitlist(text) from public, anon;
revoke all on function public.my_waitlist() from public, anon;
revoke all on function public.leave_review(uuid, integer, text) from public, anon;
revoke all on function public.reply_review(uuid, text) from public, anon;
revoke all on function public.my_reviews() from public, anon;
revoke all on function public.send_order_message(uuid, text) from public, anon;
revoke all on function public.order_chat(uuid) from public, anon;
revoke all on function public.my_organizations() from public, anon;
revoke all on function public.organizer_events(uuid) from public, anon;
revoke all on function public.organizer_update_event(uuid, numeric, boolean) from public, anon;
revoke all on function public.organizer_holders(uuid) from public, anon;
revoke all on function public.admin_disputes() from public, anon;
revoke all on function public.admin_order_chat(uuid) from public, anon;
revoke all on function public.admin_metrics() from public, anon;
revoke all on function public.admin_orders_export() from public, anon;
revoke all on function public.admin_organizers() from public, anon;
revoke all on function public.admin_set_organizer_member(uuid, text, text) from public, anon;
grant execute on function public.join_waitlist(text, integer), public.leave_waitlist(text), public.my_waitlist(),
  public.leave_review(uuid, integer, text), public.reply_review(uuid, text), public.my_reviews(),
  public.send_order_message(uuid, text), public.order_chat(uuid),
  public.my_organizations(), public.organizer_events(uuid), public.organizer_update_event(uuid, numeric, boolean), public.organizer_holders(uuid),
  public.admin_disputes(), public.admin_order_chat(uuid), public.admin_metrics(), public.admin_orders_export(), public.admin_organizers(),
  public.admin_set_organizer_member(uuid, text, text)
  to authenticated;
-- Reviews and ratings are public reading (they are shown on the seller's public page).
grant execute on function public.seller_reviews(uuid), public.seller_ratings(uuid[]) to anon, authenticated;
