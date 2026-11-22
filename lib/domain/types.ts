export type EventCategory = "festival" | "concierto" | "fiesta" | "electronica" | "comedia" | "clasica" | "deporte";

export interface Organizer {
  id: string;
  name: string;
  revenueShareOptIn: boolean;
}

export interface TicketType {
  id: string;
  eventId: string;
  name: string;
  officialPrice: number;
  nominated: boolean;
}

export interface EventItem {
  id: string;
  slug: string;
  name: string;
  /** Artist or headline act, if different from the event name. */
  headliner?: string;
  category: EventCategory;
  /** Finer label inside the category (e.g. "Fútbol", "Universitarias"). */
  sub?: string;
  /**
   * Legal regime that changes resale rules. "ley_19327": professional football —
   * resale above the organizer's price is an infraction, so the cap is the official price.
   */
  regulated?: "ley_19327";
  venue: string;
  city: string;
  /** ISO 8601 with Chile offset. */
  startsAt: string;
  organizerId: string | null;
  /** Allied events support official re-issue through the organizer/ticketing partner. */
  allied: boolean;
  resaleEnabled: boolean;
  soldOut: boolean;
  trending: boolean;
  capPct: number;
  nominationRule: "ninguna" | "nombre" | "nombre_rut";
  audienceValidation?: "credencial_universitaria";
  ticketTypes: TicketType[];
  /**
   * A real event Revent resells officially (agreement with the organizer). Everything else in the
   * catalog is demo data and is labelled "Ejemplo" wherever it appears.
   */
  real?: boolean;
  /**
   * "Trato directo" (the Gala, 12-nov-2026; Marejada since 22-nov): the ticketing company allows gifting but not resale
   * and Revent does not charge yet, so buyer and seller are put in touch on WhatsApp, the seller gifts
   * the ticket and the buyer pays them directly. No fee, no money through Revent.
   */
  directDeal?: boolean;
  /**
   * Willingness-to-pay test (Marejada, 22-nov-2026): the event shows only the secure purchase with
   * Revent's fee. Protected payments cannot be charged yet, so nothing can be bought or reserved; the
   * buy button records the intent (counted in /admin).
   */
  secureTest?: boolean;
  /** ISO 8601 with Chile offset, when known. */
  endsAt?: string;
  address?: string;
  description?: string;
  tags?: string[];
  sponsor?: string;
}

export interface Seller {
  id: string;
  displayName: string;
  completedSales: number;
  claims: number;
  identityVerified: boolean;
  memberSince: string; // ISO date
}

/** A completed sale as shown publicly: no exact date, no buyer identity. */
export interface SaleRecord {
  id: string;
  sellerId: string;
  eventName: string;
  ticketType: string;
  city: string;
  month: string; // YYYY-MM
  price: number;
  officialPrice: number;
}

/** Only buyers with a completed order can review (one per order). */
export interface Review {
  id: string;
  sellerId: string;
  saleId: string;
  buyerName: string;
  rating: 1 | 2 | 3 | 4 | 5;
  comment: string;
  eventName: string;
  month: string; // YYYY-MM
  /** The seller's public answer, if any. */
  reply?: string;
}

export interface SellerStats {
  ratingAvg: number | null;
  reviewCount: number;
  ratingCounts: Record<1 | 2 | 3 | 4 | 5, number>;
  /** Share of sales at or below the official price, 0..1. */
  fairShare: number | null;
}

export type VerificationStatus = "verificada" | "verificando" | "revision";

export interface Listing {
  id: string;
  eventId: string;
  ticketTypeId: string;
  sellerId: string;
  price: number;
  paidPrice: number;
  sectorDetail?: string;
  verification: VerificationStatus;
  publishedAt: string; // ISO
}

export interface ListingView extends Listing {
  ticketType: TicketType;
  seller: Seller;
  sellerRating: { avg: number | null; count: number };
}

export interface EventSummary extends EventItem {
  listingCount: number;
  /** Lowest asking price among active listings, if any. */
  fromPrice: number | null;
}
