import type { Metadata } from "next";
import { MyTickets, type EventInfo } from "@/components/my-tickets";
import { getAllEvents, getRecentListings } from "@/lib/data/repo";
import type { NewPurchase } from "@/lib/domain/purchases";

export const metadata: Metadata = { title: "Mis entradas", robots: { index: false } };

export default async function MyTicketsPage() {
  const [events, recent] = await Promise.all([getAllEvents(), getRecentListings(24)]);
  const info: Record<string, EventInfo> = {};
  for (const e of events) info[e.slug] = { startsAt: e.startsAt, venue: e.venue, city: e.city };

  // Demo sample candidates, one per event; the client keeps three upcoming ones.
  const picked: NewPurchase[] = [];
  const seen = new Set<string>();
  for (const { listing, event } of recent) {
    if (seen.has(event.slug)) continue;
    seen.add(event.slug);
    picked.push({
      listingId: listing.id,
      eventSlug: event.slug,
      eventName: event.name,
      ticketType: listing.ticketType.name,
      sellerName: listing.seller.displayName,
      price: listing.price,
      holder: "",
    });
    if (picked.length === 8) break;
  }

  return <MyTickets events={info} examples={picked} />;
}
