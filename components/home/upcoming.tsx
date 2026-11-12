import Link from "next/link";
import { EventRow } from "@/components/catalog";
import { ExampleCorner } from "@/components/example-tag";
import { eventLabel } from "@/lib/domain/categories";
import { formatCLP, priceBreakdown } from "@/lib/domain/pricing";
import type { EventSummary } from "@/lib/domain/types";
import { dayNumber, monthShort, plural } from "@/lib/format";

function Flame({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={`shrink-0 fill-current ${className}`}>
      <path d="M12 22.5a7 7 0 0 1-7-7c0-3.3 2.2-5.4 3.6-7.2.3 1.4 1 2.4 2 3 0-3.6 1.6-6.6 4.4-8.8-.4 3 .9 5 2.3 6.9A9.6 9.6 0 0 1 19 15.5a7 7 0 0 1-7 7Z" />
      <path d="M12 20.5a2.8 2.8 0 0 1-2.8-2.8c0-1.6 1.2-2.6 2.3-3.9.3 1 .9 1.6 1.7 1.9.4-.8.6-1.6.5-2.4 1 .9 1.9 2.3 1.9 4.4a2.8 2.8 0 0 1-2.8 2.8Z" fill="var(--blanco)" opacity="0.55" />
    </svg>
  );
}

/** One of the three most-demanded upcoming dates. */
function HotCard({ event, rank }: { event: EventSummary; rank: number }) {
  const from = event.fromPrice ? priceBreakdown(event.fromPrice).total : null;
  return (
    <li>
      <Link
        href={`/evento/${event.slug}`}
        className="group relative flex h-full flex-col gap-4 overflow-hidden rounded-control bg-ultramar-claro p-5 ring-1 ring-white/15 transition-[box-shadow,transform] duration-(--t-media) ease-(--ease-salida) hover:-translate-y-1 hover:ring-2 hover:ring-rosa"
      >
        {!event.real && <ExampleCorner />}
        <div className="flex items-start justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rosa py-1 pl-2 pr-3 text-xs font-bold text-ultramar">
            <Flame className="size-[1.1rem]" />
            {rank === 1 ? "Lo más pedido" : "Muy pedido"}
          </span>
          <p className="display-condensada text-right leading-[0.9]">
            <span className="block text-3xl">{dayNumber(event.startsAt)}</span>
            <span className="block text-sm text-bruma">{monthShort(event.startsAt)}</span>
          </p>
        </div>
        <div className="min-w-0">
          <p className="display text-xl leading-tight [overflow-wrap:anywhere]">{event.name}</p>
          <p className="mt-1 text-sm text-bruma">
            {eventLabel(event)} en {event.venue}, {event.city}
          </p>
        </div>
        <div className="mt-auto flex items-end justify-between gap-3 border-t border-dashed border-white/25 pt-3">
          <p className="text-sm text-bruma">{plural(event.listingCount, "entrada publicada", "entradas publicadas")}</p>
          {from ? (
            <p className="text-right text-sm">
              <span className="block text-bruma">desde</span>
              <span className="display-condensada text-2xl">{formatCLP(from)}</span>
            </p>
          ) : null}
        </div>
      </Link>
    </li>
  );
}

/**
 * Upcoming dates, trimmed: the three most-demanded first, a toggle that reveals a few more,
 * then the link to every date. Uses <details>, so it works without JavaScript.
 */
export function UpcomingDates({ events, total, hotCount = 3, moreCount = 4 }: { events: EventSummary[]; total: number; hotCount?: number; moreCount?: number }) {
  const hot = [...events]
    .filter((e) => e.listingCount > 0)
    .sort((a, b) => b.listingCount - a.listingCount)
    .slice(0, hotCount);
  const hotIds = new Set(hot.map((e) => e.id));
  const more = events.filter((e) => !hotIds.has(e.id)).slice(0, moreCount);

  return (
    <>
      <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-bruma">
        <Flame className="size-[1.1rem] text-rosa" />
        Las fechas con más entradas pedidas
      </p>
      <ul className="mt-6 grid gap-4 md:grid-cols-3">
        {hot.map((e, i) => (
          <HotCard key={e.id} event={e} rank={i + 1} />
        ))}
      </ul>

      <details className="group mt-8">
        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-full border border-white/35 px-5 text-sm font-semibold transition-colors hover:border-white [&::-webkit-details-marker]:hidden">
          <span className="group-open:hidden">Ver más fechas</span>
          <span className="hidden group-open:inline">Ver menos</span>
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none" className="transition-transform duration-(--t-media) group-open:rotate-180">
            <path d="m3 5 4 4 4-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </summary>
        <ul className="entra mt-4">
          {more.map((e) => (
            <EventRow key={e.id} event={e} />
          ))}
        </ul>
        <Link href="/buscar" className="mt-8 inline-grid h-12 place-items-center rounded-control bg-rosa px-5 font-bold text-ultramar">
          Ver las {total} fechas
        </Link>
      </details>
    </>
  );
}
