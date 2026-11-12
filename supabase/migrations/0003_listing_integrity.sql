-- 0003_listing_integrity.sql — closes three holes found in review (12-nov-2026).
--
-- 1. A listing could pair an event with a ticket type of ANOTHER event. The cap trigger reads the
--    football rule from the event and the official price from the ticket type, so mixing them
--    dodged the Ley 19.327 cap. A composite FK makes the pair consistent.
-- 2. Sellers could UPDATE any column of any own listing (price, event, a sold/reserved listing back
--    to draft) as long as the new status was borrador/retirada. Direct updates are now revoked;
--    withdrawing goes through withdraw_listing(), which only touches status and only from open states.
-- 3. The public reputation view exposed every profile. It now lists only people who have sold or
--    published something.

-- 1 ---------------------------------------------------------------------------
alter table public.ticket_types
  add constraint ticket_types_id_event_unique unique (id, event_id);

alter table public.listings
  add constraint listings_ticket_type_matches_event
  foreign key (ticket_type_id, event_id) references public.ticket_types (id, event_id);

-- 2 ---------------------------------------------------------------------------
drop policy if exists "listings: seller withdraws own" on public.listings;

create function public.withdraw_listing(listing uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.listings
     set status = 'retirada'
   where id = listing
     and seller_id = auth.uid()
     and status in ('borrador', 'verificando', 'revision_manual', 'publicada');
  if not found then
    raise exception 'listing % cannot be withdrawn', listing using errcode = 'check_violation';
  end if;
end $$;

revoke all on function public.withdraw_listing(uuid) from public;
grant execute on function public.withdraw_listing(uuid) to authenticated;

-- 3 ---------------------------------------------------------------------------
create or replace view public.seller_reputation with (security_invoker = false) as
  select p.user_id, p.display_name, p.completed_sales, p.claims, p.kyc_level >= 1 as identity_verified, p.created_at
    from public.profiles p
   where p.completed_sales > 0
      or exists (select 1 from public.listings l where l.seller_id = p.user_id and l.status = 'publicada');
