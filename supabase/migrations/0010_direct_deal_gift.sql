-- 0010_direct_deal_gift.sql — the buyer confirms "I received it in Early" before paying.
-- It leaves a record of who did their part (useful if anyone reports a problem), tells the seller
-- the transfer can come, and gives the pair 24 more hours to finish once the ticket has moved.

alter table public.direct_deals add column gift_received_at timestamptz;

create or replace function public.close_direct_deal(p_deal uuid, p_action text, p_report text default null) returns public.direct_deal_status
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

  if p_action = 'recibida' then
    if me <> d.buyer_id then raise exception 'accion_invalida' using errcode = 'P0001'; end if;
    update public.direct_deals
       set gift_received_at = coalesce(gift_received_at, now()),
           expires_at = greatest(expires_at, now() + interval '24 hours'),
           updated_at = now()
     where id = d.id;
    return 'reservada';
  end if;

  if p_action = 'vendida' and me = d.seller_id then
    to_status := 'vendida';
    update public.listings set status = 'vendida' where id = d.listing_id;
    update public.tickets t set status = 'vendida' from public.listings l where l.id = d.listing_id and t.id = l.ticket_id and t.status = 'activa';
    update public.profiles set completed_sales = completed_sales + 1 where user_id = d.seller_id;
  elsif p_action = 'cancelar' then
    -- Once the ticket was gifted, cancelling would leave it with the buyer and the listing back on sale.
    if d.gift_received_at is not null then raise exception 'ya_regalada' using errcode = 'P0001'; end if;
    to_status := 'cancelada';
    update public.listings set status = 'publicada' where id = d.listing_id and status = 'reservada';
  else
    raise exception 'accion_invalida' using errcode = 'P0001';
  end if;
  update public.direct_deals set status = to_status, closed_by = me, updated_at = now() where id = d.id;
  return to_status;
end $$;

-- The feed now says whether the gift was confirmed (the return type changes, so recreate it).
drop function public.my_direct_deals();
create function public.my_direct_deals()
returns table (
  id uuid, role text, status public.direct_deal_status, price integer, expires_at timestamptz, created_at timestamptz,
  gift_received_at timestamptz,
  listing_id uuid, event_slug text, event_name text, ticket_type text, counterpart text, counterpart_phone text
)
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  perform public.expire_direct_deals();
  return query
    select d.id, case when d.buyer_id = auth.uid() then 'comprador' else 'vendedor' end, d.status, d.price, d.expires_at, d.created_at,
           d.gift_received_at,
           l.id, e.slug, e.name, t.name, p.display_name,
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
revoke all on function public.my_direct_deals() from public, anon;
grant execute on function public.my_direct_deals() to authenticated;
