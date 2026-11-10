-- 0002_categories_regulated.sql — sports category, subcategories and Ley 19.327 rule.

alter type public.event_category add value if not exists 'deporte';

alter table public.events
  add column sub text check (sub is null or char_length(sub) <= 40),
  add column regulated text check (regulated is null or regulated in ('ley_19327'));

comment on column public.events.regulated is
  'ley_19327: professional football. Resale above the organizer price is an infraction, so listings are capped at the official price.';

-- Replace the cap trigger: regulated events are capped at the official price of the ticket type.
create or replace function public.enforce_listing_cap() returns trigger language plpgsql as $$
declare
  cap numeric;
  reg text;
  official integer;
  max_price integer;
begin
  select e.cap_pct, e.regulated into cap, reg from public.events e where e.id = new.event_id;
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

create index events_category_idx on public.events (category, starts_at);
