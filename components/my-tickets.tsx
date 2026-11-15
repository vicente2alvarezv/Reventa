"use client";

import Link from "next/link";
import { useEffect, useId, useState, useTransition } from "react";
import { Logo } from "@/components/logo";
import { OfflineReady } from "@/components/offline-ready";
import { OrderExtras } from "@/components/order-extras";
import { QrCode } from "@/components/qr-code";
import { GreenCheck } from "@/components/trust";
import { useAccount } from "@/lib/account";
import { canDispute, orderGroup, type OrderGroup, type OrderView } from "@/lib/domain/orders";
import { formatCLP } from "@/lib/domain/pricing";
import type { NewPurchase } from "@/lib/domain/purchases";
import { longDate, shortDate, timeOf } from "@/lib/format";
import { payOrder } from "@/app/comprar/actions";
import { openDispute, reloadOrders, useOrders } from "@/lib/orders";
import { seedExamples } from "@/lib/purchases-store";
import { useClock } from "@/lib/use-clock";

export interface EventInfo {
  startsAt: string;
  venue: string;
  city: string;
}

const tabs: [OrderGroup, string][] = [
  ["activas", "Listas para usar"],
  ["proceso", "En proceso"],
  ["reembolsadas", "Reembolsadas"],
  ["pasadas", "Pasadas"],
];

const empty: Record<OrderGroup, string> = {
  activas: "Cuando compres una entrada y quede a tu nombre, aparecerá aquí lista para usar.",
  proceso: "No tienes compras en proceso.",
  reembolsadas: "Ninguna compra reembolsada. Si una entrada no se puede entregar o no te sirve para entrar, aquí verás el motivo y tu reembolso.",
  pasadas: "Aquí quedan las entradas de eventos que ya pasaron.",
};

