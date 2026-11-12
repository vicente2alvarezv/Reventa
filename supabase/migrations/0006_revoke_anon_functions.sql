-- 0006_revoke_anon_functions.sql — Supabase grants EXECUTE on new public functions to anon and
-- authenticated by default privileges, which REVOKE ... FROM PUBLIC does not undo. These functions
-- already refuse callers without a session, but anonymous visitors should not reach them at all.

revoke execute on function public.expire_offers() from anon, authenticated;
revoke execute on function public.make_offer(uuid, integer) from anon;
revoke execute on function public.respond_offer(uuid, text, integer) from anon;
revoke execute on function public.buyer_offer_action(uuid, text) from anon;
revoke execute on function public.my_offers() from anon;
revoke execute on function public.withdraw_listing(uuid) from anon;
