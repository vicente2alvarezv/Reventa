-- 0008_service_fee.sql — the service fee decided on 12-nov-2026 (docs/tarifa.md): $2.990 or 8% of the
-- ticket price, whichever is larger, rounded up to $10. Same rule as lib/domain/pricing.ts serviceFee();
-- a unit test compares both. create_order() now uses it (0007 shipped with the old 10%).

create function public.service_fee(price integer) returns integer
language sql immutable as $$
  select greatest(2990, (ceil(price * 8 / 100.0 / 10) * 10)::integer)
$$;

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
