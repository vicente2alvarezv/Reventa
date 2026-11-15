"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { GreenCheck } from "@/components/trust";
import { useAccount } from "@/lib/account";
import { isSupabaseConfigured } from "@/lib/config";
import { parseClp } from "@/lib/domain/offers";
import { formatCLP } from "@/lib/domain/pricing";
import { shortDate } from "@/lib/format";
import { useClock } from "@/lib/use-clock";
import { joinWaitlist, leaveWaitlist, useWaitlist } from "@/lib/waitlist";

/**
 * "Avísame cuando haya entradas" on an event page (dark background). `empty` is the event with
 * nothing on sale (the main action); otherwise it is a quieter line under the listings.
 */
export function WaitlistBox({ eventSlug, eventName, startsAt, empty }: { eventSlug: string; eventName: string; startsAt: string; empty: boolean }) {
  const id = useId();
  const account = useAccount();
  const { items, ready, real } = useWaitlist();
  const [open, setOpen] = useState(false);
  const [raw, setRaw] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const now = useClock();
  const mine = items.find((w) => w.eventSlug === eventSlug);
  const max = raw.trim() ? parseClp(raw) : null;
  const maxValid = max === null || (Number.isInteger(max) && max >= 1000 && max <= 5_000_000);

  if (account === undefined || !ready) return <div className="h-12" aria-busy="true" />;
  if (now > 0 && Date.parse(startsAt) < now) return null;

  if (mine) {
    return (
      <div className="rounded-control border border-white/25 p-4" role="status">
        <p className="flex items-center gap-2 font-bold">
          <GreenCheck bright /> Te avisaremos cuando publiquen una entrada
          {mine.maxPrice ? ` de hasta ${formatCLP(mine.maxPrice)}` : ""}.
        </p>
        <p className="mt-1 text-sm text-bruma">{real ? "Te llega un aviso a Mi perfil y a tu correo." : "En la demostración la alerta queda guardada en este navegador, en Mi perfil."}</p>
        <button
          type="button"
          disabled={pending}
          onClick={() => start(() => leaveWaitlist(eventSlug, real))}
          className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4"
        >
          Ya no me avisen
        </button>
      </div>
    );
  }

  if (!account && isSupabaseConfigured()) {
    return (
      <Link
        href={`/entrar?next=${encodeURIComponent(`/evento/${eventSlug}`)}`}
        className={empty ? "cromo inline-grid h-12 place-items-center rounded-full px-6 font-bold text-ultramar" : "inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4"}
      >
        {empty ? "Entra y te avisamos cuando haya entradas" : "¿Buscas otro precio? Entra y te avisamos cuando publiquen una nueva"}
      </Link>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={empty ? "cromo h-12 rounded-full px-6 font-bold text-ultramar" : "inline-flex min-h-11 items-center text-left text-sm font-semibold underline underline-offset-4"}
      >
        {empty ? "Avísame cuando haya entradas" : "¿Buscas otro precio? Avísame cuando publiquen una nueva"}
      </button>
    );
  }

  return (
    <form
      noValidate
      className="rounded-control border border-white/25 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!maxValid) return setError("Escribe un monto entre $1.000 y $5.000.000, o déjalo vacío.");
        start(async () => {
          const r = await joinWaitlist({ eventSlug, eventName, startsAt, maxPrice: max }, real);
          if (!r.ok) setError(r.error);
        });
      }}
    >
      <label htmlFor={`${id}-max`} className="font-bold">
        ¿Hasta cuánto pagarías por la entrada? <span className="font-normal text-bruma">(opcional)</span>
      </label>
      <p id={`${id}-ayuda`} className="mt-0.5 text-sm text-bruma">
        Si lo dejas vacío, te avisamos por cualquier entrada nueva de {eventName}.
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <input
          id={`${id}-max`}
          aria-describedby={`${id}-ayuda`}
          inputMode="numeric"
          placeholder="Ej.: 40.000"
          value={raw}
          onChange={(e) => {
            setRaw(e.target.value);
            setError("");
          }}
          className="h-12 min-w-0 flex-1 rounded-control bg-blanco px-4 text-base text-tinta"
        />
        <button type="submit" disabled={pending} className="cromo h-12 rounded-full px-6 font-bold text-ultramar disabled:opacity-70">
          {pending ? "Guardando…" : "Avísame"}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 rounded-control bg-rosa-suave px-3 py-2 text-sm font-semibold text-tinta">
          {error}
        </p>
      )}
    </form>
  );
}

/** Mi perfil → Mis alertas. Hidden while there are none. */
export function MyWaitlist() {
  const id = useId();
  const { items, ready, real } = useWaitlist();
  const [pending, start] = useTransition();
  if (!ready || items.length === 0) return null;
  return (
    <section id="alertas" className="calma scroll-mt-24" aria-labelledby={`${id}-alertas`}>
      <div className="mx-auto max-w-3xl px-4 pt-10 sm:px-6">
        <h2 id={`${id}-alertas`} className="display text-2xl text-ultramar sm:text-3xl">
          Mis alertas
        </h2>
        <p className="mt-1 text-sm text-tinta-suave">Te avisamos apenas alguien publique una entrada para estos eventos.</p>
        <ul className="mt-5 divide-y divide-linea rounded-control bg-blanco">
          {items.map((w) => (
            <li key={w.eventSlug} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
              <div className="min-w-0">
                <Link href={`/evento/${w.eventSlug}`} className="font-bold underline-offset-4 hover:underline">
                  {w.eventName}
                </Link>
                <p className="text-sm text-tinta-suave">
                  <span className="inline-block first-letter:uppercase">{shortDate(w.startsAt)}</span>
                  {w.maxPrice ? ` · hasta ${formatCLP(w.maxPrice)}` : " · cualquier precio"}
                </p>
              </div>
              <button
                type="button"
                disabled={pending}
                onClick={() => start(() => leaveWaitlist(w.eventSlug, real))}
                className="min-h-11 text-sm font-semibold text-ultramar underline underline-offset-4"
                aria-label={`Quitar la alerta de ${w.eventName}`}
              >
                Quitar
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
