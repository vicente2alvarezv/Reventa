import Link from "next/link";
import { eventLabel } from "@/lib/domain/categories";
import { maxOffer } from "@/lib/domain/offers";
import { priceBreakdown, formatCLP } from "@/lib/domain/pricing";
import type { EventSummary, ListingView, TicketType } from "@/lib/domain/types";
import { dayNumber, monthShort, plural, shortDate, timeOf } from "@/lib/format";
import { ExampleCorner, ExampleTag } from "@/components/example-tag";
import { OfferButton } from "@/components/offer-sheet";
import { FairTag, SellerLine, VerifiedBadge } from "@/components/trust";

/* Search ------------------------------------------------------------------- */

export function SearchForm({ defaultValue = "", size = "lg" }: { defaultValue?: string; size?: "lg" | "md" }) {
  return (
    <form action="/buscar" role="search" className="relative">
      <label htmlFor="q" className="sr-only">
        Busca por artista, evento o recinto
      </label>
      <input
        id="q"
        name="q"
        type="search"
        defaultValue={defaultValue}
        placeholder="Artista o evento"
        autoComplete="off"
        enterKeyHint="search"
        className={`w-full rounded-control border-2 border-transparent bg-blanco pr-28 text-tinta placeholder:text-tinta-suave focus:border-rosa focus:outline-none ${
          size === "lg" ? "h-14 pl-4 text-lg" : "h-12 pl-4 text-base"
        }`}
      />
      <button
        type="submit"
        className={`absolute right-1.5 top-1/2 -translate-y-1/2 rounded-[9px] bg-rosa px-4 font-bold text-ultramar hover:brightness-105 ${
          size === "lg" ? "h-11" : "h-9 max-md:h-11"
        }`}
      >
        Buscar
      </button>
    </form>
  );
}

/* Event poster (trending) --------------------------------------------------- */

export function EventPoster({ event }: { event: EventSummary }) {
  const from = event.fromPrice ? priceBreakdown(event.fromPrice).total : null;
  return (
    <Link
      href={`/evento/${event.slug}`}
      className="group relative flex min-h-[19rem] w-[17.5rem] min-w-0 shrink-0 flex-col overflow-hidden rounded-boleto border border-white/18 bg-ultramar-claro/70 p-5 transition-colors duration-(--t-rapida) hover:border-white sm:w-full"
    >
      {!event.real && <ExampleCorner side="left" />}
      <div className="flex items-start justify-between gap-3">
        <p className="display-condensada leading-[0.85]">
          <span className="block text-[3.25rem]">{dayNumber(event.startsAt)}</span>
          <span className="block text-xl text-bruma">{monthShort(event.startsAt)}</span>
        </p>
        <span className="flex flex-col items-end gap-1.5">
          {event.soldOut && <span className="rounded-full bg-rosa px-2.5 py-1 text-xs font-bold text-ultramar">Agotado en boletería</span>}
        </span>
      </div>
      <h3 className="display mt-auto pt-6 text-[1.7rem] [overflow-wrap:anywhere]">{event.name}</h3>
      <p className="mt-2 text-sm text-bruma">
        {event.venue}, {event.city}
      </p>
      <div className="mt-4 flex items-end justify-between border-t border-white/18 pt-3">
        <p className="text-sm">
          {from ? (
            <>
              Desde <span className="display-condensada text-2xl">{formatCLP(from)}</span>
            </>
          ) : (
            <span className="text-bruma">Sin entradas publicadas</span>
          )}
        </p>
        {event.listingCount > 0 && (
          <p className="text-sm text-bruma">{plural(event.listingCount, "entrada", "entradas")}</p>
        )}
      </div>
    </Link>
  );
}

/* Event row (upcoming list) ------------------------------------------------ */

