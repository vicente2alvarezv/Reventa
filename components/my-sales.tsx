"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { OrderExtras } from "@/components/order-extras";
import { saleLabel, type OrderView } from "@/lib/domain/orders";
import { formatCLP } from "@/lib/domain/pricing";
import { shortDate } from "@/lib/format";
import { markTransferred, useOrders } from "@/lib/orders";

const tone: Partial<Record<OrderView["state"], string>> = {
  held: "bg-rosa text-ultramar",
  disputed: "bg-rosa-suave text-tinta",
  released: "bg-verde-fondo text-verde",
  refunded: "bg-hielo text-tinta-suave",
  cancelled: "bg-hielo text-tinta-suave",
};

/** Mi perfil → Mis ventas: what was bought from you, where the money is and what you still have to do. */
export function MySales() {
  const id = useId();
  const { orders, ready } = useOrders();
  const sales = orders.filter((o) => o.role === "vendedor" && o.state !== "cancelled");
  if (!ready || sales.length === 0) return null;

  return (
    <section id="ventas" className="calma scroll-mt-24" aria-labelledby={`${id}-ventas`}>
      <div className="mx-auto max-w-3xl px-4 pt-10 sm:px-6">
        <h2 id={`${id}-ventas`} className="display text-2xl text-ultramar sm:text-3xl">
          Mis ventas
        </h2>
        <ul className="mt-5 grid gap-3">
          {sales.map((o) => (
            <li key={o.id}>
              <SaleCard order={o} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function SaleCard({ order: o }: { order: OrderView }) {
  const label = saleLabel(o);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const mustTransfer = o.state === "held" && !o.allied;

  return (
    <article className="rounded-control bg-blanco p-5" aria-label={`Venta de ${o.eventName}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/evento/${o.eventSlug}`} className="font-bold underline-offset-4 hover:underline">
            {o.eventName}
          </Link>
          <p className="text-sm text-tinta-suave">
            {o.ticketType}, compra {o.counterpart}
            {o.startsAt ? ` · ${shortDate(o.startsAt)}` : ""}
          </p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${tone[o.state] ?? "bg-celeste-fondo text-ultramar"}`}>{label.title}</span>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3">
        <div>
          <dt className="text-sm text-tinta-suave">{o.state === "released" ? "Cobraste" : o.state === "refunded" ? "Se devolvió" : "Recibes"}</dt>
          <dd className="display-condensada text-2xl text-ultramar">{formatCLP(o.price)}</dd>
        </div>
        {o.releaseAt && o.state !== "released" && o.state !== "refunded" && (
          <div>
            <dt className="text-sm text-tinta-suave">Se libera</dt>
            <dd className="font-bold first-letter:uppercase">{shortDate(new Date(o.releaseAt).toISOString())}</dd>
          </div>
        )}
      </dl>
      <p className="mt-3 text-sm text-tinta-suave">{label.detail}</p>
      {o.dispute && o.state === "disputed" && <p className="mt-2 rounded-control bg-hielo px-3 py-2 text-sm">El comprador escribió: «{o.dispute.reason}»</p>}
      {o.dispute?.note && o.state !== "disputed" && <p className="mt-2 rounded-control bg-hielo px-3 py-2 text-sm">Resolución: {o.dispute.note}</p>}

      {error && (
        <p role="alert" className="mt-3 rounded-control bg-rosa-suave px-4 py-2 text-sm font-semibold">
          {error}
        </p>
      )}
      {mustTransfer && (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setError("");
              const r = await markTransferred(o);
              if (!r.ok) setError(r.error);
            })
          }
          className="mt-4 h-11 rounded-control bg-ultramar px-4 font-bold text-blanco disabled:opacity-60"
        >
          {pending ? "Guardando…" : "Ya le transferí la entrada"}
        </button>
      )}
      <OrderExtras order={o} tone="light" />
    </article>
  );
}
