"use client";

import Link from "next/link";
import { useId, useRef } from "react";
import { SecureBuy } from "@/components/secure-buy";
import { GuaranteeSteps } from "@/components/trust";
import { formatCLP } from "@/lib/domain/pricing";
import { longDate, timeOf } from "@/lib/format";
import { trackClick } from "@/lib/track";

export interface FeaturedEventInfo {
  slug: string;
  /** Short id for the tap counters: "<key>-compra-segura", "<key>-segura-si" and "<key>-vender". */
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

function CloseButton({ onClick, light = false }: { onClick: () => void; light?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Cerrar"
      className={`grid size-11 shrink-0 place-items-center rounded-full border ${light ? "border-linea text-tinta hover:bg-hielo" : "border-white/30 text-white hover:bg-white/10"}`}
    >
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
        <path d="m3 3 10 10M13 3 3 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </button>
  );
}

/**
 * The real event, first thing on the home page and one screen tall: our own night-sea art, "Evento
 * oficial", the key facts and one way to buy: the secure purchase with Revent's fee. The point of
 * this event is to learn whether people pay the fee for the guarantee. Protected payments cannot be
 * charged yet (PLAN R1), so the buy button says so honestly and records the intent; every tap is
 * counted (lib/track.ts) and shown in /admin.
 */
export function FeaturedEvent({ ev }: { ev: FeaturedEventInfo }) {
  const info = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const day = longDate(ev.startsAt);
  const hours = `${timeOf(ev.startsAt)} a ${ev.endsAt ? timeOf(ev.endsAt) : "tarde"}`;
  const s = ev.secure;
  const shortName = ev.title.charAt(0) + ev.title.slice(1).toLowerCase();

  const sellLink = (place: string, className: string) => (
    <Link href={`/vender?evento=${ev.slug}`} onClick={() => trackClick(`${ev.key}-vender`, place)} className={className}>
      Vender mi entrada
    </Link>
  );

  return (
    <section
      aria-labelledby={`${titleId}-titulo`}
      className="marea-fondo grid min-h-[calc(100svh-6.5rem-var(--barra-movil)-var(--cabecera-extra))] place-items-center px-4 py-10 text-center sm:min-h-[calc(100svh-7rem-var(--barra-movil)-var(--cabecera-extra))]"
    >
      <div className="flex w-full max-w-3xl flex-col items-center">
        <p className="inline-flex items-center gap-2 rounded-full border border-[#7ff5ea]/60 bg-[#03192a]/40 px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.18em] text-[#9ffaf0] sm:text-sm">
          <span aria-hidden="true" className="size-2 rounded-full bg-[#2de2d0] shadow-[0_0_10px_#2de2d0]" /> Evento oficial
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

        <SecureBuy secure={s} counterKey={ev.key} eventName={shortName} place="portada" className="mt-8 w-full max-w-md" />

        {sellLink("portada", "mt-3 grid h-14 w-full max-w-md place-items-center rounded-full border-2 border-[#7ff5ea]/80 px-6 text-lg font-bold text-[#e8fffb] hover:bg-white/5")}
        <button type="button" onClick={() => info.current?.showModal()} aria-haspopup="dialog" className="mt-3 inline-flex min-h-11 items-center gap-2 font-semibold text-[#9ffaf0] underline underline-offset-4">
          Ver toda la información de la fiesta
        </button>
      </div>

      {/* Everything about the party. */}
      <dialog
        ref={info}
        aria-labelledby={`${titleId}-dialogo`}
        className="m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-[26px] bg-transparent p-0 text-left backdrop:bg-black/70 backdrop:backdrop-blur-sm sm:m-auto sm:max-h-[88dvh] sm:max-w-3xl sm:rounded-[26px]"
        onClick={(e) => e.target === info.current && info.current?.close()}
      >
        <div className="marea-fondo px-5 pb-6 pt-5 sm:px-8 sm:pt-7">
          <div className="flex items-start justify-between gap-4">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#9ffaf0]">Evento oficial</p>
            <CloseButton onClick={() => info.current?.close()} />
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
              <dt className="text-sm text-tinta-suave">Precio</dt>
              <dd className="font-bold">Entrada general {formatCLP(s.price)}</dd>
              <dd>
                Compra segura {formatCLP(s.total)} (incluye comisión de {formatCLP(s.fee)})
              </dd>
            </div>
          </dl>
          <div>
            <p>{ev.description}</p>
            <SecureBuy secure={s} counterKey={ev.key} eventName={shortName} place="ficha" className="mt-6" />
            {sellLink("ficha", "mt-3 grid h-12 place-items-center rounded-control border-2 border-ultramar font-bold text-ultramar")}
          </div>
          <div className="sm:col-span-2">
            <h3 className="font-bold">Cómo te protegemos</h3>
            <div className="mt-3">
              <GuaranteeSteps allied={false} compact />
            </div>
          </div>
        </div>
      </dialog>
    </section>
  );
}
