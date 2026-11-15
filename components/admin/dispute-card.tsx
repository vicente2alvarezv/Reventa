"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { resolveDispute } from "@/app/admin/actions";
import { escrowLabel, type EscrowState } from "@/lib/domain/escrow";
import { formatCLP } from "@/lib/domain/pricing";
import { shortDate, timeOf } from "@/lib/format";

export interface DisputeItem {
  order_id: string;
  status: "abierta" | "reembolsada" | "liberada";
  reason: string;
  opened_at: string;
  resolution_note: string | null;
  resolved_at: string | null;
  prior_state: EscrowState;
  state: EscrowState;
  price: number;
  total: number;
  event_name: string;
  ticket_type: string;
  allied: boolean;
  buyer: string;
  seller: string;
  seller_sales: number;
  seller_claims: number;
  messages: number;
  chat: { id: number; fromBuyer: boolean; body: string; flagged: boolean; at: string }[];
}

export function DisputeCard({ item: d }: { item: DisputeItem }) {
  const id = useId();
  const router = useRouter();
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const open = d.status === "abierta";

  const decide = (action: "reembolsar" | "liberar") =>
    start(async () => {
      setError("");
      const r = await resolveDispute({ orderId: d.order_id, action, note });
      if (!r.ok) return setError(r.error);
      router.refresh();
    });

  return (
    <article className="rounded-control bg-blanco p-5" aria-label={`Reclamo de ${d.buyer} por ${d.event_name}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-bold">{d.event_name}</p>
          <p className="text-sm text-tinta-suave">
            {d.ticket_type} · {d.allied ? "Reemisión oficial" : "Pago protegido"} · reportado el {shortDate(d.opened_at)} a las {timeOf(d.opened_at)} h
          </p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${open ? "bg-rosa text-ultramar" : d.status === "reembolsada" ? "bg-hielo text-tinta-suave" : "bg-verde-fondo text-verde"}`}>
          {open ? "Por resolver" : d.status === "reembolsada" ? "Reembolsado" : "Liberado al vendedor"}
        </span>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-tinta-suave">Compra</dt>
          <dd className="font-bold">{d.buyer}</dd>
        </div>
        <div>
          <dt className="text-tinta-suave">Vende</dt>
          <dd className="font-bold">{d.seller}</dd>
          <dd className="text-tinta-suave">
            {d.seller_sales} {d.seller_sales === 1 ? "venta" : "ventas"}, {d.seller_claims} {d.seller_claims === 1 ? "reclamo" : "reclamos"}
          </dd>
        </div>
        <div>
          <dt className="text-tinta-suave">Total retenido</dt>
          <dd className="font-bold">{formatCLP(d.total)}</dd>
          <dd className="text-tinta-suave">{formatCLP(d.price)} para el vendedor</dd>
        </div>
        <div>
          <dt className="text-tinta-suave">Estaba en</dt>
          <dd className="font-bold">{escrowLabel(d.prior_state).title}</dd>
        </div>
      </dl>

      <p className="mt-4 rounded-control bg-hielo px-4 py-3 text-sm">
        <span className="font-bold">El comprador escribió:</span> «{d.reason}»
      </p>

      {d.chat.length > 0 && (
        <details className="mt-3 rounded-control border border-linea px-4 py-2 text-sm">
          <summary className="min-h-9 cursor-pointer py-1.5 font-bold text-ultramar">Conversación entre ellos ({d.chat.length} mensajes, sin ocultar)</summary>
          <ul className="mt-2 grid gap-1.5 pb-2">
            {d.chat.map((m) => (
              <li key={m.id}>
                <span className="font-semibold">{m.fromBuyer ? d.buyer : d.seller}:</span> {m.body}
                {m.flagged && <span className="ml-2 rounded-full bg-rosa-suave px-2 py-0.5 text-xs font-bold">pasó contacto</span>}
              </li>
            ))}
          </ul>
        </details>
      )}

      {!open && d.resolution_note && (
        <p className="mt-3 text-sm">
          <span className="font-bold">Resolución{d.resolved_at ? ` (${shortDate(d.resolved_at)})` : ""}:</span> {d.resolution_note}
        </p>
      )}

      {open && (
        <div className="mt-4 border-t border-linea pt-4">
          <label htmlFor={`${id}-nota`} className="text-sm font-bold">
            Motivo de tu decisión
          </label>
          <p id={`${id}-ayuda`} className="text-sm text-tinta-suave">
            Lo leen el comprador y el vendedor. Explica qué revisaste.
          </p>
          <textarea id={`${id}-nota`} aria-describedby={`${id}-ayuda`} value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={1000} className="mt-1 block w-full rounded-control border-2 border-linea bg-blanco px-3 py-2 text-base" />
          {error && (
            <p role="alert" className="mt-2 rounded-control bg-rosa-suave px-4 py-2 text-sm font-semibold">
              {error}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={pending} onClick={() => decide("reembolsar")} className="h-11 rounded-control bg-ultramar px-4 font-bold text-blanco disabled:opacity-60">
              Reembolsar {formatCLP(d.total)} al comprador
            </button>
            <button type="button" disabled={pending} onClick={() => decide("liberar")} className="h-11 rounded-control border-2 border-ultramar px-4 font-bold text-ultramar disabled:opacity-60">
              Liberar {formatCLP(d.price)} al vendedor
            </button>
          </div>
        </div>
      )}
    </article>
  );
}
