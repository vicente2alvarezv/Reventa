"use client";

/**
 * "Trato directo" UI, only for direct-deal events (the Gala): how it works, the reserve button on
 * checkout, and the deals list in Mi perfil.
 */
import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { GreenCheck } from "@/components/trust";
import { useAccount } from "@/lib/account";
import { isSupabaseConfigured } from "@/lib/config";
import { closeDirectDeal, requestDirectDeal, useDirectDeals, whatsappLink, type DirectDeal } from "@/lib/direct-deals";
import { formatChileanMobile } from "@/lib/domain/phone";
import { formatCLP } from "@/lib/domain/pricing";
import { useClock } from "@/lib/use-clock";

export const DIRECT_STEPS = [
  { t: "Reservas la entrada", d: "Queda apartada para ti por 12 horas y sale del sitio mientras tanto." },
  { t: "Se conectan por WhatsApp", d: "Te damos el WhatsApp de quien vende y le damos el tuyo. Nadie más los ve." },
  { t: "Te la regala desde Early", d: "El vendedor usa la opción «Regalar» de Early y te la envía a tu correo." },
  { t: "Confirmas que la recibiste", d: "Cuando la ves en tu cuenta de Early, tocas «Ya la recibí» en Mi perfil. Queda registrado." },
  { t: "Le transfieres directo", d: "Le pagas el precio publicado. Revent no cobra tarifa. Al recibir la plata, el vendedor la marca vendida y desaparece del sitio." },
];

