"use client";

import Link from "next/link";
import { useId, useRef } from "react";
import { DirectDealSteps, DirectDealWarning } from "@/components/direct-deal";
import { GuaranteeSteps } from "@/components/trust";
import { formatCLP } from "@/lib/domain/pricing";
import { longDate, timeOf } from "@/lib/format";

export interface GalaInfo {
  slug: string;
  name: string;
  organizer: string;
  venue: string;
  address: string;
  startsAt: string;
  endsAt: string | null;
  description: string;
  tags: string[];
  sponsor: string | null;
  /** Lowest official price among ticket types. */
  officialFrom: number;
  /** Real listings published for the gala and the lowest total (price + fee), if any. */
  listingCount: number;
  fromTotal: number | null;
  /** Direct deal: buyer pays the seller directly (no fee, no escrow); amounts are ticket prices. */
  direct: boolean;
  /** Cheapest listings first (a few), for the marketplace strip. */
  listings: GalaListing[];
}

export interface GalaListing {
  id: string;
  ticketType: string;
  detail: string | null;
  seller: string;
  /** What the buyer pays: ticket + service fee, or the ticket price in a direct deal. */
  total: number;
}

/** Gold spade and stars: our own ornaments, drawn in SVG. */
function Spade({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M12 2c3 4 9 7.3 9 11.6A4.6 4.6 0 0 1 13.3 17c.4 1.7 1.3 3.2 2.7 4.5v.5H8v-.5c1.4-1.3 2.3-2.8 2.7-4.5A4.6 4.6 0 0 1 3 13.6C3 9.3 9 6 12 2Z" />
    </svg>
  );
}
function Sparkle({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M12 0c.6 6.2 5.8 11.4 12 12-6.2.6-11.4 5.8-12 12-.6-6.2-5.8-11.4-12-12C6.2 11.4 11.4 6.2 12 0Z" />
    </svg>
  );
}

