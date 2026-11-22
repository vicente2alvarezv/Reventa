"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { DirectDealSteps, DirectDealWarning } from "@/components/direct-deal";
import { GuaranteeSteps } from "@/components/trust";
import { formatCLP } from "@/lib/domain/pricing";
import { longDate, timeOf } from "@/lib/format";
import { trackClick } from "@/lib/track";

export interface FeaturedEventInfo {
  slug: string;
  /** Short id for the tap counters: "<key>-comprar" and "<key>-vender". */
  key: string;
  /** Big word on the poster ("MAREJADA") and the line under it. */
  title: string;
  subtitle: string;
  name: string;
  organizer: string;
  venue: string;
  address: string;
  startsAt: string;
  endsAt: string | null;
  description: string;
  tags: string[];
  /** Lowest official price among ticket types. */
  officialFrom: number;
  listingCount: number;
  /** Lowest amount a buyer pays (ticket price in a direct deal, total with fee otherwise). */
  fromTotal: number | null;
  /** Direct deal: buyer pays the seller directly (no fee, no escrow). */
  direct: boolean;
  listings: { id: string; ticketType: string; detail: string | null; seller: string; total: number }[];
  /** Protected purchase at the official price: ticket, Revent's service fee and what the buyer pays. */
  secure: { price: number; fee: number; total: number };
}