export function DirectDealSteps({ tone = "light" }: { tone?: "light" | "dark" }) {
  const sub = tone === "light" ? "text-tinta-suave" : "text-[#f3e3c3]/85";
  return (
    <ol className="grid gap-3">
      {DIRECT_STEPS.map((s, i) => (
        <li key={s.t} className="grid grid-cols-[2rem_1fr] gap-x-3">
          <span aria-hidden="true" className={`grid size-8 place-items-center rounded-full border-2 font-bold ${tone === "light" ? "border-ultramar text-ultramar" : "border-[#e9c77a] text-[#f5dc9a]"}`}>
            {i + 1}
          </span>
          <span className="pt-0.5">
            <span className="block font-bold leading-snug">{s.t}</span>
            <span className={`block text-sm ${sub}`}>{s.d}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

export function DirectDealWarning() {
  return (
    <p className="rounded-control bg-rosa-suave px-4 py-3 text-sm">
      <span className="font-bold">Nunca transfieras antes de ver la entrada en tu cuenta de Early.</span> Si algo sale mal, repórtalo desde Mi perfil y te ayudamos.
    </p>
  );
}

/** Checkout for a direct-deal ticket: consent, reserve, then the seller's WhatsApp. */
export function DirectDealCheckout({ listingId, price, ticketType, eventName, sellerName }: { listingId: string; price: number; ticketType: string; eventName: string; sellerName: string }) {
  const id = useId();
  const account = useAccount();
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const { deals, reload } = useDirectDeals(done);
  const mine = deals?.find((d) => d.listing_id === listingId && d.role === "comprador" && d.status === "reservada");

  if (!isSupabaseConfigured()) {
    return <p className="rounded-control bg-blanco p-5">Las compras de la Gala funcionan con cuentas reales.</p>;
  }
  if (account === undefined) return <div className="h-40 rounded-control bg-blanco" aria-busy="true" />;
  if (!account) {
    return (
      <div className="rounded-control bg-blanco p-5">
        <p>Para reservar entra con tu correo. Toma un minuto y vuelves a esta entrada.</p>
        <Link href={`/entrar?next=${encodeURIComponent(`/comprar/${listingId}`)}`} className="mt-4 grid h-14 place-items-center rounded-control bg-ultramar text-lg font-bold text-blanco">
          Entrar para reservar
        </Link>
      </div>
    );
  }
  if (!account.phone) {
    return (
      <div className="rounded-control bg-blanco p-5">
        <p>Agrega tu celular en Mi perfil: es por donde te va a escribir el vendedor.</p>
        <Link href="/mi-perfil" className="mt-4 grid h-14 place-items-center rounded-control bg-ultramar text-lg font-bold text-blanco">
          Agregar mi celular
        </Link>
      </div>
    );
  }

  if (done) {
    if (!deals) return <div className="h-40 rounded-control bg-blanco" aria-busy="true" />;
    const deal = mine;
    return (
      <div className="rounded-control bg-blanco p-5" role="status">
        <h2 className="display text-2xl text-ultramar">¡Reservada para ti!</h2>
        {deal?.counterpart_phone ? (
          <>
            <p className="mt-2">
              Escríbele a <span className="font-bold">{deal.counterpart ?? sellerName}</span> por WhatsApp ({formatChileanMobile(deal.counterpart_phone)}). También recibió tu número.
            </p>
            <a
              href={whatsappLink(deal.counterpart_phone, `Hola ${deal.counterpart ?? ""}, te escribo por Revent: reservé tu entrada ${ticketType} para ${eventName} (${formatCLP(price)}). ¿Me la regalas por Early a mi correo para hacerte la transferencia?`)}
              target="_blank"
              rel="noreferrer"
              className="mt-4 grid h-14 place-items-center rounded-control bg-[#1f8f4e] text-lg font-bold text-white"
            >
              Abrir WhatsApp con el vendedor
            </a>
          </>
        ) : (
          <p className="mt-2">Revisa el trato en Mi perfil para ver el WhatsApp del vendedor.</p>
        )}
        <div className="mt-4">
          <DirectDealWarning />
        </div>
        <Link href="/mi-perfil#tratos" className="mt-4 grid h-12 place-items-center rounded-control border-2 border-ultramar font-bold text-ultramar">
          Ver mis tratos
        </Link>
      </div>
    );
  }

  return (
    <div className="rounded-control bg-blanco p-5">
      <label htmlFor={`${id}-ok`} className="flex items-start gap-3 text-sm">
        <input id={`${id}-ok`} type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[var(--ultramar)]" />
        <span>Acepto que Revent comparta mi nombre y mi celular con el vendedor de esta entrada, solo para coordinar esta compra.</span>
      </label>
      {error && (
        <p role="alert" className="mt-3 rounded-control bg-rosa-suave px-4 py-2 text-sm font-semibold">
          {error}
        </p>
      )}
      <button
        type="button"
        disabled={!consent || pending}
        onClick={() =>
          start(async () => {
            setError("");
            const r = await requestDirectDeal(listingId);
            if (!r.ok) return setError(r.error);
            setDone(true);
            await reload();
          })
        }
        className="mt-4 h-14 w-full rounded-control bg-ultramar text-lg font-bold text-blanco disabled:opacity-60"
      >
        {pending ? "Reservando…" : `Reservar y hablar con el vendedor`}
      </button>
      <p className="mt-2 text-center text-sm text-tinta-suave">No pagas nada ahora. Le pagas {formatCLP(price)} directo al vendedor cuando te regale la entrada.</p>
    </div>
  );
}

const chip: Record<DirectDeal["status"], { label: string; cls: string }> = {
  reservada: { label: "Reservada: coordinen por WhatsApp", cls: "bg-celeste-fondo text-ultramar" },
  vendida: { label: "Vendida", cls: "bg-verde-fondo text-verde" },
  cancelada: { label: "Cancelada", cls: "bg-hielo text-tinta-suave" },
  vencida: { label: "Venció sin cerrarse", cls: "bg-hielo text-tinta-suave" },
  reportada: { label: "Reportada: la estamos revisando", cls: "bg-rosa-suave text-tinta" },
};

function hoursLeft(ms: number) {
  if (ms <= 0) return "0 min";
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}

/** Mi perfil → "Tratos directos": both sides, with WhatsApp and the actions each one can take. */
export function DirectDealsSection() {
  const { deals, reload } = useDirectDeals(true);
  if (!deals || deals.length === 0) return null;
  return (
    <section id="tratos" className="calma scroll-mt-28" aria-labelledby="tratos-titulo">
      <div className="mx-auto max-w-3xl px-4 pt-10 sm:px-6">
        <h2 id="tratos-titulo" className="display text-2xl text-ultramar sm:text-3xl">
          Tratos directos de la Gala
        </h2>
        <p className="mt-1 text-sm text-tinta-suave">En la Gala el pago es directo entre ustedes: el vendedor regala la entrada en Early y el comprador le transfiere.</p>
        <ul className="mt-5 grid gap-3">
          {deals.map((d) => (
            <li key={d.id}>
              <DealCard deal={d} onChange={reload} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function DealCard({ deal: d, onChange }: { deal: DirectDeal; onChange: () => Promise<void> }) {
  const id = useId();
  const now = useClock();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [reporting, setReporting] = useState(false);
  const [report, setReport] = useState("");
  const seller = d.role === "vendedor";
  const open = d.status === "reservada";
  const gifted = !!d.gift_received_at;
  const badge = open && gifted ? { label: "Entrada recibida: falta la transferencia", cls: "bg-verde-fondo text-verde" } : chip[d.status];
  const act = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError("");
      const r = await fn();
      if (!r.ok) setError(r.error ?? "No se pudo.");
      await onChange();
    });
  const text = seller
    ? `Hola ${d.counterpart ?? ""}, soy quien vende la entrada ${d.ticket_type} de la ${d.event_name} en Revent (${formatCLP(d.price)}). ¿A qué correo de Early te la regalo?`
    : `Hola ${d.counterpart ?? ""}, te escribo por Revent: reservé tu entrada ${d.ticket_type} para ${d.event_name} (${formatCLP(d.price)}). ¿Me la regalas por Early para hacerte la transferencia?`;

  return (
    <article className="rounded-control bg-blanco p-5" aria-label={`Trato por ${d.ticket_type}, ${d.event_name}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-bold">
            {d.ticket_type} · {formatCLP(d.price)}
          </p>
          <p className="text-sm text-tinta-suave">
            {seller ? "Compra" : "Vende"} {d.counterpart ?? "—"}
            {d.counterpart_phone ? ` · ${formatChileanMobile(d.counterpart_phone)}` : ""}
          </p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${badge.cls}`}>{badge.label}</span>
      </div>
      {open && now > 0 && <p className="mt-2 text-sm text-tinta-suave">La reserva dura {hoursLeft(Date.parse(d.expires_at) - now)} más. Si no la cierran, vuelve a estar a la venta.</p>}
      {open && gifted && (
        <p className="mt-3 flex items-start gap-2 rounded-control bg-verde-fondo px-4 py-3 text-sm text-verde">
          <span className="mt-0.5">
            <GreenCheck />
          </span>
          <span>
            {seller
              ? `${d.counterpart ?? "El comprador"} confirmó que recibió la entrada en Early: ya te puede transferir ${formatCLP(d.price)}. Cuando te llegue, márcala vendida.`
              : `Confirmaste que la recibiste en Early. Ahora transfiérele ${formatCLP(d.price)} a ${d.counterpart ?? "quien vende"}.`}
          </span>
        </p>
      )}
      {open && !gifted && seller && (
        <p className="mt-2 text-sm">Regálasela desde Early al correo que te dé. Cuando confirme que la recibió, te avisamos aquí que ya te puede transferir.</p>
      )}
      {open && !gifted && !seller && (
        <div className="mt-3 grid gap-2">
          <DirectDealWarning />
          <p className="text-sm">Cuando la veas en tu cuenta de Early, confírmalo aquí antes de transferir: así queda registrado que la recibiste.</p>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 rounded-control bg-rosa-suave px-4 py-2 text-sm font-semibold">
          {error}
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {d.counterpart_phone && (d.status === "reservada" || d.status === "vendida") && (
          <a href={whatsappLink(d.counterpart_phone, text)} target="_blank" rel="noreferrer" className="inline-grid h-11 place-items-center rounded-control bg-[#1f8f4e] px-4 font-bold text-white">
            WhatsApp
          </a>
        )}
        {open && !seller && !gifted && (
          <button type="button" disabled={pending} onClick={() => act(() => closeDirectDeal(d.id, "recibida"))} className="inline-flex h-11 items-center gap-2 rounded-control bg-ultramar px-4 font-bold text-blanco disabled:opacity-60">
            <GreenCheck bright /> Ya la recibí en Early
          </button>
        )}
        {open && seller && (
          <button type="button" disabled={pending} onClick={() => act(() => closeDirectDeal(d.id, "vendida"))} className="inline-flex h-11 items-center gap-2 rounded-control bg-ultramar px-4 font-bold text-blanco disabled:opacity-60">
            <GreenCheck bright /> Ya me transfirió
          </button>
        )}
        {open && !gifted && (
          <button type="button" disabled={pending} onClick={() => act(() => closeDirectDeal(d.id, "cancelar"))} className="h-11 rounded-control border-2 border-ultramar px-4 font-bold text-ultramar disabled:opacity-60">
            {seller ? "No se concretó" : "Cancelar reserva"}
          </button>
        )}
        {(open || d.status === "vendida") && (
          <button type="button" onClick={() => setReporting((v) => !v)} className="min-h-11 px-2 text-sm font-semibold text-ultramar underline underline-offset-4">
            Reportar un problema
          </button>
        )}
      </div>
      {reporting && (
        <div className="mt-3 grid gap-2">
          <label htmlFor={`${id}-rep`} className="text-sm font-bold">
            ¿Qué pasó?
            <textarea id={`${id}-rep`} rows={3} maxLength={1000} value={report} onChange={(e) => setReport(e.target.value)} className="mt-1 block w-full rounded-control border-2 border-linea px-3 py-2 text-base font-normal focus:border-ultramar focus:outline-none" />
          </label>
          <button type="button" disabled={pending} onClick={() => act(() => closeDirectDeal(d.id, "reportar", report))} className="h-11 rounded-control bg-ultramar font-bold text-blanco disabled:opacity-60">
            Enviar reporte
          </button>
        </div>
      )}
    </article>
  );
}
