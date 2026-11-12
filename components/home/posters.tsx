import Link from "next/link";
import { ExampleTag } from "@/components/example-tag";
import { DragTape } from "@/components/home/drag-tape";
import { eventLabel } from "@/lib/domain/categories";
import { formatCLP, priceBreakdown } from "@/lib/domain/pricing";
import type { EventSummary, ListingView } from "@/lib/domain/types";
import { dayNumber, monthShort } from "@/lib/format";
import { TICKET_H, TICKET_W, framePath, tearLines, ticketMask } from "@/components/home/ticket-shape";

/** Riso inks for typographic posters; text is always ultramarine. */
const inks = ["bg-blanco", "bg-rosa", "bg-celeste-fondo"] as const;
export const inkFor = (i: number) => inks[i % inks.length];

function Star({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={`shrink-0 fill-current ${className}`}>
      <path d="m12 2.5 2.8 6.1 6.7.7-5 4.5 1.4 6.6L12 17l-5.9 3.4 1.4-6.6-5-4.5 6.7-.7z" />
    </svg>
  );
}

/** Rule with three stars, like the bands on a classic admission ticket. */
function StarRule() {
  return (
    <div aria-hidden="true" className="flex items-center gap-1.5 opacity-80">
      <span className="h-px flex-1 bg-current opacity-50" />
      <Star className="size-2.5" />
      <Star className="size-3.5" />
      <Star className="size-2.5" />
      <span className="h-px flex-1 bg-current opacity-50" />
    </div>
  );
}

/**
 * Vertical admission ticket: concave corners, framed body, perforated stubs top and bottom.
 * With `listing`, it shows that ticket (type and total price) instead of the event's lowest price.
 */
export function Poster({
  event,
  ink,
  hidden = false,
  size = "md",
  listing,
}: {
  event: EventSummary;
  ink: string;
  hidden?: boolean;
  size?: "sm" | "md";
  listing?: ListingView;
}) {
  const from = event.fromPrice ? priceBreakdown(event.fromPrice).total : null;
  const total = listing ? priceBreakdown(listing.price).total : null;
  const sm = size === "sm";
  return (
    <div className={`group relative shrink-0 ${sm ? "w-[11.5rem]" : "w-[12.5rem] sm:w-[15rem]"}`}>
      {/* Soft floor shadow, outside the mask */}
      <div
        aria-hidden="true"
        className="absolute inset-x-5 -bottom-3 h-6 rounded-[50%] bg-[radial-gradient(closest-side,rgb(5_8_40/0.55),transparent)] transition-transform duration-(--t-media) ease-(--ease-salida) group-hover:scale-x-90"
      />
      <Link
        href={`/evento/${event.slug}`}
        tabIndex={hidden ? -1 : undefined}
        aria-hidden={hidden || undefined}
        className={`${ink} relative grid aspect-[2/3] grid-rows-[1fr_4fr_1fr] text-ultramar transition-transform duration-(--t-media) ease-(--ease-salida) group-hover:-translate-y-1.5 group-hover:-rotate-1`}
        style={{ maskImage: ticketMask, WebkitMaskImage: ticketMask, maskSize: "100% 100%", WebkitMaskSize: "100% 100%" }}
      >
        <svg aria-hidden="true" viewBox={`0 0 ${TICKET_W} ${TICKET_H}`} preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full">
          <path d={framePath} fill="none" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
          <path d={tearLines} fill="none" stroke="currentColor" strokeOpacity="0.55" strokeWidth="2.4" strokeLinecap="round" strokeDasharray="0 6" vectorEffect="non-scaling-stroke" />
        </svg>

        <div className="flex items-center justify-center gap-2 px-6">
          <Star className="size-2.5 opacity-70" />
          <span className="display-condensada text-lg uppercase tracking-[0.08em] sm:text-xl">
            {dayNumber(event.startsAt)} {monthShort(event.startsAt)}
          </span>
          <Star className="size-2.5 opacity-70" />
        </div>

        <div className="flex min-h-0 flex-col justify-center gap-2.5 px-5 text-center sm:px-6">
          <StarRule />
          <p className="text-[0.7rem] font-bold uppercase tracking-[0.16em]">{event.real ? "Reventa oficial" : eventLabel(event)}</p>
          {!event.real && <ExampleTag tone="current" className="mx-auto" />}
          <p className={`display line-clamp-4 leading-[0.98] [overflow-wrap:anywhere] ${sm ? "text-[1.1rem]" : "text-[1.15rem] sm:text-[1.4rem]"}`}>{event.name}</p>
          <p className="text-xs font-semibold opacity-80">
            {listing ? listing.ticketType.name : event.city}
            {listing ? (
              <span className="mt-0.5 block text-[0.7rem] uppercase tracking-[0.12em]">Entrada verificada</span>
            ) : (
              event.soldOut && <span className="mt-0.5 block text-[0.7rem] uppercase tracking-[0.12em]">Agotado en boletería</span>
            )}
          </p>
          <StarRule />
        </div>

        <div className="flex items-center justify-center gap-2 px-6 text-sm">
          {total ? (
            <>
              <span>Total</span>
              <span className="display-condensada text-xl">{formatCLP(total)}</span>
            </>
          ) : from ? (
            <>
              <span>Desde</span>
              <span className="display-condensada text-xl sm:text-2xl">{formatCLP(from)}</span>
            </>
          ) : (
            <span className="font-semibold">Sin entradas aún</span>
          )}
        </div>
      </Link>
    </div>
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
        <Link href={`/evento/${event.slug}`} tabIndex={hidden ? -1 : undefined} className="whitespace-nowrap px-5 font-semibold hover:underline max-md:inline-block max-md:py-3">
          {listing.ticketType.name} para {event.name}
          {!event.real && <span className="ml-1.5 text-xs font-bold uppercase tracking-[0.08em] opacity-70">(ejemplo)</span>}
          <span className="display-condensada ml-2 text-lg">{formatCLP(priceBreakdown(listing.price).total)}</span>
        </Link>
        <svg aria-hidden="true" width="22" height="14" viewBox="0 0 22 14" className="shrink-0">
          <path d="M1 1h20v4a2 2 0 0 0 0 4v4H1V9a2 2 0 0 0 0-4z" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      </li>
    ));
  return (
    <section aria-label="Entradas recién publicadas" className="bg-rosa text-ultramar">
      <div className="cinta-marco overflow-hidden py-3 max-md:py-0">
        <ul className="cinta cinta-inversa" style={{ ["--duracion" as string]: `${items.length * 5}s` }}>
          {row(false)}
          {row(true)}
        </ul>
      </div>
    </section>
  );
}

/** Three tilted admission tickets (same model as the trending tape) for the desktop hero, filled with real listings. */
export function HeroTickets({ items }: { items: { listing: ListingView; event: EventSummary }[] }) {
  const layout = [
    { giro: "-9deg", cls: "left-0 top-12", periodo: "6.5s" },
    { giro: "2deg", cls: "left-[9.75rem] top-0 z-10", periodo: "7.2s" },
    { giro: "9deg", cls: "left-[19.5rem] top-14", periodo: "5.8s" },
  ];
  return (
    <div aria-hidden="true" className="relative hidden h-[22rem] w-[31rem] lg:block">
      {items.slice(0, 3).map(({ listing, event }, i) => (
        <div
          key={listing.id}
          className={`flotar absolute ${layout[i].cls}`}
          style={{ ["--giro" as string]: layout[i].giro, ["--periodo" as string]: layout[i].periodo }}
        >
          <Poster event={event} listing={listing} ink={inkFor(i)} size="sm" hidden />
        </div>
      ))}
    </div>
  );
}
