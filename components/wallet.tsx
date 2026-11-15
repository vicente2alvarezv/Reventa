"use client";

import Link from "next/link";
import { Logo } from "@/components/logo";
import { orderGroup, walletOf } from "@/lib/domain/orders";
import { formatCLP } from "@/lib/domain/pricing";
import { shortDate } from "@/lib/format";
import { ownListingsStore } from "@/lib/local-store";
import { useOrders } from "@/lib/orders";
import { useClock } from "@/lib/use-clock";

/**
 * Billetera: what you have (sales already paid to you), what the guarantee is holding, what you
 * are about to collect, and every movement. Real orders come from the escrow ledger; demo
 * purchases from this browser. Nothing can be withdrawn until a payment gateway is connected.
 */
export function Wallet() {
  const { orders } = useOrders();
  const own = ownListingsStore.use();
  const now = useClock();

  const w = walletOf(orders);
  const ready = orders.filter((o) => o.role === "comprador" && orderGroup(o, now) === "activas").length;
  const selling = orders.filter((o) => o.role === "vendedor" && o.source === "real").length;
  const onlyDemo = orders.every((o) => o.source === "demo");

  return (
    <section id="billetera" className="calma scroll-mt-24" aria-labelledby="billetera-titulo">
      <div className="mx-auto max-w-3xl px-4 pt-10 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="billetera-titulo" className="display text-2xl text-ultramar sm:text-3xl">
            Billetera
          </h2>
          <Link href="/mis-entradas" className="inline-grid h-11 place-items-center rounded-control border-2 border-ultramar px-4 font-bold text-ultramar">
            Mis entradas{ready > 0 ? ` (${ready} listas)` : ""}
          </Link>
        </div>

        <div className="mt-5 grid gap-3 md:grid-cols-[1.25fr_1fr]">
          <div className="metal flex min-h-[13rem] flex-col justify-between rounded-[24px] p-5 shadow-[0_0_0_1px_rgb(255_255_255/0.14)_inset,0_18px_40px_rgb(106_36_144/0.35)]">
            <div className="flex items-center justify-between">
              <Logo id="marca-cartera" className="text-[0.95rem]" />
              <span className="text-sm font-semibold text-white/90">Billetera</span>
            </div>
            <div>
              <p className="text-sm font-semibold text-white/90">Saldo disponible</p>
              <p className="text-[2.6rem] font-extrabold leading-none tracking-[-0.03em]">{formatCLP(w.available)}</p>
              <p className="mt-1 text-sm text-white/85">Reembolsos y ventas cobradas.</p>
            </div>
            <button type="button" disabled aria-describedby="billetera-nota" className="cromo mt-4 h-11 rounded-full px-5 font-bold disabled:opacity-70">
              Transferir a mi banco
            </button>
          </div>

          <div className="grid gap-3">
            <div className="rounded-control bg-blanco p-4">
              <p className="text-sm text-tinta-suave">Retenido en garantía</p>
              <p className="display-condensada text-2xl text-ultramar">{formatCLP(w.held)}</p>
              <p className="mt-1 text-sm text-tinta-suave">Tus pagos esperan aquí hasta después del evento. Si algo falla, te los devolvemos.</p>
            </div>
            <div className="rounded-control bg-blanco p-4">
              <p className="text-sm text-tinta-suave">Por cobrar de tus ventas</p>
              <p className="display-condensada text-2xl text-ultramar">{formatCLP(w.receivable)}</p>
              <p className="mt-1 text-sm text-tinta-suave">
                {selling > 0
                  ? "Se libera 24 horas después de cada evento si el comprador no reporta problemas."
                  : own.length > 0
                    ? `Tienes ${own.length === 1 ? "1 entrada publicada" : `${own.length} entradas publicadas`}. Cobras después de que el comprador entra.`
                    : "Cuando vendas una entrada, cobras después de que el comprador entra al evento."}
              </p>
            </div>
          </div>
        </div>
        <p id="billetera-nota" className="mt-2 text-sm text-tinta-suave">
          {onlyDemo ? "Demostración: los montos son de prueba y no se puede transferir." : "Los pagos todavía son de prueba: no se cobra ni se transfiere dinero real."}
        </p>

        <h3 className="mt-6 text-lg font-bold">Movimientos</h3>
        {w.movements.length === 0 ? (
          <p className="mt-2 rounded-control bg-blanco p-5">Aún no tienes movimientos. Cuando compres o vendas, quedarán aquí.</p>
        ) : (
          <ul className="mt-2 divide-y divide-linea rounded-control bg-blanco">
            {w.movements.slice(0, 8).map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="font-semibold">{m.label}</p>
                  <p className="truncate text-sm text-tinta-suave">
                    {now ? shortDate(new Date(m.at).toISOString()) : ""} · {m.detail}
                  </p>
                </div>
                <p className={`shrink-0 font-bold ${m.amount > 0 ? "text-verde" : "text-tinta"}`}>
                  {m.amount > 0 ? "+" : "−"}
                  {formatCLP(Math.abs(m.amount))}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
