"use client";

import Link from "next/link";
import { useId, useRef, useState, useTransition } from "react";
import { useAccount } from "@/lib/account";
import { isSupabaseConfigured } from "@/lib/config";
import { minOffer, offerErrorMessage, offerTotal, parseClp, validateOffer } from "@/lib/domain/offers";
import { formatCLP } from "@/lib/domain/pricing";
import { isRealListingId, makeOffer } from "@/lib/offers-real";
import { sendOffer } from "@/lib/offers-store";

export interface OfferTarget {
  listingId: string;
  eventSlug: string;
  eventName: string;
  ticketType: string;
  sellerName: string;
  listingPrice: number;
  /** Legal ceiling (Ley 19.327: the official price), or null when offers have no maximum. */
  maxAmount?: number | null;
}

/** Secondary action next to "Comprar": opens a sheet to type an amount and see the total live. */
export function OfferButton({ target }: { target: OfferTarget }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [raw, setRaw] = useState("");
  const [touched, setTouched] = useState(false);
  const [sent, setSent] = useState(false);
  const [serverError, setServerError] = useState("");
  const [pending, start] = useTransition();
  const account = useAccount();
  // Real listings (published by real users) get real offers; demo listings keep the simulated seller.
  const real = isSupabaseConfigured() && isRealListingId(target.listingId);

  const amount = parseClp(raw);
  const maxAmount = target.maxAmount ?? null;
  const error = raw ? validateOffer(amount, target.listingPrice, maxAmount) : null;
  const valid = raw !== "" && error === null;
  const b = valid ? offerTotal(amount) : null;

  const open = () => {
    setRaw("");
    setTouched(false);
    setSent(false);
    setServerError("");
    dialog.current?.showModal();
  };
  const close = () => dialog.current?.close();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!valid) return;
    if (real) {
      start(async () => {
        setServerError("");
        const r = await makeOffer(target.listingId, amount);
        if (r.ok) setSent(true);
        else setServerError(r.error);
      });
      return;
    }
    const { listingPrice, maxAmount: _max, ...rest } = target;
    void _max;
    sendOffer({ ...rest, listingPrice, amount });
    setSent(true);
  };
  const needsLogin = real && account === null;

  return (
    <>
      <button
        type="button"
        onClick={open}
        className="grid h-12 place-items-center rounded-control border-2 border-ultramar px-4 font-bold text-ultramar hover:bg-celeste-fondo"
      >
        Ofrecer
      </button>

      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="m-0 mt-auto w-full max-w-none rounded-t-[22px] bg-blanco p-0 pb-[env(safe-area-inset-bottom)] text-tinta backdrop:bg-ultramar/60 backdrop:backdrop-blur-sm sm:m-auto sm:max-w-md sm:rounded-[22px]"
        onClick={(e) => e.target === dialog.current && close()}
      >
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id={titleId} className="display text-2xl text-ultramar">
                {sent ? "Oferta enviada" : "Ofrece tu monto"}
              </h2>
              <p className="mt-1 text-sm text-tinta-suave">
                {target.ticketType} para {target.eventName}. Publicada en {formatCLP(target.listingPrice)}.
              </p>
            </div>
            <button type="button" onClick={close} className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-celeste-fondo" aria-label="Cerrar">
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
                <path d="m3 3 10 10M13 3 3 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
          </div>

          {sent ? (
            <div className="mt-5">
              <p>
                {real
                  ? `${target.sellerName} la verá en su perfil y tiene hasta 2 horas para aceptar, rechazar o proponerte otro monto. La respuesta aparece en Mi perfil. No se te cobra nada hasta que aceptes y pagues.`
                  : `Le avisamos a ${target.sellerName}. Tiene 2 horas para aceptar, rechazar o proponerte otro monto. No se te cobra nada hasta que aceptes y pagues.`}
              </p>
              <div className="mt-5 grid gap-2 sm:grid-cols-2">
                <Link href="/mi-perfil" className="grid h-12 place-items-center rounded-control bg-ultramar font-bold text-blanco">
                  Ver mis ofertas
                </Link>
                <button type="button" onClick={close} className="h-12 rounded-control border-2 border-ultramar font-bold text-ultramar">
                  Seguir mirando
                </button>
              </div>
            </div>
          ) : needsLogin ? (
            <div className="mt-5">
              <p>Para ofertar entra con tu correo: toma un minuto y vuelves directo a esta entrada.</p>
              <Link
                href={`/entrar?next=${encodeURIComponent(`/evento/${target.eventSlug}`)}`}
                className="mt-5 grid h-12 place-items-center rounded-control bg-ultramar font-bold text-blanco"
              >
                Entrar para ofertar
              </Link>
            </div>
          ) : (
            <form onSubmit={submit} noValidate className="mt-5">
              <label htmlFor={`${titleId}-monto`} className="font-bold">
                Tu oferta por la entrada
              </label>
              <div className="relative mt-2">
                <span className="display-condensada pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-2xl text-tinta-suave">$</span>
                <input
                  id={`${titleId}-monto`}
                  inputMode="numeric"
                  autoComplete="off"
                  value={raw ? Number.isNaN(amount) ? raw : amount.toLocaleString("es-CL") : ""}
                  onChange={(e) => setRaw(e.target.value)}
                  onBlur={() => setTouched(true)}
                  placeholder={minOffer(target.listingPrice).toLocaleString("es-CL")}
                  aria-invalid={touched && !!error}
                  aria-describedby={`${titleId}-ayuda`}
                  className="display-condensada h-16 w-full rounded-control border-2 border-linea bg-hielo pl-10 pr-4 text-3xl focus:border-ultramar focus:outline-none aria-[invalid=true]:border-rosa"
                />
              </div>
              <p id={`${titleId}-ayuda`} className={`mt-2 text-sm ${touched && error ? "font-semibold text-tinta" : "text-tinta-suave"}`} aria-live="polite">
                {touched && error
                  ? offerErrorMessage(error, target.listingPrice, formatCLP, maxAmount)
                  : maxAmount !== null
                    ? `Entre ${formatCLP(minOffer(target.listingPrice))} y ${formatCLP(maxAmount)} (precio oficial, por ley). Es lo que recibe el vendedor; tú pagas esto más la tarifa de servicio.`
                    : `Desde ${formatCLP(minOffer(target.listingPrice))}. Es lo que recibe el vendedor; tú pagas esto más la tarifa de servicio.`}
              </p>

              <dl className="mt-4 grid grid-cols-[1fr_auto] gap-y-1.5 rounded-control bg-hielo p-4 text-sm">
                <dt>Recibe el vendedor</dt>
                <dd className="text-right">{b ? formatCLP(b.price) : "—"}</dd>
                <dt>Tarifa de servicio (incluye la garantía)</dt>
                <dd className="text-right">{b ? formatCLP(b.fee) : "—"}</dd>
                <dt className="border-t border-linea pt-2 font-bold">Pagas en total si la aceptan</dt>
                <dd className="display-condensada border-t border-linea pt-1 text-right text-2xl text-ultramar">{b ? formatCLP(b.total) : "—"}</dd>
              </dl>

              {serverError && (
                <p role="alert" className="mt-4 rounded-control bg-rosa-suave px-4 py-3 text-sm font-semibold">
                  {serverError}
                </p>
              )}
              <button type="submit" className="mt-5 h-14 w-full rounded-control bg-ultramar text-lg font-bold text-blanco disabled:opacity-60" disabled={!valid || pending}>
                {pending ? "Enviando…" : b ? `Ofrecer ${formatCLP(b.price)} (pagas ${formatCLP(b.total)})` : "Enviar oferta"}
              </button>
              <p className="mt-2 text-center text-sm text-tinta-suave">No se cobra nada al ofertar.</p>
            </form>
          )}
        </div>
      </dialog>
    </>
  );
}