/** Marketplace strip: the cheapest resale tickets for the Gala, each one a tap from checkout. */
function Market({ gala }: { gala: GalaInfo }) {
  const shown = gala.listings.slice(0, 3);
  return (
    <div className="mt-8 w-full max-w-4xl text-left">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="text-lg font-extrabold text-[#fff7e6] sm:text-xl">La reventa de la Gala</h3>
          <p className="text-sm text-[#f3e3c3]/85">{gala.direct ? "Entradas de otros asistentes, revisadas una por una. Reservas, te conectamos por WhatsApp con quien vende y le pagas directo cuando te la regala en Early. Sin tarifa." : "Entradas de otros asistentes, revisadas una por una. Tu pago queda retenido hasta después del evento."}</p>
        </div>
        {gala.listingCount > shown.length && (
          <Link href={`/evento/${gala.slug}#disponibles`} className="inline-flex min-h-11 items-center text-sm font-semibold text-[#f5dc9a] underline underline-offset-4">
            Ver las {gala.listingCount} entradas
          </Link>
        )}
      </div>
      {shown.length === 0 ? (
        <div className="mt-4 rounded-[18px] border-2 border-dashed border-[#e9c77a]/45 p-5 text-center">
          <p className="font-bold text-[#fff7e6]">Todavía no hay entradas a la venta</p>
          <p className="mt-1 text-sm text-[#f3e3c3]/85">¿Tienes una que no vas a usar? Publícala en 2 minutos y cobra cuando el comprador entre.</p>
          <Link href={`/vender?evento=${gala.slug}`} className="mt-4 inline-grid h-12 place-items-center rounded-full border-2 border-[#e9c77a]/80 px-6 font-bold text-[#fff3cf] hover:bg-white/5">
            Ser el primero en vender
          </Link>
        </div>
      ) : (
        <ul className="mt-4 grid gap-3 sm:grid-cols-3">
          {shown.map((l) => (
            <li key={l.id}>
              <article className="flex h-full flex-col rounded-[18px] bg-[#fff7e6] p-4 text-[#2a0610]" aria-label={`${l.ticketType}, ${formatCLP(l.total)} en total`}>
                <p className="text-sm font-bold uppercase tracking-[0.08em] text-[#8a1530]">{l.ticketType}</p>
                {l.detail && <p className="text-sm text-[#5a2a33]">{l.detail}</p>}
                <p className="mt-2 text-3xl font-extrabold tracking-[-0.02em]">{formatCLP(l.total)}</p>
                <p className="text-xs text-[#5a2a33]">{gala.direct ? "directo al vendedor" : "total final"} · vende {l.seller}</p>
                <Link href={`/comprar/${l.id}`} className="mt-3 grid h-11 place-items-center rounded-full bg-[#2a0610] font-bold text-[#fff3cf]">
                  {gala.direct ? "Reservar" : "Comprar"}
                </Link>
              </article>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * The real event, right under the hero video and the same height: our own gold-on-wine art,
 * "Reventa oficial", the key facts and one tap to open everything in a large sheet.
 */
export function GalaFeature({ gala }: { gala: GalaInfo }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const day = longDate(gala.startsAt);
  const hours = `${timeOf(gala.startsAt)} a ${gala.endsAt ? timeOf(gala.endsAt) : "tarde"}`;
  const open = () => dialog.current?.showModal();
  const close = () => dialog.current?.close();

  return (
    <section
      aria-labelledby={`${titleId}-titulo`}
      className="gala-fondo grid min-h-[calc(100svh-6.5rem-var(--barra-movil)-var(--cabecera-extra))] place-items-center px-4 py-10 text-center sm:min-h-[calc(100svh-7rem-var(--barra-movil)-var(--cabecera-extra))]"
    >
      <div className="flex w-full max-w-3xl flex-col items-center">
        <p className="inline-flex items-center gap-2 rounded-full border border-[#e9c77a]/60 px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.18em] text-[#f5dc9a] sm:text-sm">
          <Sparkle className="size-3" /> Reventa oficial · {gala.organizer}
        </p>

        <div className="mt-6 flex w-full items-center gap-3 sm:gap-5" aria-hidden="true">
          <span className="oro-linea h-px flex-1" />
          <Sparkle className="size-4 text-[#f5dc9a]" />
          <span className="oro-linea h-px flex-1" />
        </div>

        <h2 id={`${titleId}-titulo`} className="mt-2">
          <span className="oro block text-[clamp(5rem,24vw,13rem)] font-extrabold leading-[0.9] tracking-[-0.04em]">GALA</span>
          <span className="mt-3 block text-sm font-semibold uppercase tracking-[0.32em] text-[#f5dc9a] sm:text-base">La última y nos vamos</span>
        </h2>

        <div className="mt-5 flex w-full items-center gap-3" aria-hidden="true">
          <span className="oro-linea h-px flex-1" />
          <Spade className="size-5 text-[#e9c77a]" />
          <span className="oro-linea h-px flex-1" />
        </div>

        <p className="mt-5 text-lg font-bold first-letter:uppercase sm:text-2xl">{day}</p>
        <p className="mt-1 text-[#f3e3c3]/90 sm:text-lg">
          {gala.venue}, {hours}
        </p>

        <div className="mt-7 grid w-full max-w-md gap-3 sm:mt-8 sm:max-w-xl sm:grid-cols-2">
          <Link href={`/evento/${gala.slug}#disponibles`} className="boton-oro grid h-14 place-items-center whitespace-nowrap rounded-full px-5 text-lg font-extrabold">
            {gala.fromTotal !== null ? `Comprar desde ${formatCLP(gala.fromTotal)}` : "Comprar entrada"}
          </Link>
          <Link href={`/vender?evento=${gala.slug}`} className="grid h-14 place-items-center rounded-full border-2 border-[#e9c77a]/80 px-6 text-lg font-bold text-[#fff3cf] hover:bg-white/5">
            Vender mi entrada
          </Link>
        </div>
        <button type="button" onClick={open} aria-haspopup="dialog" className="mt-3 inline-flex min-h-11 items-center gap-2 font-semibold text-[#f5dc9a] underline underline-offset-4">
          Ver toda la información de la Gala
        </button>

        <Market gala={gala} />

        {gala.sponsor && <p className="mt-6 text-xs uppercase tracking-[0.2em] text-[#f3e3c3]/60">Auspicia {gala.sponsor}</p>}
      </div>

      <dialog
        ref={dialog}
        aria-labelledby={`${titleId}-dialogo`}
        className="m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-[26px] bg-transparent p-0 text-left backdrop:bg-black/70 backdrop:backdrop-blur-sm sm:m-auto sm:max-h-[88dvh] sm:max-w-3xl sm:rounded-[26px]"
        onClick={(e) => e.target === dialog.current && close()}
      >
        <div className="gala-fondo px-5 pb-6 pt-5 sm:px-8 sm:pt-7">
          <div className="flex items-start justify-between gap-4">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#f5dc9a]">Reventa oficial · {gala.organizer}</p>
            <button type="button" onClick={close} aria-label="Cerrar" className="grid size-11 shrink-0 place-items-center rounded-full border border-white/30 text-white hover:bg-white/10">
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
                <path d="m3 3 10 10M13 3 3 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          <h2 id={`${titleId}-dialogo`} className="mt-3">
            <span className="oro block text-6xl font-extrabold leading-[0.9] tracking-[-0.04em] sm:text-8xl">GALA</span>
            <span className="mt-2 block text-lg font-bold text-[#fff7e6] sm:text-2xl">{gala.name}</span>
          </h2>
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="Tipo de evento">
            {gala.tags.map((t) => (
              <li key={t} className="rounded-full border border-[#e9c77a]/50 px-3 py-1 text-xs font-bold uppercase tracking-[0.12em] text-[#f5dc9a]">
                {t}
              </li>
            ))}
          </ul>
        </div>

        <div className="calma grid gap-6 px-5 py-6 sm:grid-cols-2 sm:px-8">
          <dl className="grid content-start gap-4">
            <div>
              <dt className="text-sm text-tinta-suave">Cuándo</dt>
              <dd className="font-bold first-letter:uppercase">{day}</dd>
              <dd>
                Abre {timeOf(gala.startsAt)}
                {gala.endsAt ? `, termina ${timeOf(gala.endsAt)}` : ""}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-tinta-suave">Dónde</dt>
              <dd className="font-bold">{gala.venue}</dd>
              <dd>{gala.address}</dd>
              <dd>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${gala.venue}, ${gala.address}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 items-center font-semibold text-ultramar underline underline-offset-4"
                >
                  Cómo llegar
                </a>
              </dd>
            </div>
            <div>
              <dt className="text-sm text-tinta-suave">Precio oficial</dt>
              <dd className="font-bold">Desde {formatCLP(gala.officialFrom)}</dd>
            </div>
            <div>
              <dt className="text-sm text-tinta-suave">Organiza</dt>
              <dd className="font-bold">{gala.organizer}</dd>
              {gala.sponsor && <dd>Auspicia {gala.sponsor}</dd>}
            </div>
          </dl>
          <div>
            <p>{gala.description}</p>
            <div className="mt-5 rounded-control bg-blanco p-4">
              <p className="font-bold">
                {gala.listingCount > 0 && gala.fromTotal !== null
                  ? `${gala.listingCount} ${gala.listingCount === 1 ? "entrada a la venta" : "entradas a la venta"}, desde ${formatCLP(gala.fromTotal)}${gala.direct ? "" : " en total"}`
                  : "Todavía no hay entradas publicadas"}
              </p>
              <p className="mt-1 text-sm text-tinta-suave">{gala.direct ? "Cada entrada se revisa antes de publicarse. Reservas, coordinas por WhatsApp y pagas directo al vendedor, sin tarifa." : "Cada entrada se revisa antes de publicarse y tu pago queda retenido hasta después del evento."}</p>
              <div className="mt-4 grid gap-2">
                <Link href={`/evento/${gala.slug}#disponibles`} className="grid h-12 place-items-center rounded-control bg-ultramar font-bold text-blanco">
                  Comprar entrada
                </Link>
                <Link href={`/vender?evento=${gala.slug}`} className="grid h-12 place-items-center rounded-control border-2 border-ultramar font-bold text-ultramar">
                  Vender mi entrada
                </Link>
              </div>
            </div>
          </div>
          <div className="sm:col-span-2">
            <h3 className="font-bold">{gala.direct ? "Cómo se compra en la Gala" : "Cómo te protegemos"}</h3>
            <div className="mt-3">{gala.direct ? <DirectDealSteps /> : <GuaranteeSteps allied={false} compact />}</div>
            {gala.direct && (
              <div className="mt-3">
                <DirectDealWarning />
              </div>
            )}
          </div>
        </div>
      </dialog>
    </section>
  );
}
