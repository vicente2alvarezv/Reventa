-- 0013_button_clicks.sql — counts taps on chosen buttons (22-nov-2026: "Comprar" and "Vender" of the
-- featured event on the home page). Stores no personal data: a random id the browser makes up for
-- itself (to tell people apart from repeated taps), the button, where it was, phone or computer, time.
-- Anyone may record a tap; only admins may read the totals.

create table public.button_clicks (
  id bigint generated always as identity primary key,
  button text not null check (button ~ '^[a-z0-9-]{3,60}$'),
  place text not null default 'portada' check (place ~ '^[a-z0-9-]{2,30}$'),
  visitor uuid not null,
  device text not null check (device in ('movil', 'escritorio')),
  created_at timestamptz not null default now()
);
alter table public.button_clicks enable row level security;
create index button_clicks_button_idx on public.button_clicks (button, created_at);
create index button_clicks_visitor_idx on public.button_clicks (visitor, created_at);
-- No policies: written only by track_click(), read only by the admin functions below.

create function public.track_click(p_button text, p_place text, p_visitor uuid, p_device text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if p_button is null or p_button !~ '^[a-z0-9-]{3,60}$' or p_visitor is null or p_device not in ('movil', 'escritorio') then return false; end if;
  -- A double tap is one tap.
  if exists (select 1 from public.button_clicks where visitor = p_visitor and button = p_button and created_at > now() - interval '3 seconds') then return false; end if;
  -- Nobody inflates the numbers with a script from one browser.
  if (select count(*) from public.button_clicks where visitor = p_visitor and created_at > now() - interval '1 day') >= 200 then return false; end if;
  insert into public.button_clicks (button, place, visitor, device)
  values (p_button, coalesce(nullif(p_place, ''), 'portada'), p_visitor, p_device);
  return true;
end $$;

-- Totals per button: taps, different people, today (Chile time), phone vs computer, last tap.
create function public.admin_clicks()
returns table (button text, clicks integer, people integer, today integer, people_today integer, movil integer, escritorio integer, last_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'solo_admin' using errcode = '42501'; end if;
  return query
    select c.button, count(*)::integer, count(distinct c.visitor)::integer,
           count(*) filter (where (c.created_at at time zone 'America/Santiago')::date = (now() at time zone 'America/Santiago')::date)::integer,
           count(distinct c.visitor) filter (where (c.created_at at time zone 'America/Santiago')::date = (now() at time zone 'America/Santiago')::date)::integer,
           count(*) filter (where c.device = 'movil')::integer,
           count(*) filter (where c.device = 'escritorio')::integer,
           max(c.created_at)
      from public.button_clicks c
     group by c.button
     order by c.button;
end $$;

-- Day by day (Chile time) for the last p_days days.
create function public.admin_clicks_daily(p_days integer default 14)
returns table (day date, button text, clicks integer, people integer)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'solo_admin' using errcode = '42501'; end if;
  return query
    select (c.created_at at time zone 'America/Santiago')::date, c.button, count(*)::integer, count(distinct c.visitor)::integer
      from public.button_clicks c
     where c.created_at > now() - make_interval(days => least(greatest(coalesce(p_days, 14), 1), 90))
     group by 1, 2
     order by 1 desc, 2;
end $$;

revoke all on function public.track_click(text, text, uuid, text) from public;
grant execute on function public.track_click(text, text, uuid, text) to anon, authenticated;
revoke all on function public.admin_clicks() from public, anon;
revoke all on function public.admin_clicks_daily(integer) from public, anon;
grant execute on function public.admin_clicks(), public.admin_clicks_daily(integer) to authenticated;
