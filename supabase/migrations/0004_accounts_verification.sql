-- 0004_accounts_verification.sql — M2: real accounts, consent, tickets, verification and the review queue.
-- RLS on every new table in this same migration. Writes that decide a verification are done by the
-- server with the service role after it has authorized the user; users can only read their own rows.

-- Helpers ---------------------------------------------------------------------
create function public.is_admin() returns boolean
language sql stable as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false);
$$;

-- Profiles: contact data and verification flags --------------------------------
alter table public.profiles
  add column email text,
  add column phone text check (phone is null or phone ~ '^\+569[0-9]{8}$'),
  add column updated_at timestamptz not null default now();

-- Users may change only their name and phone. Flags, counters and KYC are server-owned.
drop policy if exists "profiles: owner updates" on public.profiles;
create policy "profiles: owner updates" on public.profiles
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke update on public.profiles from authenticated, anon;
grant update (display_name, phone) on public.profiles to authenticated;

create policy "profiles: admins read" on public.profiles for select using (public.is_admin());

-- A phone typed by the user is unverified until Supabase Auth confirms it with an SMS code.
create function public.profiles_guard() returns trigger language plpgsql as $$
begin
  if new.phone is distinct from old.phone and new.phone_verified = old.phone_verified then
    new.phone_verified := false;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.profiles_guard();

-- Profile row for every new auth user, and keep email/phone in sync with Auth.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  name text := coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), nullif(trim(new.raw_user_meta_data ->> 'name'), ''), split_part(coalesce(new.email, ''), '@', 1));
begin
  if name is null or char_length(name) < 2 then name := 'Nueva cuenta'; end if;
  insert into public.profiles (user_id, display_name, email, email_verified, phone, phone_verified)
  values (
    new.id,
    left(name, 40),
    new.email,
    new.email_confirmed_at is not null,
    case when new.phone_confirmed_at is not null and new.phone is not null then '+' || ltrim(new.phone, '+') end,
    new.phone_confirmed_at is not null
  )
  on conflict (user_id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.sync_profile_from_auth() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles p
     set email = new.email,
         email_verified = new.email_confirmed_at is not null,
         phone = case when new.phone_confirmed_at is not null and new.phone is not null then '+' || ltrim(new.phone, '+') else p.phone end,
         phone_verified = case when new.phone_confirmed_at is not null and new.phone is not null then true else p.phone_verified end
   where p.user_id = new.id;
  return new;
end $$;
create trigger on_auth_user_updated after update of email, email_confirmed_at, phone, phone_confirmed_at on auth.users
  for each row execute function public.sync_profile_from_auth();

-- Consent (Ley 21.719: explicit, versioned, provable) ---------------------------
create table public.consents (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('terminos', 'privacidad', 'marketing')),
  version text not null check (char_length(version) between 1 and 40),
  granted boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.consents enable row level security;
create index consents_user_idx on public.consents (user_id, kind, created_at desc);
create policy "consents: owner reads" on public.consents for select using (user_id = auth.uid());
create policy "consents: owner records" on public.consents for insert with check (user_id = auth.uid());
-- Append-only: no update or delete policy.

-- Tickets: the uploaded file and its fingerprints --------------------------------
create type public.ticket_status as enum ('activa', 'retirada', 'vendida', 'anulada', 'rechazada');

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id),
  event_id uuid not null references public.events (id),
  ticket_type_id uuid not null,
  file_path text not null check (file_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|png|jpg|webp)$'),
  file_mime text not null check (file_mime in ('application/pdf', 'image/png', 'image/jpeg', 'image/webp')),
  image_path text check (image_path is null or image_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$'),
  code_fingerprint text check (code_fingerprint is null or code_fingerprint ~ '^[0-9a-f]{64}$'),
  phash text not null check (phash ~ '^[0-9a-f]{16}$'),
  status public.ticket_status not null default 'activa',
  created_at timestamptz not null default now(),
  foreign key (ticket_type_id, event_id) references public.ticket_types (id, event_id)
);
alter table public.tickets enable row level security;
-- One active ticket per code across the whole platform: the duplicate block has a database backstop.
create unique index tickets_active_code_unique on public.tickets (code_fingerprint)
  where status = 'activa' and code_fingerprint is not null;
create index tickets_event_active_idx on public.tickets (event_id) where status = 'activa';
create index tickets_owner_idx on public.tickets (owner_id, created_at desc);

create policy "tickets: owner reads" on public.tickets for select using (owner_id = auth.uid());
create policy "tickets: admins read" on public.tickets for select using (public.is_admin());

alter table public.listings add column ticket_id uuid references public.tickets (id);
-- Listings are now created only by the server, right after verification, so a listing can never
-- point at a ticket that was not verified or that belongs to someone else.
drop policy if exists "listings: seller inserts own drafts" on public.listings;
create unique index listings_ticket_open_unique on public.listings (ticket_id)
  where ticket_id is not null and status in ('verificando', 'revision_manual', 'publicada', 'reservada');

create policy "listings: admins read" on public.listings for select using (public.is_admin());

-- Withdrawing a listing also frees its ticket, so the seller can list the same code again later.
create or replace function public.withdraw_listing(listing uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  update public.listings
     set status = 'retirada'
   where id = listing
     and seller_id = auth.uid()
     and status in ('borrador', 'verificando', 'revision_manual', 'publicada')
  returning ticket_id into t;
  if not found then
    raise exception 'listing % cannot be withdrawn', listing using errcode = 'check_violation';
  end if;
  if t is not null then
    update public.tickets set status = 'retirada' where id = t and status = 'activa';
  end if;
end $$;

-- Verifications: what the pipeline saw and decided (H4 metrics) ------------------
create type public.verification_decision as enum ('aprobada', 'revision', 'rechazada');

create table public.verifications (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets (id) on delete cascade,
  listing_id uuid references public.listings (id) on delete set null,
  decision public.verification_decision not null,
  risk_score smallint not null check (risk_score between 0 and 100),
  reasons jsonb not null default '[]'::jsonb,
  steps jsonb not null default '[]'::jsonb,
  reading jsonb,
  ai_mode text not null check (ai_mode in ('mock', 'claude')),
  duration_ms integer not null check (duration_ms >= 0),
  reviewer_id uuid references auth.users (id),
  review_decision public.verification_decision check (review_decision is null or review_decision <> 'revision'),
  review_note text check (review_note is null or char_length(review_note) <= 500),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.verifications enable row level security;
create index verifications_queue_idx on public.verifications (created_at) where decision = 'revision' and review_decision is null;

create policy "verifications: owner reads" on public.verifications for select
  using (exists (select 1 from public.tickets t where t.id = ticket_id and t.owner_id = auth.uid()));
create policy "verifications: admins read" on public.verifications for select using (public.is_admin());

-- Private storage for ticket files ---------------------------------------------
-- Files live under <owner uuid>/<ticket uuid>.<ext>. Owners can read their own; uploads and
-- reviewer access go through the server (service role, short-lived signed URLs).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('entradas', 'entradas', false, 5242880, array['application/pdf', 'image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "entradas: owner reads own files" on storage.objects for select
  using (bucket_id = 'entradas' and (storage.foldername(name))[1] = auth.uid()::text);
