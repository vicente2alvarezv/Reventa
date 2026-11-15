"use client";

/**
 * Mi perfil → offers with real accounts: the ones you received as seller (accept, reject, counter)
 * and the ones you sent as buyer (withdraw, accept a counter, pay). State lives in Supabase and the
 * list refreshes every 15 seconds, so both sides see the other's answer without reloading.
 */
import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { GreenCheck } from "@/components/trust";
import { offerTotal, parseClp } from "@/lib/domain/offers";
import { formatCLP } from "@/lib/domain/pricing";
import { buyerOfferAction, respondOffer, useRealOffers, type RealOffer, type RealOfferStatus } from "@/lib/offers-real";
import { payOrder, sendPendingEmails } from "@/app/comprar/actions";
import { reloadOrders } from "@/lib/orders";
import { useClock } from "@/lib/use-clock";

function timeLeft(ms: number) {
  if (ms <= 0) return "0 min";
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  if (m >= 60) return `${Math.floor(m / 60)} h ${m % 60} min`;
  return m > 0 ? `${m} min ${s.toString().padStart(2, "0")} s` : `${s} s`;
}

const OPEN: RealOfferStatus[] = ["pendiente", "contraoferta", "aceptada"];

const chip: Record<RealOffer["role"], Record<RealOfferStatus, { label: string; cls: string }>> = {
  vendedor: {
    pendiente: { label: "Responde tú", cls: "bg-rosa text-ultramar" },
    contraoferta: { label: "Esperando al comprador", cls: "bg-celeste-fondo text-ultramar" },
    aceptada: { label: "Aceptada: esperando el pago", cls: "bg-verde-fondo text-verde" },
    pagada: { label: "Pagada", cls: "bg-verde-fondo text-verde" },
    rechazada: { label: "Rechazada", cls: "bg-hielo text-tinta-suave" },
    vencida: { label: "Vencida", cls: "bg-hielo text-tinta-suave" },
    retirada: { label: "Retirada por el comprador", cls: "bg-hielo text-tinta-suave" },
  },
  comprador: {
    pendiente: { label: "Esperando al vendedor", cls: "bg-celeste-fondo text-ultramar" },
    contraoferta: { label: "Te propusieron otro monto", cls: "bg-rosa text-ultramar" },
    aceptada: { label: "Aceptada", cls: "bg-verde-fondo text-verde" },
    pagada: { label: "Pagada", cls: "bg-verde-fondo text-verde" },
    rechazada: { label: "Rechazada", cls: "bg-hielo text-tinta-suave" },
    vencida: { label: "Vencida", cls: "bg-hielo text-tinta-suave" },
    retirada: { label: "Retirada por ti", cls: "bg-hielo text-tinta-suave" },
  },
};

