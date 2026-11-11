"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { GreenCheck } from "@/components/trust";
import { Logo } from "@/components/logo";
import { QrCode } from "@/components/qr-code";
import { accountStore } from "@/lib/local-store";
import { formatCLP } from "@/lib/domain/pricing";
import { purchaseGroup, type NewPurchase, type Purchase, type PurchaseGroup } from "@/lib/domain/purchases";
import { seedExamples, usePurchases } from "@/lib/purchases-store";
import { longDate, shortDate, timeOf } from "@/lib/format";
import { useClock } from "@/lib/use-clock";

export interface EventInfo {
  startsAt: string;
  venue: string;
  city: string;
}

const tabs: [PurchaseGroup, string][] = [
  ["activas", "Listas para usar"],
  ["proceso", "En proceso"],
  ["rechazadas", "Rechazadas"],
  ["pasadas", "Pasadas"],
];

const empty: Record<PurchaseGroup, string> = {
  activas: "Cuando compres una entrada y la productora la reemita a tu nombre, aparecerá aquí con su QR nuevo.",
  proceso: "No tienes compras esperando reemisión.",
  rechazadas: "Ninguna compra rechazada. Si una entrada no se puede reemitir, aquí verás el motivo y tu reembolso.",
  pasadas: "Aquí quedan las entradas de eventos que ya pasaron.",
};

