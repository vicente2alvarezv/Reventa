"use client";

import Link from "next/link";
import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { GreenCheck } from "@/components/trust";
import { acceptCounter, offerGroup, offerTotal, withdraw, type Offer, type OfferStatus } from "@/lib/domain/offers";
import { formatCLP } from "@/lib/domain/pricing";
import { updateOffer, useOffers } from "@/lib/offers-store";

const NAME_KEY = "pase.perfil.nombre";

const nameListeners = new Set<() => void>();
function subscribeName(cb: () => void) {
  nameListeners.add(cb);
  return () => nameListeners.delete(cb);
}
function readName(): string {
  try {
    return window.localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}
function writeName(v: string) {
  try {
    window.localStorage.setItem(NAME_KEY, v);
  } catch {
    /* storage unavailable */
  }
  nameListeners.forEach((l) => l());
}

type Tab = "pendientes" | "aceptadas" | "cerradas";

const statusCopy: Record<OfferStatus, { label: string; cls: string }> = {
  pendiente: { label: "Esperando al vendedor", cls: "bg-celeste-fondo text-ultramar" },
  contraoferta: { label: "Te propusieron otro monto", cls: "bg-rosa text-ultramar" },
  aceptada: { label: "Aceptada", cls: "bg-verde-fondo text-verde" },
  rechazada: { label: "Rechazada", cls: "bg-hielo text-tinta-suave" },
  vencida: { label: "Vencida", cls: "bg-hielo text-tinta-suave" },
  retirada: { label: "Retirada por ti", cls: "bg-hielo text-tinta-suave" },
};

function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return now;
}

function timeLeft(ms: number) {
  if (ms <= 0) return "0 min";
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  if (m >= 60) return `${Math.floor(m / 60)} h ${m % 60} min`;
  return m > 0 ? `${m} min ${s.toString().padStart(2, "0")} s` : `${s} s`;
}