export function RealOffers() {
  const id = useId();
  const { offers, reload } = useRealOffers(true);
  const received = (offers ?? []).filter((o) => o.role === "vendedor");
  const sent = (offers ?? []).filter((o) => o.role === "comprador");
  const waiting = received.filter((o) => o.status === "pendiente").length;

  return (
    <section id="ofertas" className="calma scroll-mt-24" aria-labelledby={`${id}-ofertas`}>
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <h2 id={`${id}-ofertas`} className="display text-2xl text-ultramar sm:text-3xl">
          Ofertas
        </h2>
        {offers === null ? (
          <div className="mt-5 h-24 rounded-control bg-blanco" aria-busy="true" />
        ) : (
          <>
            <h3 className="mt-6 flex items-center gap-2 text-lg font-bold">
              Recibidas por tus entradas
              {waiting > 0 && <span className="rounded-full bg-rosa px-2 py-0.5 text-xs font-bold text-ultramar">{waiting} por responder</span>}
            </h3>
            {received.length === 0 ? (
              <p className="mt-3 rounded-control bg-blanco p-5">Cuando alguien ofrezca por una de tus entradas, aparece aquí para que la aceptes, la rechaces o propongas otro monto.</p>
            ) : (
              <ul className="mt-3 grid gap-3">
                {received.map((o) => (
                  <li key={o.id}>
                    <OfferRow offer={o} onChange={reload} />
                  </li>
                ))}
              </ul>
            )}

            <h3 className="mt-8 text-lg font-bold">Las que hiciste</h3>
            {sent.length === 0 ? (
              <p className="mt-3 rounded-control bg-blanco p-5">En cualquier entrada, toca Ofrecer y escribe tu monto. Aquí ves si te la aceptan.</p>
            ) : (
              <ul className="mt-3 grid gap-3">
                {sent.map((o) => (
                  <li key={o.id}>
                    <OfferRow offer={o} onChange={reload} />
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function OfferRow({ offer: o, onChange }: { offer: RealOffer; onChange: () => Promise<void> }) {
  const id = useId();
  const now = useClock();
  const [error, setError] = useState("");
  const [counterOpen, setCounterOpen] = useState(false);
  const [counterRaw, setCounterRaw] = useState("");
  const [paidHere, setPaidHere] = useState(false);
  const [pending, start] = useTransition();
  const seller = o.role === "vendedor";
  const st = chip[o.role][o.status];
  const left = Date.parse(o.expires_at) - now;
  const open = OPEN.includes(o.status) && (now === 0 || left > 0);
  const agreed = o.status === "contraoferta" && o.counter_amount ? o.counter_amount : o.amount;
  const counter = parseClp(counterRaw);
  const counterValid = Number.isInteger(counter) && counter > o.amount && counter <= o.listing_price;

  const act = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, after?: () => void) =>
    start(async () => {
      setError("");
      const r = await fn();
      if (!r.ok) setError(r.error);
      else {
        after?.();
        void sendPendingEmails();
      }
      await onChange();
    });

  return (
    <article className="rounded-control bg-blanco p-5" aria-label={`Oferta por ${o.event_name}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/evento/${o.event_slug}`} className="font-bold underline-offset-4 hover:underline">
            {o.event_name}
          </Link>
          <p className="text-sm text-tinta-suave">
            {o.ticket_type}, {seller ? `ofrece ${o.counterpart ?? "un comprador"}` : `vende ${o.counterpart ?? "un vendedor"}`}
            <br />
            Publicada en {formatCLP(o.listing_price)}
          </p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${st.cls}`}>{st.label}</span>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div>
          <dt className="text-sm text-tinta-suave">{seller ? "Te ofrecen" : o.status === "aceptada" || o.status === "pagada" ? "Monto acordado" : "Tu oferta"}</dt>
          <dd className="display-condensada text-2xl">{formatCLP(o.amount)}</dd>
        </div>
        {o.status === "contraoferta" && o.counter_amount !== null && (
          <div>
            <dt className="text-sm text-tinta-suave">{seller ? "Propusiste" : "Te proponen"}</dt>
            <dd className="display-condensada text-2xl">{formatCLP(o.counter_amount)}</dd>
          </div>
        )}
        <div>
          <dt className="text-sm text-tinta-suave">{seller ? "Recibes" : "Pagas en total"}</dt>
          <dd className="display-condensada text-2xl text-ultramar">{formatCLP(seller ? agreed : offerTotal(agreed).total)}</dd>
        </div>
      </dl>

      {open && now > 0 && (
        <p className="mt-3 text-sm text-tinta-suave">
          {o.status === "pendiente" && (seller ? `Tienes ${timeLeft(left)} para responder.` : `El vendedor tiene ${timeLeft(left)} para responder.`)}
          {o.status === "contraoferta" && (seller ? `El comprador tiene ${timeLeft(left)} para responder.` : `Tienes ${timeLeft(left)} para responder.`)}
          {o.status === "aceptada" && (seller ? `El comprador tiene ${timeLeft(left)} para pagar. Mientras tanto la entrada no se muestra a nadie más.` : `Tienes ${timeLeft(left)} para pagar. Después la entrada vuelve a estar a la venta.`)}
        </p>
      )}

      {error && (
        <p role="alert" className="mt-3 rounded-control bg-rosa-suave px-4 py-2 text-sm font-semibold">
          {error}
        </p>
      )}

      {open && (
        <div className="mt-4 flex flex-wrap gap-2">
          {seller && o.status === "pendiente" && (
            <>
              <button type="button" disabled={pending} onClick={() => act(() => respondOffer(o.id, "aceptar"))} className="h-11 rounded-control bg-ultramar px-4 font-bold text-blanco disabled:opacity-60">
                Aceptar {formatCLP(o.amount)}
              </button>
              {o.rounds < 2 && (
                <button type="button" disabled={pending} onClick={() => setCounterOpen((v) => !v)} className="h-11 rounded-control border-2 border-ultramar px-4 font-bold text-ultramar">
                  Proponer otro monto
                </button>
              )}
              <button type="button" disabled={pending} onClick={() => act(() => respondOffer(o.id, "rechazar"))} className="h-11 rounded-control px-4 font-bold text-ultramar underline underline-offset-4">
                Rechazar
              </button>
            </>
          )}
          {!seller && o.status === "contraoferta" && o.counter_amount !== null && (
            <button type="button" disabled={pending} onClick={() => act(() => buyerOfferAction(o.id, "aceptar_contra"))} className="h-11 rounded-control bg-ultramar px-4 font-bold text-blanco disabled:opacity-60">
              Aceptar {formatCLP(offerTotal(o.counter_amount).total)} en total
            </button>
          )}
          {!seller && (o.status === "pendiente" || o.status === "contraoferta") && (
            <button type="button" disabled={pending} onClick={() => act(() => buyerOfferAction(o.id, "retirar"))} className="h-11 rounded-control border-2 border-ultramar px-4 font-bold text-ultramar disabled:opacity-60">
              Retirar oferta
            </button>
          )}
          {!seller && o.status === "aceptada" && (
            <>
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  act(
                    // The agreed amount becomes an order: reserved, charged and held like any purchase.
                    async () => {
                      const r = await payOrder({ listingId: o.listing_id, offerId: o.id });
                      return r.ok ? { ok: true as const } : { ok: false as const, error: r.error };
                    },
                    () => {
                      reloadOrders();
                      setPaidHere(true);
                    },
                  )
                }
                className="h-11 rounded-control bg-ultramar px-4 font-bold text-blanco disabled:opacity-60"
              >
                {pending ? "Procesando pago…" : `Pagar ${formatCLP(offerTotal(o.amount).total)}`}
              </button>
              <p className="self-center text-sm text-tinta-suave">Pago de prueba: todavía no se cobra dinero real.</p>
            </>
          )}
        </div>
      )}

      {seller && counterOpen && o.status === "pendiente" && (
        <form
          className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (counterValid) act(() => respondOffer(o.id, "contraofertar", counter), () => setCounterOpen(false));
          }}
        >
          <label htmlFor={`${id}-contra`} className="text-sm font-bold">
            Tu contraoferta (entre {formatCLP(o.amount + 1)} y {formatCLP(o.listing_price)})
            <input
              id={`${id}-contra`}
              inputMode="numeric"
              value={counterRaw}
              onChange={(e) => setCounterRaw(e.target.value)}
              className="mt-1 block h-12 w-full rounded-control border-2 border-linea bg-blanco px-4 text-base font-normal focus:border-ultramar focus:outline-none"
            />
          </label>
          <button type="submit" disabled={!counterValid || pending} className="h-12 rounded-control bg-ultramar px-5 font-bold text-blanco disabled:opacity-60">
            Enviar
          </button>
        </form>
      )}

      {!seller && (o.status === "pagada" || paidHere) && (
        <Link href="/mis-entradas" className="mt-4 inline-flex min-h-11 items-center gap-2 font-semibold text-ultramar underline underline-offset-4">
          <GreenCheck /> Ver en Mis entradas
        </Link>
      )}
    </article>
  );
}