export function EventRow({ event }: { event: EventSummary }) {
  const from = event.fromPrice ? priceBreakdown(event.fromPrice).total : null;
  return (
    <li>
      <Link
        href={`/evento/${event.slug}`}
        className="grid grid-cols-[3.25rem_1fr_auto] items-center gap-4 border-b border-white/15 py-4 hover:bg-white/5"
      >
        <p className="display-condensada text-center leading-[0.9]">
          <span className="block text-3xl">{dayNumber(event.startsAt)}</span>
          <span className="block text-sm text-bruma">{monthShort(event.startsAt)}</span>
        </p>
        <div className="min-w-0">
          <p className="font-bold leading-snug">
            {event.name}
            {!event.real && <ExampleTag className="ml-2 align-middle" />}
          </p>
          <p className="truncate text-sm text-bruma">
            {eventLabel(event)} en {event.venue}, {event.city}
          </p>
        </div>
        <p className="text-right text-sm">
          {from ? (
            <>
              <span className="block text-bruma">desde</span>
              <span className="display-condensada text-xl">{formatCLP(from)}</span>
            </>
          ) : (
            <span className="text-bruma">Sin entradas</span>
          )}
        </p>
      </Link>
    </li>
  );
}

/* Ticket stub (listing) ---------------------------------------------------- */

export function TicketStub({
  listing,
  eventSlug,
  eventName,
  showSeller = true,
  regulated = false,
  example = false,
  direct = false,
}: {
  listing: ListingView;
  eventSlug: string;
  eventName: string;
  showSeller?: boolean;
  /** Ley 19.327 (professional football): offers are capped at the official price. */
  regulated?: boolean;
  /** Ticket of a demo event. */
  example?: boolean;
  /** Direct deal (the Gala): paid straight to the seller, no Revent fee, reserved instead of bought. */
  direct?: boolean;
}) {
  const b = direct ? { price: listing.price, fee: 0, total: listing.price } : priceBreakdown(listing.price);
  const t: TicketType = listing.ticketType;
  return (
    <article className="boleto relative bg-blanco text-tinta" style={{ ["--pie" as string]: "80px" }} aria-label={`${t.name}, ${formatCLP(b.total)} en total`}>
      {example && <ExampleCorner side="left" size="sm" />}
      <div className="grid gap-3 p-4 pb-5 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          {/* Demo tickets: the name clears the "Ejemplo" ribbon in the corner. */}
          <div className={`min-w-0 ${example ? "pl-9" : ""}`}>
            <h3 className="display-condensada text-2xl">{t.name}</h3>
            {listing.sectorDetail && <p className="text-sm text-tinta-suave">{listing.sectorDetail}</p>}
          </div>
          <p className="text-right">
            <span className="display-condensada block text-[2rem] leading-none">{formatCLP(b.total)}</span>
            <span className="text-xs text-tinta-suave">{direct ? "directo al vendedor" : "total final"}</span>
          </p>
        </div>
        <p className="text-sm text-tinta-suave">
          {direct
            ? `Le pagas directo al vendedor cuando te regale la entrada en Early. Sin tarifa. Precio oficial ${formatCLP(t.officialPrice)}.`
            : `Entrada ${formatCLP(b.price)} más tarifa de servicio ${formatCLP(b.fee)}. Precio oficial ${formatCLP(t.officialPrice)}.`}
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <FairTag price={listing.price} official={t.officialPrice} />
          {listing.verification === "verificada" && <VerifiedBadge />}
        </div>
        {t.nominated && (
          <p className="text-sm">Entrada nominada: se emite de nuevo con tu nombre.</p>
        )}
        {showSeller && <SellerLine listing={listing} />}
      </div>
      <hr className="perforacion" />
      <div className={`grid h-[78px] items-center gap-2 px-4 sm:px-5 ${direct ? "grid-cols-1" : "grid-cols-[1fr_auto]"}`}>
        <Link
          href={`/comprar/${listing.id}`}
          className="grid h-12 place-items-center rounded-control bg-ultramar font-bold text-blanco hover:bg-ultramar-claro"
        >
          {direct ? `Reservar por ${formatCLP(b.total)}` : `Comprar por ${formatCLP(b.total)}`}
        </Link>
        {/* Direct deals are negotiated on WhatsApp: no in-app offers there. */}
        {!direct && <OfferButton
          target={{
            listingId: listing.id,
            eventSlug: eventSlug,
            eventName: eventName,
            ticketType: t.name,
            sellerName: listing.seller.displayName,
            listingPrice: listing.price,
            maxAmount: maxOffer(regulated, t.officialPrice),
          }}
        />}
      </div>
    </article>
  );
}

export function EventMeta({ event }: { event: EventSummary }) {
  return (
    <p className="text-bruma">
      <span className="inline-block first-letter:uppercase">{shortDate(event.startsAt)}</span>, {timeOf(event.startsAt)} h
      <br />
      {event.venue}, {event.city}
    </p>
  );
}
