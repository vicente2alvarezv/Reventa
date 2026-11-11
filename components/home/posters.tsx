import Link from "next/link";
import { DragTape } from "@/components/home/drag-tape";
import { eventLabel } from "@/lib/domain/categories";
import { formatCLP, priceBreakdown } from "@/lib/domain/pricing";
import type { EventSummary, ListingView } from "@/lib/domain/types";
import { dayNumber, monthShort, shortDate } from "@/lib/format";

/** Riso inks for typographic posters; text is always ultramarine. */
const inks = ["bg-blanco", "bg-rosa", "bg-celeste-fondo"] as const;
export const inkFor = (i: number) => inks[i % inks.length];

export function Poster({ event, ink, hidden = false }: { event: EventSummary; ink: string; hidden?: boolean }) {
  const from = event.fromPrice ? priceBreakdown(event.fromPrice).total : null;
  return (
    <Link
      href={`/evento/${event.slug}`}
      tabIndex={hidden ? -1 : undefined}
      aria-hidden={hidden || undefined}
      className={`boleto ${ink} flex aspect-[3/4] w-[12.5rem] shrink-0 flex-col text-ultramar transition-transform duration-(--t-media) ease-(--ease-salida) hover:-translate-y-1.5 hover:-rotate-1 sm:w-[15rem]`}
      style={{ ["--pie" as string]: "56px" }}
    >
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <p className="display-condensada leading-[0.82]">
            <span className="block text-[2.8rem] sm:text-[3.4rem]">{dayNumber(event.startsAt)}</span>
            <span className="block text-lg">{monthShort(event.startsAt)}</span>
          </p>
          <span className="pt-1 text-right text-xs font-bold leading-tight">
            {eventLabel(event)}
            <br />
            {event.city}
          </span>
        </div>
        <p className="display mt-auto text-[1.35rem] leading-[0.95] [overflow-wrap:anywhere] sm:text-[1.6rem]">{event.name}</p>
        {event.soldOut && <p className="mt-2 text-xs font-bold">Agotado en boletería</p>}
      </div>
      <hr className="perforacion !border-ultramar/30" />
      <div className="flex h-[54px] items-center justify-between px-4 text-sm sm:px-5">
        {from ? (
          <>
            <span>Desde</span>
            <span className="display-condensada text-xl">{formatCLP(from)}</span>
          </>
        ) : (
          <span>Sin entradas aún</span>
        )}
      </div>
    </Link>
  );
}

/** Infinite, draggable poster tape. The list is rendered twice; the copy is hidden from assistive tech. */
export function PosterTape({ events }: { events: EventSummary[] }) {
  const item = (e: EventSummary, i: number, hidden: boolean) => (
    <li key={`${hidden ? "b" : "a"}-${e.id}`} className="pr-4 sm:pr-5">
      <Poster event={e} ink={inkFor(i)} hidden={hidden} />
    </li>
  );
  return (
    <DragTape label="Eventos en tendencia: desliza para ver más">
      <ul className="flex">{events.map((e, i) => item(e, i, false))}</ul>
      <ul className="flex" aria-hidden="true">{events.map((e, i) => item(e, i, true))}</ul>
    </DragTape>
  );
}

/** Pink band of freshly published tickets, moving the other way. */
export function ListingTicker({ items }: { items: { listing: ListingView; event: EventSummary }[] }) {
  const row = (hidden: boolean) =>
    items.map(({ listing, event }) => (
      <li key={`${hidden ? "b" : "a"}-${listing.id}`} className="flex items-center" aria-hidden={hidden || undefined}>
        <Link href={`/evento/${event.slug}`} tabIndex={hidden ? -1 : undefined} className="whitespace-nowrap px-5 font-semibold hover:underline">
          {listing.ticketType.name} para {event.name}
          <span className="display-condensada ml-2 text-lg">{formatCLP(priceBreakdown(listing.price).total)}</span>
        </Link>
        <svg aria-hidden="true" width="22" height="14" viewBox="0 0 22 14" className="shrink-0">
          <path d="M1 1h20v4a2 2 0 0 0 0 4v4H1V9a2 2 0 0 0 0-4z" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      </li>
    ));
  return (
    <section aria-label="Entradas recién publicadas" className="bg-rosa text-ultramar">
      <div className="cinta-marco overflow-hidden py-3">
        <ul className="cinta cinta-inversa" style={{ ["--duracion" as string]: `${items.length * 5}s` }}>
          {row(false)}
          {row(true)}
        </ul>
      </div>
    </section>
  );
}

/** Three tilted tickets for the desktop hero, filled with real listings. */
export function HeroTickets({ items }: { items: { listing: ListingView; event: EventSummary }[] }) {
  const layout = [
    { giro: "-8deg", cls: "left-0 top-4", periodo: "6.5s" },
    { giro: "7deg", cls: "left-[14.5rem] top-0", periodo: "7.2s" },
    { giro: "-2deg", cls: "left-[6.5rem] top-[12.5rem]", periodo: "5.8s" },
  ];
  return (
    <div aria-hidden="true" className="relative hidden h-[24rem] w-[30rem] lg:block">
      {items.slice(0, 3).map(({ listing, event }, i) => (
        <div
          key={listing.id}
          className={`flotar absolute w-60 ${layout[i].cls}`}
          style={{ ["--giro" as string]: layout[i].giro, ["--periodo" as string]: layout[i].periodo }}
        >
          <div className={`boleto ${inkFor(i)} p-4 text-ultramar shadow-2xl`} style={{ ["--pie" as string]: "48px" }}>
            <p className="text-xs font-bold">{shortDate(event.startsAt)}</p>
            <p className="display mt-1 text-lg leading-none">{event.name}</p>
            <p className="mt-1 text-sm">{listing.ticketType.name}</p>
            <hr className="perforacion my-3 !border-ultramar/30" />
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">Verificada</span>
              <span className="display-condensada text-2xl">{formatCLP(priceBreakdown(listing.price).total)}</span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