function Wave({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 12" className={className} fill="none">
      <path d="M0 6c4 0 4-4 8-4s4 4 8 4 4-4 8-4 4 4 8 4 4-4 8-4 4 4 8 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function Check() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" className="mt-0.5 shrink-0">
      <circle cx="8" cy="8" r="8" fill="#2de2d0" />
      <path d="m4.6 8.2 2.3 2.2 4.5-4.6" fill="none" stroke="#03192a" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Two ways to buy, side by side, both counted: the protected purchase with Revent's fee and the
 * direct deal without it. The point of this event is to learn whether people choose to pay the fee
 * for the guarantee. Protected payments cannot be charged yet (PLAN R1), so that button says so
 * honestly and records the intent ("I would buy it like this").
 */
function BuyOptions({ ev }: { ev: FeaturedEventInfo }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [wants, setWants] = useState(false);
  const s = ev.secure;
  const openSecure = () => {
    trackClick(`${ev.key}-compra-segura`, "portada");
    setWants(false);
    dialog.current?.showModal();
  };
  const close = () => dialog.current?.close();

  return (
    <>
      <div className="mt-7 grid w-full max-w-md gap-3 text-left sm:mt-8 sm:max-w-2xl sm:grid-cols-[1.15fr_1fr]">
        <article aria-labelledby={`${id}-segura`} className="relative flex flex-col rounded-[22px] border-2 border-[#7ff5ea] bg-[#e8fffb] p-5 text-[#03192a] shadow-[0_0_40px_rgb(45_226_208/0.35)]">
          <p className="absolute -top-3 left-5 rounded-full bg-[#2de2d0] px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#03192a]">Evento oficial · Recomendada</p>
          <h3 id={`${id}-segura`} className="mt-1 text-lg font-extrabold">Compra segura</h3>
          <p className="mt-1 text-[2.4rem] font-extrabold leading-none tracking-[-0.03em]">{formatCLP(s.total)}</p>
          <p className="mt-1.5 text-sm text-[#2a4a5a]">
            Entrada {formatCLP(s.price)} + comisión {formatCLP(s.fee)}
          </p>
          <ul className="mt-3 grid gap-1.5 text-sm font-semibold">
            <li className="flex gap-2">
              <Check /> Tu plata queda retenida hasta que entras
            </li>
            <li className="flex gap-2">
              <Check /> Si la entrada no funciona, te devolvemos el 100%
            </li>
            <li className="flex gap-2">
              <Check /> Entrada revisada antes de publicarse
            </li>
          </ul>
          <button type="button" onClick={openSecure} aria-haspopup="dialog" className="mt-4 h-13 min-h-12 rounded-full bg-[#03192a] px-5 text-lg font-extrabold text-[#e8fffb]">
            Comprar seguro {formatCLP(s.total)}
          </button>
        </article>

        <article aria-labelledby={`${id}-directo`} className="flex flex-col rounded-[22px] border border-[#7ff5ea]/45 bg-[#03192a]/55 p-5 text-[#e8fffb]">
          <h3 id={`${id}-directo`} className="mt-1 text-lg font-extrabold">Trato directo</h3>
          <p className="mt-1 text-[2.4rem] font-extrabold leading-none tracking-[-0.03em]">{formatCLP(ev.direct && ev.fromTotal !== null ? ev.fromTotal : s.price)}</p>
          <p className="mt-1.5 text-sm text-[#bdeee8]">Sin comisión</p>
          <p className="mt-3 text-sm text-[#bdeee8]">Reservas, te conectamos por WhatsApp con quien vende y le pagas directo cuando te traspasa la entrada.</p>
          <Link
            href={`/evento/${ev.slug}#disponibles`}
            onClick={() => trackClick(`${ev.key}-comprar`, "portada")}
            className="mt-auto grid min-h-12 place-items-center rounded-full border-2 border-[#7ff5ea]/80 px-5 pt-0 font-bold text-[#e8fffb] hover:bg-white/5 max-sm:mt-4"
          >
            Ver entradas
          </Link>
        </article>
      </div>

      <dialog
        ref={dialog}
        aria-labelledby={`${id}-dialogo`}
        className="m-0 mt-auto w-full max-w-none rounded-t-[26px] bg-transparent p-0 text-left backdrop:bg-black/70 backdrop:backdrop-blur-sm sm:m-auto sm:max-w-lg sm:rounded-[26px]"
        onClick={(e) => e.target === dialog.current && close()}
      >
        <div className="calma px-5 pb-7 pt-5 sm:px-7">
          <div className="flex items-start justify-between gap-4">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-tinta-suave">Compra segura · {ev.title.charAt(0) + ev.title.slice(1).toLowerCase()}</p>
            <button type="button" onClick={close} aria-label="Cerrar" className="grid size-11 shrink-0 place-items-center rounded-full border border-linea text-tinta hover:bg-hielo">
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
                <path d="m3 3 10 10M13 3 3 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          {wants ? (
            <div role="status">
              <h2 id={`${id}-dialogo`} className="display mt-3 text-2xl text-ultramar">¡Gracias! Lo anotamos</h2>
              <p className="mt-2 text-tinta-suave">Con tu respuesta sabemos cuánta gente quiere pagar seguro. Mientras abrimos la compra segura, puedes conseguir tu entrada por trato directo, sin comisión.</p>
              <Link href={`/evento/${ev.slug}#disponibles`} onClick={() => trackClick(`${ev.key}-comprar`, "compra-segura")} className="mt-5 grid h-12 place-items-center rounded-control bg-ultramar font-bold text-blanco">
                Ver entradas por trato directo
              </Link>
            </div>
          ) : (
            <div>
              <h2 id={`${id}-dialogo`} className="display mt-3 text-2xl text-ultramar">La compra segura abre muy pronto</h2>
              <dl className="mt-4 grid grid-cols-[1fr_auto] gap-y-1.5 rounded-control bg-blanco p-4">
                <dt>Entrada General</dt>
                <dd className="text-right">{formatCLP(s.price)}</dd>
                <dt>Comisión de servicio (incluye la garantía)</dt>
                <dd className="text-right">{formatCLP(s.fee)}</dd>
                <dt className="border-t border-linea pt-2 font-bold">Total</dt>
                <dd className="display-condensada border-t border-linea pt-1.5 text-right text-2xl text-ultramar">{formatCLP(s.total)}</dd>
              </dl>
              <p className="mt-4 text-tinta-suave">
                Todavía no podemos cobrar con pago retenido para Marejada, así que hoy no se cobra nada. Si la abriéramos a este precio, ¿la comprarías así?
              </p>
              <div className="mt-5 grid gap-2">
                <button
                  type="button"
                  onClick={() => {
                    trackClick(`${ev.key}-segura-si`, "compra-segura");
                    setWants(true);
                  }}
                  className="h-12 rounded-control bg-ultramar font-bold text-blanco"
                >
                  Sí, la compraría a {formatCLP(s.total)}
                </button>
                <button type="button" onClick={close} className="h-12 rounded-control border-2 border-ultramar font-bold text-ultramar">
                  Ahora no
                </button>
              </div>
            </div>
          )}
        </div>
      </dialog>
    </>
  );
}

