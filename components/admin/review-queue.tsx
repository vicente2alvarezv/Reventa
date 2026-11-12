"use client";

import { useId, useState, useTransition } from "react";
import { reviewListing } from "@/app/admin/revision/actions";
import { GreenCheck } from "@/components/trust";
import { formatCLP } from "@/lib/domain/pricing";
import type { TicketReading } from "@/lib/domain/ticket-reading";
import type { VerificationStep } from "@/lib/domain/verification";
import { longDate } from "@/lib/format";
import { ownListingsStore, updateOwnListing } from "@/lib/local-store";

export interface QueueItem {
  id: string;
  eventName: string;
  eventDate: string | null;
  ticketType: string;
  officialPrice: number | null;
  price: number | null;
  paidPrice: number | null;
  sellerName: string;
  sellerHistory: string;
  riskScore: number;
  reasons: string[];
  steps: VerificationStep[];
  reading: TicketReading | null;
  imageUrl: string | null;
  pdfUrl: string | null;
  createdAt: string;
}

function Decide({ onDecide }: { onDecide: (d: "aprobada" | "rechazada", note: string) => Promise<string | null> }) {
  const id = useId();
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState<"aprobada" | "rechazada" | null>(null);
  const [pending, start] = useTransition();
  if (done) {
    return (
      <p className="mt-4 flex items-center gap-2 font-bold" role="status">
        {done === "aprobada" ? (
          <>
            <GreenCheck /> Aprobada y publicada
          </>
        ) : (
          "Rechazada: le avisamos al vendedor"
        )}
      </p>
    );
  }
  const act = (d: "aprobada" | "rechazada") =>
    start(async () => {
      setError("");
      const err = await onDecide(d, note.trim());
      if (err) setError(err);
      else setDone(d);
    });
  return (
    <div className="mt-4 grid gap-3">
      <label htmlFor={`${id}-nota`} className="text-sm font-bold">
        Motivo (lo ve el vendedor si rechazas)
        <textarea
          id={`${id}-nota`}
          rows={2}
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="mt-1 block w-full rounded-control border-2 border-linea bg-blanco px-3 py-2 text-base font-normal focus:border-ultramar focus:outline-none"
        />
      </label>
      {error && (
        <p role="alert" className="rounded-control bg-rosa-suave px-3 py-2 text-sm font-semibold">
          {error}
        </p>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        <button type="button" disabled={pending} onClick={() => act("aprobada")} className="h-12 rounded-control bg-ultramar font-bold text-blanco disabled:opacity-60">
          Aprobar y publicar
        </button>
        <button type="button" disabled={pending} onClick={() => act("rechazada")} className="h-12 rounded-control border-2 border-ultramar font-bold text-ultramar disabled:opacity-60">
          Rechazar
        </button>
      </div>
    </div>
  );
}

export function ReviewCard({ item }: { item: QueueItem }) {
  const r = item.reading;
  return (
    <article className="grid gap-5 rounded-control bg-blanco p-5 md:grid-cols-[16rem_1fr]" aria-label={`Revisión: ${item.eventName}`}>
      <div>
        {item.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from private storage
          <img src={item.imageUrl} alt={`Entrada subida para ${item.eventName}`} className="w-full rounded-control border border-linea" />
        ) : (
          <div className="grid aspect-[3/4] place-items-center rounded-control bg-hielo text-sm text-tinta-suave">Sin imagen</div>
        )}
        {item.pdfUrl && (
          <a href={item.pdfUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-ultramar underline underline-offset-4">
            Abrir el PDF original
          </a>
        )}
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-bold">{item.eventName}</h3>
            <p className="text-sm text-tinta-suave">
              {item.ticketType}
              {item.eventDate ? `, ${longDate(item.eventDate)}` : ""}
            </p>
          </div>
          <span className="rounded-full bg-rosa-suave px-2.5 py-1 text-xs font-bold">Riesgo {item.riskScore}/100</span>
        </div>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
          {item.reasons.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
          <dt className="text-tinta-suave">Vendedor</dt>
          <dd>
            {item.sellerName}
            {item.sellerHistory && <span className="block text-tinta-suave">{item.sellerHistory}</span>}
          </dd>
          {item.price !== null && (
            <>
              <dt className="text-tinta-suave">Precio publicado</dt>
              <dd>{formatCLP(item.price)}</dd>
            </>
          )}
          {item.paidPrice !== null && (
            <>
              <dt className="text-tinta-suave">Dice que pagó</dt>
              <dd>{formatCLP(item.paidPrice)}</dd>
            </>
          )}
          {item.officialPrice !== null && (
            <>
              <dt className="text-tinta-suave">Precio oficial</dt>
              <dd>{formatCLP(item.officialPrice)}</dd>
            </>
          )}
          {r && (
            <>
              <dt className="text-tinta-suave">Leído en la entrada</dt>
              <dd>
                {[r.eventName, r.eventDate, r.ticketType, r.price !== null ? formatCLP(r.price) : null, r.holderName ? `a nombre de ${r.holderName}` : null].filter(Boolean).join(" · ") || "Nada legible"}
                {r.editSignals.length > 0 && <span className="block">Posible edición: {r.editSignals.join("; ")}</span>}
              </dd>
            </>
          )}
        </dl>
        <Decide
          onDecide={async (decision, note) => {
            const res = await reviewListing({ verificationId: item.id, decision, note });
            return res.ok ? null : res.error;
          }}
        />
      </div>
    </article>
  );
}

/** Demo: the reviewer works on the listings this browser sent to review. */
export function DemoQueue() {
  const own = ownListingsStore.use();
  const queue = own.filter((l) => l.status === "revision" && !l.reviewedAt);
  return (
    <>
      <p className="rounded-control bg-blanco p-4 text-sm">
        Demostración: aquí ves las entradas que publicaste desde este navegador y quedaron en revisión. En la versión real solo entra el equipo de verificación.
      </p>
      <h2 className="display mt-8 text-2xl text-ultramar">{queue.length ? `${queue.length} por revisar` : "Nada por revisar"}</h2>
      <ul className="mt-5 grid gap-5">
        {queue.map((l) => (
          <li key={l.id}>
            <article className="rounded-control bg-blanco p-5" aria-label={`Revisión: ${l.eventName}`}>
              <h3 className="font-bold">{l.eventName}</h3>
              <p className="text-sm text-tinta-suave">
                {l.ticketType}, a {formatCLP(l.price)}
              </p>
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
                {(l.reasons ?? []).map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
              <Decide
                onDecide={async (decision, note) => {
                  if (decision === "rechazada" && !note) return "Escribe el motivo del rechazo: el vendedor lo va a ver.";
                  updateOwnListing(l.id, {
                    status: decision === "aprobada" ? "publicada" : "rechazada",
                    reasons: decision === "rechazada" ? [note] : l.reasons,
                    reviewedAt: Date.now(),
                  });
                  return null;
                }}
              />
            </article>
          </li>
        ))}
      </ul>
    </>
  );
}
