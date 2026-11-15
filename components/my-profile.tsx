"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { InstallHint } from "@/components/mobile/install-hint";
import { GreenCheck } from "@/components/trust";
import { RealAccountHeader, RealListings, SignInPrompt } from "@/components/account-panel";
import { DirectDealsSection } from "@/components/direct-deal";
import { MySales } from "@/components/my-sales";
import { NotificationsPanel } from "@/components/notifications";
import { RealOffers } from "@/components/real-offers";
import { signOut, useAccount, type AccountView } from "@/lib/account";
import { isSupabaseConfigured } from "@/lib/config";
import { accountStore, ownListingsStore, type OwnListing } from "@/lib/local-store";
import { acceptCounter, offerGroup, offerTotal, withdraw, type Offer, type OfferStatus } from "@/lib/domain/offers";
import { buy } from "@/lib/purchases-store";
import { MyWaitlist } from "@/components/waitlist";
import { Wallet } from "@/components/wallet";
import { formatCLP } from "@/lib/domain/pricing";
import { normalizeChileanMobile } from "@/lib/domain/phone";
import { payAcceptedOffer, updateOffer, useOffers } from "@/lib/offers-store";


type Tab = "pendientes" | "aceptadas" | "cerradas";

const statusCopy: Record<OfferStatus, { label: string; cls: string }> = {
  pendiente: { label: "Esperando al vendedor", cls: "bg-celeste-fondo text-ultramar" },
  contraoferta: { label: "Te propusieron otro monto", cls: "bg-rosa text-ultramar" },
  aceptada: { label: "Aceptada", cls: "bg-verde-fondo text-verde" },
  rechazada: { label: "Rechazada", cls: "bg-hielo text-tinta-suave" },
  vencida: { label: "Vencida", cls: "bg-hielo text-tinta-suave" },
  retirada: { label: "Retirada por ti", cls: "bg-hielo text-tinta-suave" },
  pagada: { label: "Pagada", cls: "bg-verde-fondo text-verde" },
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
  const account = useAccount();
  const own = ownListingsStore.use();
  const id = useId();
  const real = isSupabaseConfigured();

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
          {account === undefined ? (
            <div className="h-40" aria-busy="true" />
          ) : account?.mode === "real" ? (
            <RealAccountHeader account={account} />
          ) : account ? (
            <AccountHeader account={account} />
          ) : real ? (
            <SignInPrompt />
          ) : (
            <CreateAccount />
          )}
          <InstallHint />
        </div>
      </section>

      {account?.mode === "real" && <NotificationsPanel />}

      <Wallet />

      {account?.mode === "real" && <MySales />}

      <section className="calma" aria-labelledby={`${id}-publicaciones`}>
        <div className="mx-auto max-w-3xl px-4 pt-10 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 id={`${id}-publicaciones`} className="display text-2xl text-ultramar sm:text-3xl">
              Mis publicaciones
            </h2>
            <Link href="/vender" className="inline-grid h-11 place-items-center rounded-control bg-ultramar px-4 font-bold text-blanco">
              Publicar una entrada
            </Link>
          </div>
          {account?.mode === "real" ? (
            <RealListings />
          ) : own.length === 0 ? (
            <p className="mt-5 rounded-control bg-blanco p-5">¿Tienes una entrada que no vas a usar? Publícala en menos de 2 minutos y cobra cuando el comprador entre.</p>
          ) : (
            <ul className="mt-5 grid gap-3">
              {own.map((l) => (
                <OwnListingCard key={l.id} listing={l} />
              ))}
            </ul>
          )}
        </div>
      </section>

      <MyWaitlist />

      {account?.mode === "real" && <DirectDealsSection />}
      {account?.mode === "real" && <RealOffers />}

      {(account?.mode !== "real" || offers.length > 0) && (
      <section className="calma" aria-labelledby={`${id}-ofertas`}>
        <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
          <h2 id={`${id}-ofertas`} className="display text-2xl text-ultramar sm:text-3xl">
            {account?.mode === "real" ? "Ofertas en entradas de ejemplo" : "Mis ofertas"}
          </h2>
          <p className="mt-1 text-sm text-tinta-suave">En esta demo, el vendedor responde solo a los pocos segundos.</p>

          <div role="tablist" aria-label="Estado de tus ofertas" className="mt-5 inline-flex rounded-full bg-ultramar p-1 max-sm:flex max-sm:w-full">
            {tabs.map(([key, label]) => (
              <button
                key={key}
                role="tab"
                type="button"
                id={`${id}-tab-${key}`}
                aria-selected={tab === key}
                aria-controls={`${id}-panel`}
                onClick={() => setTab(key)}
                className={`min-h-11 whitespace-nowrap rounded-full px-3.5 text-sm font-bold max-sm:flex-1 max-sm:px-1.5 max-sm:text-[0.8125rem] sm:px-5 ${tab === key ? "bg-blanco text-ultramar" : "text-blanco hover:bg-white/10"}`}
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
      )}
    </>
  );
}

function EmptyState({ tab }: { tab: Tab }) {
  const copy: Record<Tab, string> = {
    pendientes: "No tienes ofertas esperando respuesta. En cualquier entrada, toca Ofrecer y escribe tu monto.",
    aceptadas: "Cuando un vendedor acepte tu oferta, aparecerá aquí para que la pagues. Las que pagues quedan en Mis entradas.",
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
  const account = useAccount();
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
            {account ? (
              <button
                type="button"
                onClick={() =>
                  payAcceptedOffer(offer.id, Date.now(), (o) =>
                    buy({
                      listingId: o.listingId,
                      eventSlug: o.eventSlug,
                      eventName: o.eventName,
                      ticketType: o.ticketType,
                      sellerName: o.sellerName,
                      price: o.amount,
                      holder: account.name,
                    }),
                  )
                }
                className="h-11 rounded-control bg-ultramar px-4 font-bold text-blanco"
                aria-describedby={`${offer.id}-nota`}
              >
                Pagar {formatCLP(b.total)}
              </button>
            ) : (
              <a href="#contenido" className="inline-grid h-11 place-items-center rounded-control bg-ultramar px-4 font-bold text-blanco">
                Crea tu cuenta para pagar
              </a>
            )}
            <p id={`${offer.id}-nota`} className="self-center text-sm text-tinta-suave">
              Demostración: no se cobra nada.
            </p>
          </>
        )}
        {offer.status === "pagada" && (
          <Link href="/mis-entradas" className="inline-grid h-11 place-items-center rounded-control bg-ultramar px-4 font-bold text-blanco">
            Ver en Mis entradas
          </Link>
        )}
      </div>
    </article>
  );
}