export function MyProfile() {
  const offers = useOffers();
  const [tab, setTab] = useState<Tab>("pendientes");
  const name = useSyncExternalStore(subscribeName, readName, () => "");
  const [editing, setEditing] = useState(false);
  const id = useId();

  const groups: Record<Tab, Offer[]> = { pendientes: [], aceptadas: [], cerradas: [] };
  for (const o of offers) groups[offerGroup(o.status)].push(o);
  const tabs: [Tab, string][] = [
    ["pendientes", "Pendientes"],
    ["aceptadas", "Aceptadas"],
    ["cerradas", "Cerradas"],
  ];

  return (
    <>
      <section className="noche">
        <div className="mx-auto max-w-3xl px-4 pb-10 pt-8 sm:px-6 sm:pt-12">
          <div className="flex items-center gap-4">
            <span aria-hidden="true" className="display grid size-16 shrink-0 place-items-center rounded-full bg-rosa text-3xl text-ultramar">
              {(name || "T").slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              {editing ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setEditing(false);
                  }}
                  className="flex gap-2"
                >
                  <label htmlFor={`${id}-nombre`} className="sr-only">
                    Tu nombre
                  </label>
                  <input
                    id={`${id}-nombre`}
                    autoFocus
                    value={name}
                    maxLength={40}
                    onChange={(e) => writeName(e.target.value)}
                    placeholder="Tu nombre"
                    className="h-12 min-w-0 flex-1 rounded-control bg-blanco px-4 text-tinta"
                  />
                  <button type="submit" className="h-12 rounded-control bg-rosa px-4 font-bold text-ultramar">
                    Guardar
                  </button>
                </form>
              ) : (
                <>
                  <h1 className="display text-[2rem] sm:text-5xl">{name || "Tu perfil"}</h1>
                  <button type="button" onClick={() => setEditing(true)} className="mt-1 text-sm font-semibold underline underline-offset-4">
                    {name ? "Cambiar nombre" : "Escribe tu nombre"}
                  </button>
                </>
              )}
            </div>
          </div>

          <ul className="mt-6 grid gap-2 sm:grid-cols-3" aria-label="Verificación de tu cuenta">
            {["Correo", "Teléfono", "Identidad"].map((v) => (
              <li key={v} className="flex items-center gap-2 rounded-control border border-white/20 px-3 py-2.5 text-sm">
                <span aria-hidden="true" className="size-4 rounded-full border-2 border-white/50" />
                <span>
                  <span className="font-semibold">{v}</span>
                  <span className="block text-bruma">Por verificar</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 flex items-center gap-2 text-sm text-bruma">
            <GreenCheck bright /> Cuando verifiques tu identidad, los vendedores verán este check junto a tu nombre.
          </p>
        </div>
      </section>

      <section className="calma" aria-labelledby={`${id}-ofertas`}>
        <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
          <h2 id={`${id}-ofertas`} className="display text-2xl text-ultramar sm:text-3xl">
            Mis ofertas
          </h2>
          <p className="mt-1 text-sm text-tinta-suave">En esta demo, el vendedor responde solo a los pocos segundos.</p>

          <div role="tablist" aria-label="Estado de tus ofertas" className="mt-5 inline-flex rounded-full bg-ultramar p-1">
            {tabs.map(([key, label]) => (
              <button
                key={key}
                role="tab"
                type="button"
                id={`${id}-tab-${key}`}
                aria-selected={tab === key}
                aria-controls={`${id}-panel`}
                onClick={() => setTab(key)}
                className={`min-h-11 whitespace-nowrap rounded-full px-3.5 text-sm font-bold sm:px-5 ${tab === key ? "bg-blanco text-ultramar" : "text-blanco hover:bg-white/10"}`}
              >
                {label} ({groups[key].length})
              </button>
            ))}
          </div>

          <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${tab}`} className="mt-6">
            {groups[tab].length === 0 ? (
              <EmptyState tab={tab} />
            ) : (
              <ul className="grid gap-3">
                {groups[tab].map((o) => (
                  <li key={o.id}>
                    <OfferCard offer={o} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>
    </>
  );
}

function EmptyState({ tab }: { tab: Tab }) {
  const copy: Record<Tab, string> = {
    pendientes: "No tienes ofertas esperando respuesta. En cualquier entrada, toca Ofrecer y escribe tu monto.",
    aceptadas: "Cuando un vendedor acepte tu oferta, aparecerá aquí para que la pagues.",
    cerradas: "Aquí quedan las ofertas rechazadas, vencidas o que retiraste.",
  };
  return (
    <div className="rounded-control bg-blanco p-5">
      <p>{copy[tab]}</p>
      {tab === "pendientes" && (
        <Link href="/" className="mt-4 inline-grid h-12 place-items-center rounded-control bg-ultramar px-5 font-bold text-blanco">
          Ver eventos
        </Link>
      )}
    </div>
  );
}

function OfferCard({ offer }: { offer: Offer }) {
  const now = useNow();
  const b = offerTotal(offer.amount);
  const st = statusCopy[offer.status];
  const left = offer.expiresAt - now;

  return (
    <article className="rounded-control bg-blanco p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/evento/${offer.eventSlug}`} className="font-bold underline-offset-4 hover:underline">
            {offer.eventName}
          </Link>
          <p className="text-sm text-tinta-suave">
            {offer.ticketType}, vende {offer.sellerName}
            <br />
            Publicada en {formatCLP(offer.listingPrice)}
          </p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${st.cls}`}>{st.label}</span>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div>
          <dt className="text-sm text-tinta-suave">{offer.status === "aceptada" ? "Monto acordado" : "Tu oferta"}</dt>
          <dd className="display-condensada text-2xl">{formatCLP(offer.amount)}</dd>
        </div>
        <div>
          <dt className="text-sm text-tinta-suave">Total con tarifa</dt>
          <dd className="display-condensada text-2xl text-ultramar">{formatCLP(b.total)}</dd>
        </div>
        {offer.status === "contraoferta" && offer.counterAmount !== undefined && (
          <div>
            <dt className="text-sm text-tinta-suave">Te proponen</dt>
            <dd className="display-condensada text-2xl">{formatCLP(offer.counterAmount)}</dd>
          </div>
        )}
      </dl>

      {(offer.status === "pendiente" || offer.status === "contraoferta" || offer.status === "aceptada") && (
        <p className="mt-3 text-sm text-tinta-suave" aria-live="off">
          {offer.status === "pendiente" && `El vendedor tiene ${timeLeft(left)} para responder.`}
          {offer.status === "contraoferta" && `Tienes ${timeLeft(left)} para responder.`}
          {offer.status === "aceptada" && `Tienes ${timeLeft(left)} para pagar. Después la entrada vuelve a estar disponible.`}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {offer.status === "contraoferta" && offer.counterAmount !== undefined && (
          <button
            type="button"
            onClick={() => updateOffer(offer.id, (o) => acceptCounter(o, now))}
            className="h-11 rounded-control bg-ultramar px-4 font-bold text-blanco"
          >
            Aceptar {formatCLP(offerTotal(offer.counterAmount).total)} en total
          </button>
        )}
        {(offer.status === "pendiente" || offer.status === "contraoferta") && (
          <button
            type="button"
            onClick={() => updateOffer(offer.id, (o) => withdraw(o, now))}
            className="h-11 rounded-control border-2 border-ultramar px-4 font-bold text-ultramar"
          >
            Retirar oferta
          </button>
        )}
        {offer.status === "aceptada" && (
          <>
            <button type="button" disabled className="h-11 rounded-control bg-ultramar px-4 font-bold text-blanco opacity-60" aria-describedby={`${offer.id}-nota`}>
              Pagar {formatCLP(b.total)}
            </button>
            <p id={`${offer.id}-nota`} className="self-center text-sm text-tinta-suave">
              En esta demo todavía no se puede pagar.
            </p>
          </>
        )}
      </div>
    </article>
  );
}