export function MyTickets({ events, examples }: { events: Record<string, EventInfo>; examples: NewPurchase[] }) {
  const account = useAccount();
  const { orders, ready } = useOrders((slug) => events[slug]?.startsAt);
  const [tab, setTab] = useState<OrderGroup>("activas");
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

  const groups: Record<OrderGroup, OrderView[]> = { activas: [], proceso: [], reembolsadas: [], pasadas: [] };
  for (const o of orders) {
    if (o.role !== "comprador") continue;
    const g = orderGroup(o, now);
    if (g) groups[g].push(o);
  }
  const hasDemo = orders.some((o) => o.source === "demo");

  return (
    <div className="noche-profunda min-h-[70vh]">
      <div className="mx-auto max-w-5xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
        <h1 className="display text-[2.25rem] sm:text-5xl">Mis entradas</h1>
        <p className="mt-2 max-w-[38rem] text-[#a9aed6]">
          Cada entrada queda a tu nombre y tu pago sigue retenido hasta después del evento. Si algo falla, lo reportas aquí mismo y te devolvemos el total.
        </p>

        <OfflineReady />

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

        <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${tab}`} aria-busy={!ready} className="mt-8">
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
              {groups[tab].map((o) => (
                <li key={o.id}>
                  <TicketCard order={o} event={events[o.eventSlug]} now={now} />
                </li>
              ))}
            </ul>
          )}
        </div>

        <p className="mt-10 text-sm text-[#a9aed6]">
          {hasDemo && "Las entradas marcadas «Ejemplo» o compradas a vendedores de ejemplo son de demostración: sus QR no sirven para entrar. "}
          <Link href="/mi-perfil#billetera" className="font-semibold text-white underline underline-offset-4">
            Ver mi billetera
          </Link>
        </p>
      </div>
    </div>
  );
}

function Meta({ order, event }: { order: OrderView; event?: EventInfo }) {
  const startsAt = order.startsAt ?? event?.startsAt;
  const venue = order.venue ?? event?.venue;
  return (
    <div className="flex flex-col gap-0.5">
      <p className="text-[1.6rem] font-extrabold leading-[1.05] tracking-[-0.025em] text-balance">{order.eventName}</p>
      {startsAt && (
        <p className="text-sm text-white/85">
          <span className="first-letter:uppercase">{shortDate(startsAt)}</span> · {timeOf(startsAt)} h{venue ? ` · ${venue}` : ""}
        </p>
      )}
    </div>
  );
}

function Fields({ order }: { order: OrderView }) {
  return (
    <dl className="grid grid-cols-2 gap-3">
      <div>
        <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-white/80">Titular</dt>
        <dd className="font-bold">{order.holder || "Tú"}</dd>
      </div>
      <div>
        <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-white/80">Tipo</dt>
        <dd className="font-bold">{order.ticketType}</dd>
      </div>
    </dl>
  );
}

function ExampleTag() {
  return <span className="rounded-full border border-white/40 px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.08em]">Ejemplo</span>;
}

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="flex items-center gap-1.5 rounded-full bg-white/16 px-2.5 py-1 text-xs font-bold">{children}</span>;
}

function Step({ state, children }: { state: "done" | "now" | "next"; children: React.ReactNode }) {
  return (
    <li className={`flex items-center gap-2.5 ${state === "next" ? "text-white/80" : ""}`}>
      {state === "done" && <GreenCheck bright />}
      {state === "now" && <span aria-hidden="true" className="size-4 shrink-0 animate-spin rounded-full border-2 border-white/30 border-t-white" />}
      {state === "next" && <span aria-hidden="true" className="size-4 shrink-0 rounded-full border-2 border-white/40" />}
      <span>{children}</span>
    </li>
  );
}

function TicketCard({ order: o, event, now }: { order: OrderView; event?: EventInfo; now: number }) {
  if (o.state === "refunded") return <RefundedCard order={o} event={event} />;
  const past = orderGroup(o, now) === "pasadas";
  const ready = o.state === "reissued" || o.state === "transferred" || o.state === "checked_in" || o.state === "released";
  const startsAt = o.startsAt ?? event?.startsAt;
  return (
    <article aria-label={`Entrada para ${o.eventName}`} className="metal rounded-[26px] p-5 shadow-[0_0_0_1px_rgb(255_255_255/0.14)_inset,0_22px_50px_rgb(106_36_144/0.45)]">
      <div className="flex items-center justify-between gap-2">
        <Logo id={`marca-entrada-${o.id}`} className="text-[0.95rem]" />
        {o.state === "disputed" ? (
          <Chip>En revisión</Chip>
        ) : o.state === "pending_payment" ? (
          <Chip>Esperando el pago</Chip>
        ) : ready ? (
          <Chip>
            <GreenCheck size={14} bright /> {past ? "Usada" : o.code ? "Reemitida a tu nombre" : "Transferida a tu cuenta"}
          </Chip>
        ) : (
          <Chip>{o.allied ? "Reemitiendo…" : "Esperando al vendedor"}</Chip>
        )}
      </div>

      <div className="mt-4">
        {o.example && (
          <div className="mb-2">
            <ExampleTag />
          </div>
        )}
        <Meta order={o} event={event} />
      </div>

      {o.state === "disputed" ? (
        <div className="mt-5 rounded-[18px] bg-black/20 p-4 text-sm">
          <p className="font-bold">Estamos revisando tu reclamo</p>
          <p className="mt-1 text-white/90">Tu plata sigue retenida: al vendedor no se le paga mientras lo revisamos.</p>
          {o.dispute && <p className="mt-2 border-t border-white/20 pt-2 text-white/85">Tu reporte: «{o.dispute.reason}»</p>}
        </div>
      ) : o.state === "pending_payment" ? (
        <div className="mt-5 rounded-[18px] bg-black/20 p-4 text-sm">
          <p>La entrada está reservada para ti por 10 minutos. Si no pagas, vuelve a estar a la venta.</p>
          <PendingPay order={o} />
        </div>
      ) : ready && o.code ? (
        <div className={`mx-auto mt-5 w-fit rounded-[18px] bg-white p-3 ${past ? "opacity-50" : ""}`}>
          <QrCode value={`REVENT ${o.source === "demo" ? "DEMO" : "PRUEBA"} ${o.code} - no valida para ingresar`} label={`Código QR de tu entrada, código ${o.code}`} />
          <p className="mt-1 text-center font-mono text-sm font-bold tracking-[0.12em] text-[#0e0f2e]">{o.code}</p>
        </div>
      ) : ready ? (
        <div className="mt-5 rounded-[18px] bg-black/20 p-4 text-sm">
          <p className="font-bold">{o.counterpart} te transfirió la entrada</p>
          <p className="mt-1 text-white/90">Está en tu cuenta de la ticketera del evento: ábrela ahí para ver el código con el que entras.</p>
        </div>
      ) : (
        <ol className="mt-5 grid gap-3 rounded-[18px] bg-black/20 p-4 text-sm" aria-label="Avance de tu compra">
          <Step state="done">Pagaste {formatCLP(o.total)}: tu dinero quedó retenido</Step>
          {o.allied ? (
            <>
              <Step state="now">La productora está reemitiendo la entrada a tu nombre</Step>
              <Step state="next">Recibirás un QR nuevo y el original quedará anulado</Step>
            </>
          ) : (
            <>
              <Step state="now">{o.counterpart} tiene que transferirte la entrada desde la ticketera</Step>
              <Step state="next">Te avisamos apenas la marque como transferida</Step>
            </>
          )}
        </ol>
      )}

      <div className="mt-5">
        <Fields order={o} />
      </div>

      <p className="mt-4 border-t border-white/20 pt-3 text-sm text-white/90">
        {ready && !past && (o.code ? "El QR original quedó anulado. Tu pago sigue retenido hasta después del evento." : "Tu pago sigue retenido hasta 24 horas después del evento.")}
        {ready && past && (o.state === "released" ? `Evento terminado. Se le pagó a ${o.counterpart}.` : "Evento terminado. El pago se libera 24 horas después.")}
        {!ready && `Vende ${o.counterpart}. Total ${o.state === "pending_payment" ? "a pagar" : "pagado"} ${formatCLP(o.total)}.`}
      </p>
      {startsAt && ready && !past && (
        <p className="sr-only">
          Fecha: {longDate(startsAt)}, {timeOf(startsAt)} horas.
        </p>
      )}

      {canDispute(o) && <DisputeForm order={o} />}
      <OrderExtras order={o} tone="dark" />
    </article>
  );
}

/** Finishes an order that was created but not paid (the listing is reserved, so its page is gone). */
function PendingPay({ order }: { order: OrderView }) {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await payOrder({ listingId: order.listingId });
            if (!r.ok) setError(r.error);
            reloadOrders();
          })
        }
        className="cromo mt-3 h-11 rounded-full px-5 font-bold disabled:opacity-70"
      >
        {pending ? "Procesando pago…" : `Pagar ${formatCLP(order.total)}`}
      </button>
      {error && (
        <p role="alert" className="mt-2 font-semibold text-[#ffc2d4]">
          {error}
        </p>
      )}
    </>
  );
}

function DisputeForm({ order }: { order: OrderView }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">
        Tengo un problema con esta entrada
      </button>
    );
  }
  return (
    <form
      className="mt-4 rounded-[18px] bg-black/25 p-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await openDispute(order, reason);
          if (!r.ok) setError(r.error);
        });
      }}
    >
      <label htmlFor={`${id}-motivo`} className="text-sm font-bold">
        ¿Qué pasó?
      </label>
      <p id={`${id}-ayuda`} className="mt-0.5 text-sm text-white/85">
        Por ejemplo: no me llegó la entrada, el código no funcionó en la puerta. Tu plata queda retenida mientras lo revisamos.
      </p>
      <textarea
        id={`${id}-motivo`}
        aria-describedby={`${id}-ayuda`}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        rows={3}
        maxLength={1000}
        className="mt-2 block w-full rounded-[12px] border border-white/30 bg-white px-3 py-2 text-base text-[#0e0f2e]"
      />
      {error && (
        <p role="alert" className="mt-2 rounded-[10px] bg-[#4a1630] px-3 py-2 text-sm font-semibold text-[#ffc2d4]">
          {error}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="submit" disabled={pending} className="cromo h-11 rounded-full px-5 font-bold disabled:opacity-70">
          {pending ? "Enviando…" : "Reportar el problema"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="h-11 rounded-full border border-white/40 px-5 font-bold">
          Cancelar
        </button>
      </div>
    </form>
  );
}

function RefundedCard({ order: o, event }: { order: OrderView; event?: EventInfo }) {
  return (
    <article aria-label={`Compra reembolsada para ${o.eventName}`} className="rounded-[26px] border border-white/14 bg-metal-tarjeta p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-[#4a1630] px-2.5 py-1 text-xs font-bold text-[#ffc2d4]">{o.dispute ? "Reclamo resuelto · reembolsada" : "Rechazada · reembolsada"}</span>
        {o.example && <ExampleTag />}
      </div>
      <div className="mt-4">
        <Meta order={o} event={event} />
      </div>
      {o.reason && <p className="mt-4 text-sm text-[#d5d8ee]">{o.reason}</p>}
      <div className="mt-4 flex items-center gap-2.5 rounded-[16px] bg-[#0f2a1f] p-3.5 text-sm">
        <GreenCheck bright />
        <span>
          Te devolvimos <strong>{formatCLP(o.total)}</strong>
          {o.source === "demo" ? " a tu billetera" : " al medio con que pagaste"}. A {o.counterpart} no se le pagó nada.
        </span>
      </div>
      <div className="mt-5">
        <Fields order={o} />
      </div>
    </article>
  );
}