function CreateAccount() {
  const id = useId();
  const [error, setError] = useState("");
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = String(f.get("nombre") ?? "").trim();
    const email = String(f.get("correo") ?? "").trim();
    const phone = normalizeChileanMobile(String(f.get("telefono") ?? ""));
    if (name.length < 2) return setError("Escribe tu nombre.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return setError("Revisa tu correo: falta algo.");
    if (!phone) return setError("Escribe tu celular chileno, por ejemplo +56 9 1234 5678.");
    accountStore.write({ name, email, phone, createdAt: 0 });
  };
  const field = "mt-1 h-12 w-full rounded-control bg-blanco px-4 text-tinta";
  return (
    <div>
      <h1 className="display text-[2rem] sm:text-5xl">Crea tu cuenta</h1>
      <p className="mt-2 text-bruma">La necesitas para comprar, ofertar y publicar entradas.</p>
      <form onSubmit={submit} noValidate className="mt-6 grid gap-4 sm:grid-cols-2">
        <label className="font-semibold sm:col-span-2" htmlFor={`${id}-n`}>
          Nombre
          <input id={`${id}-n`} name="nombre" autoComplete="name" className={field} />
        </label>
        <label className="font-semibold" htmlFor={`${id}-c`}>
          Correo
          <input id={`${id}-c`} name="correo" type="email" autoComplete="email" className={field} />
        </label>
        <label className="font-semibold" htmlFor={`${id}-t`}>
          Celular
          <input id={`${id}-t`} name="telefono" type="tel" autoComplete="tel" placeholder="+56 9 1234 5678" className={field} />
        </label>
        {error && (
          <p role="alert" className="rounded-control bg-rosa-suave px-4 py-2 font-semibold text-tinta sm:col-span-2">
            {error}
          </p>
        )}
        <button type="submit" className="h-12 rounded-control bg-rosa font-bold text-ultramar sm:col-span-2">
          Crear cuenta
        </button>
        <p className="text-sm text-bruma sm:col-span-2">
          Tus datos nunca se muestran a otros usuarios. En esta demo quedan guardados solo en este navegador.
        </p>
      </form>
    </div>
  );
}