export function MyTickets({ events, examples }: { events: Record<string, EventInfo>; examples: NewPurchase[] }) {
  const purchases = usePurchases();
  const account = accountStore.use();
  const [tab, setTab] = useState<PurchaseGroup>("activas");
  const now = useClock();
  const id = useId();

  useEffect(() => {
    // One ready, one finishing re-issue, one refunded: every state is visible in the demo.
    const upcoming = examples.filter((e) => Date.parse(events[e.eventSlug]?.startsAt ?? "") > Date.now()).slice(0, 3);
    seedExamples(
      upcoming.map((e, i) => ({ ...e, outcome: i === 2 ? "falla" : "ok" })),
      account?.name ?? "Tu nombre",
    );
  }, [examples, events, account?.name]);

  const groups: Record<PurchaseGroup, Purchase[]> = { activas: [], proceso: [], rechazadas: [], pasadas: [] };
  for (const p of purchases) groups[purchaseGroup(p, now, events[p.eventSlug]?.startsAt)].push(p);

  return (
    <div className="noche-profunda min-h-[70vh]">
      <div className="mx-auto max-w-5xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
        <h1 className="display text-[2.25rem] sm:text-5xl">Mis entradas</h1>
        <p className="mt-2 max-w-[38rem] text-[#a9aed6]">
          Cada entrada se reemite a tu nombre con un QR nuevo y el original queda anulado. Tu pago sigue retenido hasta que entras.
        </p>

        <div role="tablist" aria-label="Estado de tus entradas" className="carril -mx-4 mt-6 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          {tabs.map(([key, label]) => (
            <button
              key={key}
              role="tab"
              type="button"
              id={`${id}-tab-${key}`}
              aria-selected={tab === key}
              aria-controls={`${id}-panel`}
              onClick={() => setTab(key)}
              className={`min-h-11 shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-bold transition-colors ${
                tab === key ? "cromo" : "border border-white/20 text-[#e6e8f5] hover:border-white/50"
              }`}
            >
              {label} ({groups[key].length})
            </button>
          ))}
        </div>

        <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${tab}`} className="mt-8">
          {groups[tab].length === 0 ? (
            <div className="max-w-xl rounded-[20px] border border-white/12 bg-metal-tarjeta p-5">
              <p>{empty[tab]}</p>
              {tab === "activas" && (
                <Link href="/buscar" className="cromo mt-4 inline-grid h-12 place-items-center rounded-full px-6 font-bold">
                  Buscar eventos
                </Link>
              )}
            </div>
          ) : (
            <ul className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
              {groups[tab].map((p) => (
                <li key={p.id}>
                  <TicketCard purchase={p} event={events[p.eventSlug]} now={now} />
                </li>
              ))}
            </ul>
          )}
        </div>

        <p className="mt-10 text-sm text-[#a9aed6]">
          Los QR de esta demostración son reales pero no sirven para entrar a ningún evento.{" "}
          <Link href="/mi-perfil#billetera" className="font-semibold text-white underline underline-offset-4">
            Ver mi billetera
          </Link>
        </p>
      </div>
    </div>
  );
}

function Meta({ purchase, event }: { purchase: Purchase; event?: EventInfo }) {
  return (
    <div className="flex flex-col gap-0.5">
      <p className="text-[1.6rem] font-extrabold leading-[1.05] tracking-[-0.025em] text-balance">{purchase.eventName}</p>
      {event && (
        <p className="text-sm text-white/85">
          <span className="first-letter:uppercase">{shortDate(event.startsAt)}</span> · {timeOf(event.startsAt)} h · {event.venue}
        </p>
      )}
    </div>
  );
}

function Fields({ purchase }: { purchase: Purchase }) {
  return (
    <dl className="grid grid-cols-2 gap-3">
      <div>
        <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-white/80">Titular</dt>
        <dd className="font-bold">{purchase.holder}</dd>
      </div>
      <div>
        <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-white/80">Tipo</dt>
        <dd className="font-bold">{purchase.ticketType}</dd>
      </div>
    </dl>
  );
}

function ExampleTag() {
  return <span className="rounded-full border border-white/40 px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.08em]">Ejemplo</span>;
}

function TicketCard({ purchase: p, event, now }: { purchase: Purchase; event?: EventInfo; now: number }) {
  if (p.status === "rechazada") return <RejectedCard purchase={p} event={event} />;
  const ready = p.status === "reemitida";
  const past = event ? purchaseGroup(p, now, event.startsAt) === "pasadas" : false;
  return (
    <article
      aria-label={`Entrada para ${p.eventName}`}
      className="metal rounded-[26px] p-5 shadow-[0_0_0_1px_rgb(255_255_255/0.14)_inset,0_22px_50px_rgb(106_36_144/0.45)]"
    >
      <div className="flex items-center justify-between gap-2">
        <Logo id={`marca-entrada-${p.id}`} className="text-[0.95rem]" />
        <div className="flex items-center gap-1.5">
          {ready ? (
            <span className="flex items-center gap-1.5 rounded-full bg-white/16 px-2.5 py-1 text-xs font-bold">
              <GreenCheck size={14} bright /> {past ? "Usada" : "Reemitida a tu nombre"}
            </span>
          ) : (
            <span className="rounded-full bg-white/16 px-2.5 py-1 text-xs font-bold">Reemitiendo…</span>
          )}
        </div>
      </div>

      <div className="mt-4">
        {p.example && (
          <div className="mb-2">
            <ExampleTag />
          </div>
        )}
        <Meta purchase={p} event={event} />
      </div>

      {ready ? (
        <div className={`mx-auto mt-5 w-fit rounded-[18px] bg-white p-3 ${past ? "opacity-50" : ""}`}>
          <QrCode value={`REVENT DEMO ${p.code} - no valida para ingresar`} label={`Código QR de tu entrada, código ${p.code}`} />
          <p className="mt-1 text-center font-mono text-sm font-bold tracking-[0.12em] text-[#0e0f2e]">{p.code}</p>
        </div>
      ) : (
        <ol className="mt-5 grid gap-3 rounded-[18px] bg-black/20 p-4 text-sm" aria-label="Avance de tu compra">
          <li className="flex items-center gap-2.5">
            <GreenCheck bright /> Pagaste {formatCLP(p.total)}: tu dinero quedó retenido
          </li>
          <li className="flex items-center gap-2.5">
            <span aria-hidden="true" className="size-4 shrink-0 animate-spin rounded-full border-2 border-white/30 border-t-white" />
            La productora está reemitiendo la entrada a tu nombre
          </li>
          <li className="flex items-center gap-2.5 text-white/80">
            <span aria-hidden="true" className="size-4 shrink-0 rounded-full border-2 border-white/40" />
            Recibirás un QR nuevo y el original quedará anulado
          </li>
        </ol>
      )}

      <div className="mt-5">
        <Fields purchase={p} />
      </div>

      <p className="mt-4 border-t border-white/20 pt-3 text-sm text-white/90">
        {ready && !past && "El QR original quedó anulado. Tu pago sigue retenido hasta que entres."}
        {ready && past && `Evento terminado. Se le pagó a ${p.sellerName}.`}
        {!ready && `Vende ${p.sellerName}. Total pagado ${formatCLP(p.total)}.`}
      </p>
      {event && ready && !past && (
        <p className="sr-only">
          Fecha: {longDate(event.startsAt)}, {timeOf(event.startsAt)} horas.
        </p>
      )}
    </article>
  );
}

function RejectedCard({ purchase: p, event }: { purchase: Purchase; event?: EventInfo }) {
  return (
    <article aria-label={`Compra rechazada para ${p.eventName}`} className="rounded-[26px] border border-white/14 bg-metal-tarjeta p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-[#4a1630] px-2.5 py-1 text-xs font-bold text-[#ffc2d4]">Rechazada · reembolsada</span>
        {p.example && <ExampleTag />}
      </div>
      <div className="mt-4">
        <Meta purchase={p} event={event} />
      </div>
      <p className="mt-4 text-sm text-[#d5d8ee]">{p.reason}</p>
      <div className="mt-4 flex items-center gap-2.5 rounded-[16px] bg-[#0f2a1f] p-3.5 text-sm">
        <GreenCheck bright />
        <span>
          Te devolvimos <strong>{formatCLP(p.total)}</strong> a tu billetera. A {p.sellerName} no se le pagó nada.
        </span>
      </div>
      <div className="mt-5">
        <Fields purchase={p} />
      </div>
    </article>
  );
}
