-- 0001_catalog.sql — catalog tables for M1 (events, ticket types, public listings).
-- RLS is enabled on every table in the same migration that creates it.


-- Profiles -------------------------------------------------------------------
create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 40),
  email_verified boolean not null default false,
  phone_verified boolean not null default false,
  kyc_level smallint not null default 0 check (kyc_level between 0 and 3),
  completed_sales integer not null default 0,
  claims integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

-- Public reputation view: only non-sensitive fields are exposed to buyers.
create view public.seller_reputation with (security_invoker = false) as
  select user_id, display_name, completed_sales, claims, kyc_level >= 1 as identity_verified, created_at
  from public.profiles;

create policy "profiles: owner reads" on public.profiles
  for select using (auth.uid() = user_id);
create policy "profiles: owner updates" on public.profiles
  for update using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Organizers -----------------------------------------------------------------
create table public.organizers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  revenue_share_opt_in boolean not null default false,
  revenue_share_pct numeric(5,2) check (revenue_share_pct is null or revenue_share_pct between 0 and 50),
  created_at timestamptz not null default now()
);
alter table public.organizers enable row level security;

create type public.organizer_role as enum ('owner', 'ops', 'puerta');

create table public.organizer_members (
  organizer_id uuid not null references public.organizers (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.organizer_role not null,
  primary key (organizer_id, user_id)
);
alter table public.organizer_members enable row level security;

create function public.is_organizer_member(org uuid, roles public.organizer_role[] default null)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.organizer_members m
    where m.organizer_id = org and m.user_id = auth.uid()
      and (roles is null or m.role = any (roles))
  );
$$;

create policy "organizers: public read" on public.organizers for select using (true);
create policy "organizers: owners update" on public.organizers
  for update using (public.is_organizer_member(id, array['owner']::public.organizer_role[]));
create policy "organizer_members: members read" on public.organizer_members
  for select using (public.is_organizer_member(organizer_id));

-- Events ---------------------------------------------------------------------
create type public.event_category as enum ('festival', 'concierto', 'fiesta', 'electronica', 'comedia', 'clasica');
create type public.nomination_rule as enum ('ninguna', 'nombre', 'nombre_rut');

create table public.events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  headliner text,
  category public.event_category not null,
  venue text not null,
  city text not null,
  starts_at timestamptz not null,
  organizer_id uuid references public.organizers (id) on delete set null,
  allied boolean not null default false,
  resale_enabled boolean not null default true,
  sold_out boolean not null default false,
  trending boolean not null default false,
  cap_pct numeric(5,2) not null default 10 check (cap_pct between 0 and 100),
  nomination_rule public.nomination_rule not null default 'ninguna',
  audience_validation text check (audience_validation in ('credencial_universitaria')),
  created_at timestamptz not null default now()
);
alter table public.events enable row level security;
create index events_starts_at_idx on public.events (starts_at);

create policy "events: public read" on public.events for select using (true);
create policy "events: organizer updates own" on public.events
  for update using (organizer_id is not null and public.is_organizer_member(organizer_id, array['owner','ops']::public.organizer_role[]));

create table public.ticket_types (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null,
  official_price integer not null check (official_price > 0),
  nominated boolean not null default false
);
alter table public.ticket_types enable row level security;
create policy "ticket_types: public read" on public.ticket_types for select using (true);

-- Listings -------------------------------------------------------------------
create type public.listing_status as enum (
  'borrador', 'verificando', 'revision_manual', 'rechazada', 'publicada',
  'reservada', 'vendida', 'reemitida', 'pagada', 'retirada'
);

create table public.listings (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  ticket_type_id uuid not null references public.ticket_types (id),
  seller_id uuid not null references auth.users (id),
  price integer not null check (price > 0),
  paid_price integer not null check (paid_price > 0),
  sector_detail text,
  status public.listing_status not null default 'borrador',
  published_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.listings enable row level security;
create index listings_event_status_idx on public.listings (event_id, status);

-- The cap is enforced in the database too, not only in the UI.
create function public.enforce_listing_cap() returns trigger language plpgsql as $$
declare cap numeric;
begin
  select cap_pct into cap from public.events where id = new.event_id;
  if new.price > floor(round(new.paid_price * (1 + cap / 100)) / 10) * 10 then
    raise exception 'listing price % exceeds cap for event %', new.price, new.event_id
      using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger listings_cap before insert or update of price, paid_price on public.listings
  for each row execute function public.enforce_listing_cap();

create policy "listings: public reads published" on public.listings
  for select using (status = 'publicada' or seller_id = auth.uid());
create policy "listings: seller inserts own drafts" on public.listings
  for insert with check (seller_id = auth.uid() and status = 'borrador');
create policy "listings: seller withdraws own" on public.listings
  for update using (seller_id = auth.uid())
  with check (seller_id = auth.uid() and status in ('borrador', 'retirada'));
-- Status transitions beyond withdraw are done by server code with the service role.