/** Market strip: the cheapest tickets on resale, each one a tap away. */
function Market({ ev }: { ev: FeaturedEventInfo }) {
  const shown = ev.listings.slice(0, 3);
  return (
    <div className="mt-8 w-full max-w-4xl text-left">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="text-lg font-extrabold text-[#e8fffb] sm:text-xl">La reventa de {ev.title.charAt(0) + ev.title.slice(1).toLowerCase()}</h3>
          <p className="text-sm text-[#bdeee8]/90">
            {ev.direct
              ? "Entradas de otros asistentes, revisadas una por una. Reservas, te conectamos por WhatsApp con quien vende y le pagas directo cuando te la traspasa. Sin tarifa."
              : "Entradas de otros asistentes, revisadas una por una. Tu pago queda retenido hasta después del evento."}
          </p>
        </div>
        {ev.listingCount > shown.length && (
          <Link href={`/evento/${ev.slug}#disponibles`} onClick={() => trackClick(`${ev.key}-comprar`, "lista")} className="inline-flex min-h-11 items-center text-sm font-semibold text-[#7ff5ea] underline underline-offset-4">
            Ver las {ev.listingCount} entradas
          </Link>
        )}
      </div>
      {shown.length === 0 ? (
        <div className="mt-4 rounded-[18px] border-2 border-dashed border-[#7ff5ea]/45 p-5 text-center">
          <p className="font-bold text-[#e8fffb]">Todavía no hay entradas a la venta</p>
          <p className="mt-1 text-sm text-[#bdeee8]/90">¿Tienes una que no vas a usar? Publícala en 2 minutos y quien la quiera te contacta.</p>
          <Link
            href={`/vender?evento=${ev.slug}`}
            onClick={() => trackClick(`${ev.key}-vender`, "lista")}
            className="mt-4 inline-grid h-12 place-items-center rounded-full border-2 border-[#7ff5ea]/80 px-6 font-bold text-[#e8fffb] hover:bg-white/5"
          >
            Ser el primero en vender
          </Link>
        </div>
      ) : (
        <ul className="mt-4 grid gap-3 sm:grid-cols-3">
          {shown.map((l) => (
            <li key={l.id}>
              <article className="flex h-full flex-col rounded-[18px] bg-[#e8fffb] p-4 text-[#03192a]" aria-label={`${l.ticketType}, ${formatCLP(l.total)}`}>
                <p className="text-sm font-bold uppercase tracking-[0.08em] text-[#0b6f78]">{l.ticketType}</p>
                {l.detail && <p className="text-sm text-[#2a4a5a]">{l.detail}</p>}
                <p className="mt-2 text-3xl font-extrabold tracking-[-0.02em]">{formatCLP(l.total)}</p>
                <p className="text-xs text-[#2a4a5a]">
                  {ev.direct ? "directo al vendedor" : "total final"} · vende {l.seller}
                </p>
                <Link href={`/comprar/${l.id}`} onClick={() => trackClick(`${ev.key}-comprar`, "lista")} className="mt-3 grid h-11 place-items-center rounded-full bg-[#03192a] font-bold text-[#e8fffb]">
                  {ev.direct ? "Reservar" : "Comprar"}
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
 * The real event, first thing on the home page and one screen tall: our own night-sea art,
 * "Reventa oficial", the key facts, buy and sell (both counted) and one tap to open everything.
 */
export function FeaturedEvent({ ev }: { ev: FeaturedEventInfo }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const day = longDate(ev.startsAt);
  const hours = `${timeOf(ev.startsAt)} a ${ev.endsAt ? timeOf(ev.endsAt) : "tarde"}`;
  const open = () => dialog.current?.showModal();
  const close = () => dialog.current?.close();
  const badge = ev.organizer ? `Reventa oficial · ${ev.organizer}` : "Reventa oficial";

  return (
    <section
      aria-labelledby={`${titleId}-titulo`}
      className="marea-fondo grid min-h-[calc(100svh-6.5rem-var(--barra-movil)-var(--cabecera-extra))] place-items-center px-4 py-10 text-center sm:min-h-[calc(100svh-7rem-var(--barra-movil)-var(--cabecera-extra))]"
    >
      <div className="flex w-full max-w-3xl flex-col items-center">
        <p className="inline-flex items-center gap-2 rounded-full border border-[#7ff5ea]/60 bg-[#03192a]/40 px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.18em] text-[#9ffaf0] sm:text-sm">
          <span aria-hidden="true" className="size-2 rounded-full bg-[#2de2d0] shadow-[0_0_10px_#2de2d0]" /> {badge}
        </p>

        <h2 id={`${titleId}-titulo`} className="mt-7">
          <span className="marea-texto block text-[clamp(3.6rem,17vw,10.5rem)] font-extrabold leading-[0.9] tracking-[-0.045em]">{ev.title}</span>
          <span className="mt-4 flex items-center justify-center gap-3 text-sm font-semibold uppercase tracking-[0.18em] text-[#9ffaf0] sm:text-base sm:tracking-[0.3em]">
            <Wave className="h-3 w-10 shrink-0 text-[#2de2d0] max-sm:hidden" />
            {ev.subtitle}
            <Wave className="h-3 w-10 shrink-0 text-[#2de2d0] max-sm:hidden" />
          </span>
        </h2>

        <p className="mt-7 text-lg font-bold first-letter:uppercase sm:text-2xl">{day}</p>
        <p className="mt-1 text-[#bdeee8] sm:text-lg">
          {ev.venue}, {hours}
        </p>

        <BuyOptions ev={ev} />
        <Link
          href={`/vender?evento=${ev.slug}`}
          onClick={() => trackClick(`${ev.key}-vender`, "portada")}
          className="mt-3 grid h-14 w-full max-w-md place-items-center rounded-full border-2 border-[#7ff5ea]/80 px-6 text-lg font-bold text-[#e8fffb] hover:bg-white/5 sm:max-w-2xl"
        >
          Vender mi entrada
        </Link>        <button type="button" onClick={open} aria-haspopup="dialog" className="mt-3 inline-flex min-h-11 items-center gap-2 font-semibold text-[#9ffaf0] underline underline-offset-4">
          Ver toda la información de la fiesta
        </button>

        <Market ev={ev} />
      </div>

      <dialog
        ref={dialog}
        aria-labelledby={`${titleId}-dialogo`}
        className="m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-[26px] bg-transparent p-0 text-left backdrop:bg-black/70 backdrop:backdrop-blur-sm sm:m-auto sm:max-h-[88dvh] sm:max-w-3xl sm:rounded-[26px]"
        onClick={(e) => e.target === dialog.current && close()}
      >
        <div className="marea-fondo px-5 pb-6 pt-5 sm:px-8 sm:pt-7">
          <div className="flex items-start justify-between gap-4">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#9ffaf0]">{badge}</p>
            <button type="button" onClick={close} aria-label="Cerrar" className="grid size-11 shrink-0 place-items-center rounded-full border border-white/30 text-white hover:bg-white/10">
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
                <path d="m3 3 10 10M13 3 3 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          <h2 id={`${titleId}-dialogo`} className="mt-3">
            <span className="marea-texto block text-5xl font-extrabold leading-[0.9] tracking-[-0.04em] sm:text-7xl">{ev.title}</span>
            <span className="mt-2 block text-lg font-bold text-[#e8fffb] sm:text-2xl">{ev.name}</span>
          </h2>
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="Tipo de evento">
            {ev.tags.map((t) => (
              <li key={t} className="rounded-full border border-[#7ff5ea]/50 px-3 py-1 text-xs font-bold uppercase tracking-[0.12em] text-[#9ffaf0]">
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
                Abre {timeOf(ev.startsAt)}
                {ev.endsAt ? `, termina ${timeOf(ev.endsAt)}` : ""}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-tinta-suave">Dónde</dt>
              <dd className="font-bold">{ev.venue}</dd>
              <dd>{ev.address}</dd>
              <dd>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${ev.venue}, ${ev.address}`)}`}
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
              <dd className="font-bold">Entrada general {formatCLP(ev.officialFrom)}</dd>
            </div>
          </dl>
          <div>
            <p>{ev.description}</p>
            <div className="mt-5 rounded-control bg-blanco p-4">
              <p className="font-bold">
                {ev.listingCount > 0 && ev.fromTotal !== null
                  ? `${ev.listingCount} ${ev.listingCount === 1 ? "entrada a la venta" : "entradas a la venta"}, desde ${formatCLP(ev.fromTotal)}${ev.direct ? "" : " en total"}`
                  : "Todavía no hay entradas publicadas"}
              </p>
              <p className="mt-1 text-sm text-tinta-suave">
                {ev.direct ? "Cada entrada se revisa antes de publicarse. Reservas, coordinas por WhatsApp y pagas directo al vendedor, sin tarifa." : "Cada entrada se revisa antes de publicarse y tu pago queda retenido hasta después del evento."}
              </p>
              <div className="mt-4 grid gap-2">
                <Link href={`/evento/${ev.slug}#disponibles`} onClick={() => trackClick(`${ev.key}-comprar`, "ficha")} className="grid h-12 place-items-center rounded-control bg-ultramar font-bold text-blanco">
                  Comprar entrada
                </Link>
                <Link href={`/vender?evento=${ev.slug}`} onClick={() => trackClick(`${ev.key}-vender`, "ficha")} className="grid h-12 place-items-center rounded-control border-2 border-ultramar font-bold text-ultramar">
                  Vender mi entrada
                </Link>
              </div>
            </div>
          </div>
          <div className="sm:col-span-2">
            <h3 className="font-bold">{ev.direct ? "Cómo se compra" : "Cómo te protegemos"}</h3>
            <div className="mt-3">{ev.direct ? <DirectDealSteps /> : <GuaranteeSteps allied={false} compact />}</div>
            {ev.direct && (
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
