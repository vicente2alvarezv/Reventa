import "server-only";
import { seedUuid } from "@/lib/data/ids";
import { events } from "@/lib/data/seed";
import type { Listing, Review, Seller } from "@/lib/domain/types";
import { publicClient } from "@/lib/db/server";

/**
 * Real listings published by real users (Supabase), mapped onto the code catalog's ids so the
 * pages render them exactly like the seed ones. Anonymous reads only: RLS exposes published
 * listings and the public seller view, nothing else. Without Supabase every function returns [].
 */
const eventBySeedUuid = new Map(events.map((e) => [seedUuid(e.id), e]));
const typeBySeedUuid = new Map(events.flatMap((e) => e.ticketTypes.map((t) => [seedUuid(t.id), t] as const)));

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

interface Row {
  id: string;
  event_id: string;
  ticket_type_id: string;
  seller_id: string;
  price: number;
  paid_price: number;
  sector_detail: string | null;
  published_at: string | null;
}

function toListing(r: Row): Listing | null {
  const ev = eventBySeedUuid.get(r.event_id);
  const tt = typeBySeedUuid.get(r.ticket_type_id);
  if (!ev || !tt) return null;
  return {
    id: r.id,
    eventId: ev.id,
    ticketTypeId: tt.id,
    sellerId: r.seller_id,
    price: r.price,
    paidPrice: r.paid_price,
    sectorDetail: r.sector_detail ?? undefined,
    verification: "verificada",
    publishedAt: r.published_at ?? new Date(0).toISOString(),
  };
}

const COLS = "id, event_id, ticket_type_id, seller_id, price, paid_price, sector_detail, published_at";

export async function dbListings(filter: { eventSeedId?: string; listingId?: string; sellerId?: string } = {}): Promise<Listing[]> {
  const sb = publicClient();
  if (!sb) return [];
  let q = sb.from("listings").select(COLS).eq("status", "publicada").order("published_at", { ascending: false }).limit(500);
  if (filter.eventSeedId) q = q.eq("event_id", seedUuid(filter.eventSeedId));
  if (filter.listingId) q = q.eq("id", filter.listingId);
  if (filter.sellerId) q = q.eq("seller_id", filter.sellerId);
  const { data, error } = await q;
  if (error) {
    console.error("db listings:", error.message);
    return [];
  }
  return (data as Row[]).map(toListing).filter((l): l is Listing => l !== null);
}

/** What organizers changed in their panel (cap and resale on/off), by the code catalog's event id. */
export async function dbEventSettings(): Promise<Record<string, { capPct: number; resaleEnabled: boolean }>> {
  const sb = publicClient();
  if (!sb) return {};
  const { data, error } = await sb.from("event_settings").select("event_id, cap_pct, resale_enabled").limit(1000);
  if (error) return {};
  const out: Record<string, { capPct: number; resaleEnabled: boolean }> = {};
  for (const r of data ?? []) {
    const ev = eventBySeedUuid.get(r.event_id);
    if (ev) out[ev.id] = { capPct: Number(r.cap_pct), resaleEnabled: r.resale_enabled };
  }
  return out;
}

/** Average rating and number of reviews of real sellers. */
export async function dbRatings(ids: string[]): Promise<Record<string, { avg: number; count: number }>> {
  const sb = publicClient();
  const wanted = ids.filter((id) => UUID.test(id));
  if (!sb || wanted.length === 0) return {};
  const { data, error } = await sb.rpc("seller_ratings", { p_sellers: wanted });
  if (error) return {};
  const out: Record<string, { avg: number; count: number }> = {};
  for (const r of (data as { seller_id: string; rating_avg: number; review_count: number }[] | null) ?? []) {
    out[r.seller_id] = { avg: Math.round(r.rating_avg * 10) / 10, count: r.review_count };
  }
  return out;
}

/** A real seller's public reviews (buyer's first name and initial, month, no contact data). */
export async function dbReviews(sellerId: string): Promise<Review[]> {
  const sb = publicClient();
  if (!sb || !UUID.test(sellerId)) return [];
  const { data, error } = await sb.rpc("seller_reviews", { p_seller: sellerId });
  if (error) return [];
  return ((data as { order_id: string; rating: number; comment: string; buyer_name: string; event_name: string; month: string; seller_reply: string | null }[] | null) ?? []).map((r) => ({
    id: r.order_id,
    sellerId,
    saleId: r.order_id,
    buyerName: r.buyer_name,
    rating: Math.min(5, Math.max(1, r.rating)) as Review["rating"],
    comment: r.comment,
    eventName: r.event_name,
    month: r.month,
    reply: r.seller_reply ?? undefined,
  }));
}

export async function dbSellers(ids: string[]): Promise<Seller[]> {
  const sb = publicClient();
  const wanted = ids.filter((id) => UUID.test(id));
  if (!sb || wanted.length === 0) return [];
  const { data } = await sb.from("seller_reputation").select("user_id, display_name, completed_sales, claims, identity_verified, created_at").in("user_id", wanted);
  return (data ?? []).map((s) => ({
    id: s.user_id,
    displayName: s.display_name,
    completedSales: s.completed_sales,
    claims: s.claims,
    identityVerified: s.identity_verified,
    memberSince: String(s.created_at).slice(0, 10),
  }));
}