function AccountHeader({ account }: { account: AccountView }) {
  const checks = [
    { label: "Correo", state: "Te enviamos un enlace para confirmarlo" },
    { label: "Celular", state: "Por verificar con un código SMS" },
    { label: "Identidad", state: "Necesaria para publicar entradas" },
  ];
  return (
    <>
      <div className="flex items-center gap-4">
        <span aria-hidden="true" className="display grid size-16 shrink-0 place-items-center rounded-full bg-rosa text-3xl text-ultramar">
          {account.name.slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0">
          <h1 className="display text-[2rem] sm:text-5xl">{account.name}</h1>
          <p className="truncate text-bruma">{account.email}</p>
        </div>
      </div>
      <ul className="mt-6 grid gap-2 sm:grid-cols-3" aria-label="Verificación de tu cuenta">
        {checks.map((c) => (
          <li key={c.label} className="flex items-start gap-2 rounded-control border border-white/20 px-3 py-2.5 text-sm">
            <span aria-hidden="true" className="mt-0.5 size-4 shrink-0 rounded-full border-2 border-white/50" />
            <span>
              <span className="font-semibold">{c.label}</span>
              <span className="block text-bruma">{c.state}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 flex items-center gap-2 text-sm text-bruma">
        <GreenCheck bright /> Cuando verifiques tu identidad, aparecerá este check junto a tu nombre.
      </p>
      <button type="button" onClick={() => void signOut()} className="mt-4 text-sm font-semibold underline underline-offset-4">
        Cerrar sesión
      </button>
    </>
  );
}

function OwnListingCard({ listing }: { listing: OwnListing }) {
  // Listings saved before M2 carry no status: they were shown as published.
  const status = listing.status ?? "publicada";
  return (
    <li className="rounded-control bg-blanco p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-bold">{listing.eventName}</p>
          <p className="text-sm text-tinta-suave">
            {listing.ticketType}, a {formatCLP(listing.price)}
          </p>
        </div>
        {status === "publicada" ? (
          <span className="flex items-center gap-1.5 rounded-full bg-verde-fondo px-2.5 py-1 text-xs font-bold text-verde">
            <GreenCheck size={14} /> Verificada y publicada
          </span>
        ) : status === "revision" ? (
          <span className="rounded-full bg-celeste-fondo px-2.5 py-1 text-xs font-bold text-ultramar">En revisión</span>
        ) : status === "retirada" ? (
          <span className="rounded-full bg-hielo px-2.5 py-1 text-xs font-bold text-tinta-suave">Retirada</span>
        ) : (
          <span className="rounded-full bg-rosa-suave px-2.5 py-1 text-xs font-bold text-tinta">No publicada</span>
        )}
      </div>
      {status !== "publicada" && listing.reasons?.[0] && <p className="mt-2 text-sm text-tinta-suave">{listing.reasons[0]}</p>}
      {status === "revision" && (
        <p className="mt-2 text-sm">
          En la demo puedes hacer de revisor:{" "}
          <Link href="/admin/revision" className="font-semibold text-ultramar underline underline-offset-4">
            abrir la cola de revisión
          </Link>
          .
        </p>
      )}
    </li>
  );
}
