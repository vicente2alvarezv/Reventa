import "server-only";
import { seedUuid } from "@/lib/data/ids";
import { events } from "@/lib/data/seed";
import type { Listing, Seller } from "@/lib/domain/types";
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
