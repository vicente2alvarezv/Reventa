"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { parseClp } from "@/lib/domain/offers";
import { effectiveCap, formatCLP, priceBreakdown, suggestPrice } from "@/lib/domain/pricing";
import { accountStore, publishOwnListing } from "@/lib/local-store";

export interface SellEvent {
  slug: string;
  name: string;
  capPct: number;
  regulated: boolean;
  types: { id: string; name: string; officialPrice: number }[];
}

/** Demo publish flow: pick event and type, set price within the cap, attach the ticket. */
export function SellForm({ events }: { events: SellEvent[] }) {
  const id = useId();
  const account = accountStore.use();
  const [slug, setSlug] = useState("");
  const [typeId, setTypeId] = useState("");
  const [paidRaw, setPaidRaw] = useState("");
  const [priceRaw, setPriceRaw] = useState("");
  const [file, setFile] = useState<string>("");
  const [done, setDone] = useState(false);

  const ev = events.find((e) => e.slug === slug);
  const type = ev?.types.find((t) => t.id === typeId);
  const paid = parseClp(paidRaw);
  const price = parseClp(priceRaw);
  const cap = ev && type && paid > 0 ? effectiveCap(paid, ev.capPct, type.officialPrice, ev.regulated) : null;
  const tip = type && paid > 0 && ev ? suggestPrice({ officialPrice: type.officialPrice, paidPrice: paid, capPct: ev.capPct, activePrices: [], daysToEvent: 30, soldOut: false, regulated: ev.regulated }) : null;
  const overCap = cap !== null && price > cap;
  const ready = !!ev && !!type && paid > 0 && price > 0 && !overCap && !!file;

  if (!account) {
    return (
      <div className="rounded-control bg-blanco p-5">
        <p>Para publicar necesitas una cuenta, así el comprador sabe quién vende y tú recibes el pago.</p>
        <Link href="/mi-perfil" className="mt-4 inline-grid h-12 place-items-center rounded-control bg-ultramar px-5 font-bold text-blanco">
          Crear cuenta
        </Link>
      </div>
    );
  }

  if (done && ev && type) {
    return (
      <div className="rounded-control bg-blanco p-5">
        <h2 className="display text-2xl text-ultramar">Entrada enviada a verificación</h2>
        <p className="mt-2">Revisamos el código, el evento y que no esté publicada dos veces. Te avisamos apenas quede publicada.</p>
        <Link href="/mi-perfil" className="mt-4 inline-grid h-12 place-items-center rounded-control bg-ultramar px-5 font-bold text-blanco">
          Ver mis publicaciones
        </Link>
      </div>
    );
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || !ev || !type) return;
    publishOwnListing({ eventSlug: ev.slug, eventName: ev.name, ticketType: type.name, price });
    setDone(true);
  };

  const field = "mt-1 h-12 w-full rounded-control border-2 border-linea bg-blanco px-4 font-normal focus:border-ultramar focus:outline-none";
  return (
    <form onSubmit={submit} noValidate className="grid gap-5 rounded-control bg-blanco p-5 sm:p-6">
      <label htmlFor={`${id}-ev`} className="font-bold">
        Evento
        <select id={`${id}-ev`} value={slug} onChange={(e) => { setSlug(e.target.value); setTypeId(""); }} className={field}>
          <option value="">Elige el evento</option>
          {events.map((e) => (
            <option key={e.slug} value={e.slug}>{e.name}</option>
          ))}
        </select>
      </label>
      <label htmlFor={`${id}-tt`} className="font-bold">
        Tipo de entrada
        <select id={`${id}-tt`} value={typeId} onChange={(e) => setTypeId(e.target.value)} disabled={!ev} className={field}>
          <option value="">{ev ? "Elige el tipo" : "Primero elige el evento"}</option>
          {ev?.types.map((t) => (
            <option key={t.id} value={t.id}>{t.name} (oficial {formatCLP(t.officialPrice)})</option>
          ))}
        </select>
      </label>
      <div className="grid gap-5 sm:grid-cols-2">
        <label htmlFor={`${id}-paid`} className="font-bold">
          ¿Cuánto pagaste?
          <input id={`${id}-paid`} inputMode="numeric" value={paidRaw} onChange={(e) => setPaidRaw(e.target.value)} placeholder="Con cargos incluidos" className={field} />
        </label>
        <label htmlFor={`${id}-price`} className="font-bold">
          ¿A cuánto la vendes?
          <input id={`${id}-price`} inputMode="numeric" value={priceRaw} onChange={(e) => setPriceRaw(e.target.value)} aria-invalid={overCap} aria-describedby={`${id}-cap`} className={`${field} aria-[invalid=true]:border-rosa`} />
        </label>
      </div>
      <p id={`${id}-cap`} className="-mt-2 text-sm text-tinta-suave" aria-live="polite">
        {cap === null
          ? "Te mostraremos un precio sugerido y el máximo permitido."
          : overCap
            ? `El máximo para esta entrada es ${formatCLP(cap)}.`
            : `Sugerido: ${formatCLP(tip!.recommended)}. Máximo permitido: ${formatCLP(cap)}.${price > 0 ? ` El comprador pagará ${formatCLP(priceBreakdown(price).total)} en total y tú recibes ${formatCLP(price)}.` : ""}`}
      </p>
      <label htmlFor={`${id}-file`} className="font-bold">
        Tu entrada (PDF o captura)
        <input id={`${id}-file`} type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0]?.name ?? "")} className="mt-1 block w-full text-sm font-normal file:mr-3 file:h-11 file:rounded-control file:border-0 file:bg-celeste-fondo file:px-4 file:font-bold file:text-ultramar" />
        <span className="mt-1 block text-sm font-normal text-tinta-suave">En esta demo el archivo no sale de tu teléfono.</span>
      </label>
      <button type="submit" disabled={!ready} className="h-14 rounded-control bg-ultramar text-lg font-bold text-blanco disabled:opacity-50">
        Publicar entrada
      </button>
    </form>
  );
}
