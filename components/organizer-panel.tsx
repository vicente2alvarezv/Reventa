"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { eventHolders, updateEventSettings, type HolderRow } from "@/app/organizador/actions";
import { ExampleTag } from "@/components/example-tag";
import { toCsv } from "@/lib/domain/csv";
import { formatCLP } from "@/lib/domain/pricing";
import { shortDate } from "@/lib/format";

export interface OrganizerEvent {
  eventId: string;
  slug: string;
  name: string;
  startsAt: string;
  directDeal: boolean;
  capPct: number;
  resaleEnabled: boolean;
  officialFrom: number | null;
  published: number;
  priceAvg: number | null;
  priceMin: number | null;
  sold: number;
  volume: number;
  reserved: number;
  waiting: number;
  disputes: number;
  /** Football: the cap is fixed by law at the official price. */
  regulated?: boolean;
  /** Example panel only: holders shown and exported without touching the server. */
  sampleHolders?: HolderRow[];
}

const STATUS: Record<string, string> = {
  reissued: "Reemitida",
  transferred: "Transferida",
  checked_in: "Entró al evento",
  released: "Completada",
  vendida: "Vendida",
};

export function holdersCsv(rows: HolderRow[]): string {
  return toCsv(
    ["Titular", "Tipo de entrada", "Código", "Canal", "Estado", "Fecha"],
    rows.map((r) => [r.holder, r.ticket_type, r.code ?? "", r.channel, STATUS[r.status] ?? r.status, new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Santiago", dateStyle: "short", timeStyle: "short" }).format(new Date(r.at))]),
  );
}

function download(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function OrganizerPanel({ name, role, events, example }: { name: string; role: "owner" | "ops" | "puerta"; events: OrganizerEvent[]; example: boolean }) {
  const totals = events.reduce((t, e) => ({ sold: t.sold + e.sold, volume: t.volume + e.volume, published: t.published + e.published, waiting: t.waiting + e.waiting }), { sold: 0, volume: 0, published: 0, waiting: 0 });
  return (
    <section aria-label={`Panel de ${name}`}>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="display text-2xl text-ultramar sm:text-3xl">{name}</h2>
        {example && <ExampleTag />}
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-control bg-linea sm:grid-cols-4">
        <Total label="Entradas revendidas" value={totals.sold.toLocaleString("es-CL")} />
        <Total label="Monto revendido" value={formatCLP(totals.volume)} />
        <Total label="A la venta ahora" value={totals.published.toLocaleString("es-CL")} />
        <Total label="Personas esperando" value={totals.waiting.toLocaleString("es-CL")} />
      </dl>
      {events.length === 0 ? (
        <p className="mt-4 rounded-control bg-blanco p-5">Esta productora todavía no tiene eventos en Revent.</p>
      ) : (
        <ul className="mt-4 grid gap-4">
          {events.map((e) => (
            <li key={e.eventId}>
              <EventCard event={e} canEdit={role !== "puerta"} example={example} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Total({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col-reverse justify-end bg-blanco p-4">
      <dt className="text-sm text-tinta-suave">{label}</dt>
      <dd className="display-condensada text-2xl text-ultramar">{value}</dd>
    </div>
  );
}

function EventCard({ event: e, canEdit, example }: { event: OrganizerEvent; canEdit: boolean; example: boolean }) {
  const id = useId();
  const [cap, setCap] = useState(String(e.capPct));
  const [resale, setResale] = useState(e.resaleEnabled);
  const [saved, setSaved] = useState<{ cap: number; resale: boolean }>({ cap: e.capPct, resale: e.resaleEnabled });
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [holders, setHolders] = useState<HolderRow[] | null>(null);
  const [pending, start] = useTransition();
  const capNumber = Number(cap.replace(",", "."));
  const capValid = cap.trim() !== "" && Number.isFinite(capNumber) && capNumber >= 0 && capNumber <= 100;
  const dirty = capValid && (capNumber !== saved.cap || resale !== saved.resale);
  const overOfficial = e.priceAvg !== null && e.officialFrom ? Math.round(((e.priceAvg - e.officialFrom) * 100) / e.officialFrom) : null;

  const save = () =>
    start(async () => {
      setMessage(null);
      if (!example) {
        const r = await updateEventSettings({ eventId: e.eventId, capPct: capNumber, resaleEnabled: resale });
        if (!r.ok) return setMessage({ ok: false, text: r.error });
      }
      setSaved({ cap: capNumber, resale });
      setMessage({ ok: true, text: example ? "Guardado (en el ejemplo el cambio no se aplica al sitio)." : "Guardado. Vale para las entradas que se publiquen desde ahora." });
    });

  const loadHolders = () =>
    start(async () => {
      setMessage(null);
      if (example) return setHolders(e.sampleHolders ?? []);
      const r = await eventHolders(e.eventId);
      if (!r.ok) return setMessage({ ok: false, text: r.error });
      setHolders(r.data ?? []);
    });

  return (
    <article className="rounded-control bg-blanco p-5" aria-label={e.name}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/evento/${e.slug}`} className="text-lg font-bold underline-offset-4 hover:underline">
            {e.name}
          </Link>
          <p className="text-sm text-tinta-suave">
            <span className="inline-block first-letter:uppercase">{shortDate(e.startsAt)}</span> · {e.directDeal ? "Trato directo, sin tarifa" : "Pago protegido"}
          </p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${saved.resale ? "bg-verde-fondo text-verde" : "bg-hielo text-tinta-suave"}`}>{saved.resale ? "Reventa activa" : "Reventa pausada"}</span>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4">
        <Figure label="Revendidas" value={e.sold.toLocaleString("es-CL")} hint={formatCLP(e.volume)} />
        <Figure label="A la venta" value={e.published.toLocaleString("es-CL")} hint={e.reserved > 0 ? `${e.reserved} ${e.reserved === 1 ? "reservada" : "reservadas"}` : undefined} />
        <Figure
          label="Precio promedio"
          value={e.priceAvg !== null ? formatCLP(e.priceAvg) : "—"}
          hint={overOfficial === null ? undefined : overOfficial === 0 ? "igual al oficial" : overOfficial > 0 ? `${overOfficial}% sobre el oficial` : `${Math.abs(overOfficial)}% bajo el oficial`}
        />
        <Figure label="Esperando entrada" value={e.waiting.toLocaleString("es-CL")} hint={e.disputes > 0 ? `${e.disputes} ${e.disputes === 1 ? "reclamo" : "reclamos"}` : "Sin reclamos"} />
      </dl>

      {canEdit && (
        <form
          className="mt-5 grid gap-3 border-t border-linea pt-4 sm:grid-cols-[minmax(0,13rem)_1fr_auto] sm:items-end"
          noValidate
          onSubmit={(ev) => {
            ev.preventDefault();
            if (dirty) save();
          }}
        >
          <label htmlFor={`${id}-tope`} className="text-sm font-bold">
            Tope de reventa (% sobre lo pagado)
            <input
              id={`${id}-tope`}
              inputMode="decimal"
              value={cap}
              disabled={e.regulated}
              aria-describedby={`${id}-tope-ayuda`}
              onChange={(ev) => setCap(ev.target.value)}
              className="mt-1 block h-12 w-full rounded-control border-2 border-linea bg-blanco px-4 text-base font-normal disabled:bg-hielo"
            />
          </label>
          <div>
            <label className="flex min-h-11 items-center gap-2.5 text-sm font-bold">
              <input type="checkbox" checked={resale} onChange={(ev) => setResale(ev.target.checked)} className="size-5 accent-[var(--ultramar)]" />
              Permitir que se publiquen entradas
            </label>
            <p id={`${id}-tope-ayuda`} className="text-sm text-tinta-suave">
              {e.regulated ? "Fútbol profesional: por ley el máximo es el precio oficial." : capValid ? (capNumber === 0 ? "Solo se puede revender al precio pagado." : `Quien pagó $30.000 puede publicar hasta ${formatCLP(Math.floor((30000 * (1 + capNumber / 100)) / 10) * 10)}.`) : "Escribe un número entre 0 y 100."}
            </p>
          </div>
          <button type="submit" disabled={!dirty || pending} className="h-12 rounded-control bg-ultramar px-5 font-bold text-blanco disabled:opacity-60">
            Guardar
          </button>
        </form>
      )}

      {message && (
        <p role={message.ok ? "status" : "alert"} className={`mt-3 rounded-control px-4 py-2 text-sm font-semibold ${message.ok ? "bg-verde-fondo text-verde" : "bg-rosa-suave text-tinta"}`}>
          {message.text}
        </p>
      )}

      <div className="mt-4 border-t border-linea pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={pending} onClick={loadHolders} className="h-11 rounded-control border-2 border-ultramar px-4 font-bold text-ultramar disabled:opacity-60">
            {holders ? "Actualizar titulares" : "Ver quién tiene cada entrada"}
          </button>
          {holders && holders.length > 0 && (
            <button type="button" onClick={() => download(`revent-titulares-${e.slug}.csv`, holdersCsv(holders))} className="h-11 rounded-control bg-ultramar px-4 font-bold text-blanco">
              Descargar lista (CSV)
            </button>
          )}
        </div>
        {holders &&
          (holders.length === 0 ? (
            <p className="mt-3 text-sm text-tinta-suave">Todavía no hay entradas revendidas y entregadas en este evento.</p>
          ) : (
            <div className="carril mt-3 overflow-x-auto">
              <table className="w-full min-w-[30rem] text-left text-sm">
                <caption className="sr-only">Titulares de entradas revendidas de {e.name}</caption>
                <thead className="text-tinta-suave">
                  <tr>
                    <th scope="col" className="py-2 pr-3 font-semibold">Titular</th>
                    <th scope="col" className="py-2 pr-3 font-semibold">Tipo</th>
                    <th scope="col" className="py-2 pr-3 font-semibold">Código</th>
                    <th scope="col" className="py-2 font-semibold">Canal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-linea border-t border-linea">
                  {holders.slice(0, 50).map((h, i) => (
                    <tr key={`${h.code ?? h.holder}-${i}`}>
                      <td className="py-2 pr-3 font-semibold">{h.holder}</td>
                      <td className="py-2 pr-3">{h.ticket_type}</td>
                      <td className="py-2 pr-3 font-mono">{h.code ?? "—"}</td>
                      <td className="py-2">{h.channel}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {holders.length > 50 && <p className="mt-2 text-sm text-tinta-suave">Se muestran 50 de {holders.length}. La descarga trae la lista completa.</p>}
            </div>
          ))}
      </div>
    </article>
  );
}

function Figure({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div>
      <dt className="text-tinta-suave">{label}</dt>
      <dd className="display-condensada text-xl text-ultramar">{value}</dd>
      {hint && <dd className="text-xs text-tinta-suave">{hint}</dd>}
    </div>
  );
}
