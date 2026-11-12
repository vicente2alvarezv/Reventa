"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { GreenCheck } from "@/components/trust";
import { verifyAndPublish } from "@/app/vender/actions";
import { useAccount } from "@/lib/account";
import { isSupabaseConfigured } from "@/lib/config";
import { parseClp } from "@/lib/domain/offers";
import { effectiveCap, formatCLP, priceBreakdown, suggestPrice } from "@/lib/domain/pricing";
import type { StepStatus } from "@/lib/domain/verification";
import { ownFingerprints, publishOwnListing } from "@/lib/local-store";
import { prepareTicket, TicketFileError } from "@/lib/ticket-file";
import type { PublishResult } from "@/lib/verification/types";

export interface SellEvent {
  slug: string;
  name: string;
  capPct: number;
  regulated: boolean;
  /** The Gala: buyer and seller deal directly on WhatsApp; the seller must agree to share their phone. */
  directDeal?: boolean;
  types: { id: string; name: string; officialPrice: number }[];
}

type Phase = { kind: "form" } | { kind: "checking" } | { kind: "done"; result: Extract<PublishResult, { ok: true }> };

const CHECKS = ["Leemos el código QR", "Revisamos que no esté publicada dos veces", "Comparamos evento, fecha y precio", "Buscamos señales de edición"];

/** Publish flow: event and type, price within the cap, the ticket file, then verification you can watch. */
export function SellForm({ events }: { events: SellEvent[] }) {
  const id = useId();
  const account = useAccount();
  // "/vender?evento=<slug>" (e.g. from the Gala) arrives with the event already chosen. The form only
  // renders on the client (after the account is known), so reading the URL here never mismatches SSR.
  const [preset] = useState(() => {
    const wanted = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("evento");
    return events.find((e) => e.slug === wanted) ?? null;
  });
  const [slug, setSlug] = useState(preset?.slug ?? "");
  const [typeId, setTypeId] = useState(preset && preset.types.length === 1 ? preset.types[0].id : "");
  const [paidRaw, setPaidRaw] = useState("");
  const [priceRaw, setPriceRaw] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [shareContact, setShareContact] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: "form" });
  const [error, setError] = useState("");

  const ev = events.find((e) => e.slug === slug);
  const type = ev?.types.find((t) => t.id === typeId);
  const paid = parseClp(paidRaw);
  const price = parseClp(priceRaw);
  const cap = ev && type && paid > 0 ? effectiveCap(paid, ev.capPct, type.officialPrice, ev.regulated) : null;
  const tip = type && paid > 0 && ev ? suggestPrice({ officialPrice: type.officialPrice, paidPrice: paid, capPct: ev.capPct, activePrices: [], daysToEvent: 30, soldOut: false, regulated: ev.regulated }) : null;
  const overCap = cap !== null && price > cap;
  const ready = !!ev && !!type && paid > 0 && price > 0 && !overCap && !!file && (!ev.directDeal || shareContact);

  if (account === undefined) return <div className="h-40 rounded-control bg-blanco" aria-busy="true" />;

  if (!account) {
    const real = isSupabaseConfigured();
    return (
      <div className="rounded-control bg-blanco p-5">
        <p>Para publicar necesitas una cuenta, así el comprador sabe quién vende y tú recibes el pago.</p>
        <Link href={real ? "/entrar?next=/vender" : "/mi-perfil"} className="mt-4 inline-grid h-12 place-items-center rounded-control bg-ultramar px-5 font-bold text-blanco">
          Crear cuenta
        </Link>
      </div>
    );
  }

  if (account.mode === "real" && (!account.phone || !account.termsAccepted)) {
    return (
      <div className="rounded-control bg-blanco p-5">
        <p className="font-bold">Te falta un paso para publicar</p>
        <p className="mt-1">{!account.phone ? "Agrega tu celular" : "Acepta los términos"} en Mi perfil. Así el comprador sabe que hay una persona real detrás.</p>
        <Link href="/mi-perfil?next=/vender" className="mt-4 inline-grid h-12 place-items-center rounded-control bg-ultramar px-5 font-bold text-blanco">
          Completar mi perfil
        </Link>
      </div>
    );
  }

  if (phase.kind === "checking") return <Checking />;
  if (phase.kind === "done") return <Outcome result={phase.result} onAgain={() => { setPhase({ kind: "form" }); setFile(null); setPriceRaw(""); }} />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || !ev || !type || !file) return;
    setError("");
    setPhase({ kind: "checking" });
    try {
      const prepared = await prepareTicket(file);
      const fd = new FormData();
      fd.set("eventSlug", ev.slug);
      fd.set("ticketTypeId", type.id);
      fd.set("paidPrice", String(paid));
      fd.set("price", String(price));
      if (ev.directDeal && shareContact) fd.set("contacto", "on");
      fd.set("image", prepared.image, "entrada.jpg");
      if (prepared.original) fd.set("original", prepared.original, prepared.original.name);
      if (account.mode === "demo") fd.set("own", JSON.stringify(ownFingerprints()));
      const result = await verifyAndPublish(fd);
      if (!result.ok) {
        setError(result.error);
        setPhase({ kind: "form" });
        return;
      }
      if (result.mode === "demo") {
        publishOwnListing({
          eventSlug: result.eventSlug,
          eventName: result.eventName,
          ticketType: result.ticketType,
          price: result.price,
          status: result.decision === "aprobada" ? "publicada" : result.decision,
          reasons: result.reasons,
          codeFingerprint: result.codeFingerprint,
          phash: result.phash,
        });
      }
      setPhase({ kind: "done", result });
    } catch (err) {
      setError(err instanceof TicketFileError ? err.message : "Algo falló al revisar tu entrada. Intenta de nuevo.");
      setPhase({ kind: "form" });
    }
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
            : `Sugerido: ${formatCLP(tip!.recommended)}. Máximo permitido: ${formatCLP(cap)}.${
                price > 0
                  ? ev?.directDeal
                    ? ` El comprador te transfiere ${formatCLP(price)} directo, sin tarifa.`
                    : ` El comprador pagará ${formatCLP(priceBreakdown(price).total)} en total y tú recibes ${formatCLP(price)}.`
                  : ""
              }`}
      </p>
      <label htmlFor={`${id}-file`} className="font-bold">
        Tu entrada (PDF o captura)
        <input
          id={`${id}-file`}
          type="file"
          accept="application/pdf,image/*"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="mt-1 block w-full text-sm font-normal file:mr-3 file:h-11 file:rounded-control file:border-0 file:bg-celeste-fondo file:px-4 file:font-bold file:text-ultramar"
        />
        <span className="mt-1 block text-sm font-normal text-tinta-suave">
          {account.mode === "demo"
            ? "La revisamos para verificarla y no la guardamos: en esta demo nada se publica de verdad."
            : "Se guarda privada: solo tú y el equipo de verificación pueden verla."}
        </span>
      </label>
      {ev?.directDeal && (
        <div className="grid gap-3 rounded-control bg-celeste-fondo p-4 text-sm">
          <p>
            <span className="font-bold">En la Gala la venta es directa.</span> Early permite regalar las entradas pero no revenderlas. Cuando alguien la reserve, verás su nombre y su WhatsApp en Mi
            perfil. Se la regalas desde Early, te transfiere y la marcas vendida. Revent no cobra tarifa.
          </p>
          <label htmlFor={`${id}-contacto`} className="flex items-start gap-3">
            <input id={`${id}-contacto`} type="checkbox" checked={shareContact} onChange={(e) => setShareContact(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[var(--ultramar)]" />
            <span>Acepto que Revent comparta mi nombre y mi celular con quien reserve esta entrada, solo para coordinar la venta.</span>
          </label>
        </div>
      )}
      {error && (
        <p role="alert" className="rounded-control bg-rosa-suave px-4 py-3 font-semibold text-tinta">
          {error}
        </p>
      )}
      <button type="submit" disabled={!ready} className="h-14 rounded-control bg-ultramar text-lg font-bold text-blanco disabled:opacity-50">
        Publicar entrada
      </button>
    </form>
  );
}

/**
 * The form is long on a phone: after tapping Publicar the user is near the bottom. Bring the new
 * card's heading into view (below the floating header) and move focus to it for screen readers.
 */
function useRevealHeading() {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
    el.focus({ preventScroll: true });
  }, []);
  return ref;
}

/** Walks through the checks while the server works; the real result of each one comes after. */
function Checking() {
  const [active, setActive] = useState(0);
  const heading = useRevealHeading();
  useEffect(() => {
    const t = window.setInterval(() => setActive((a) => Math.min(CHECKS.length - 1, a + 1)), 1400);
    return () => window.clearInterval(t);
  }, []);
  return (
    <div className="rounded-control bg-blanco p-5 sm:p-6" aria-live="polite" aria-busy="true">
      <h2 ref={heading} tabIndex={-1} className="display scroll-mt-28 text-2xl text-ultramar focus:outline-none">
        Verificando tu entrada
      </h2>
      <p className="mt-1 text-sm text-tinta-suave">Toma unos segundos. No cierres esta página.</p>
      <ol className="mt-5 grid gap-3" aria-label="Revisiones">
        {CHECKS.map((label, i) => (
          <li key={label} className={`flex items-center gap-3 ${i > active ? "text-tinta-suave" : ""}`}>
            {i < active ? (
              <GreenCheck size={18} />
            ) : i === active ? (
              <span aria-hidden="true" className="size-[18px] shrink-0 animate-spin rounded-full border-2 border-linea border-t-ultramar" />
            ) : (
              <span aria-hidden="true" className="size-[18px] shrink-0 rounded-full border-2 border-linea" />
            )}
            {label}
          </li>
        ))}
      </ol>
    </div>
  );
}

function StepIcon({ status }: { status: StepStatus }) {
  if (status === "ok") return <GreenCheck size={18} />;
  if (status === "alerta")
    return (
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" className="shrink-0">
        <circle cx="9" cy="9" r="9" fill="#FFE2EF" />
        <path d="M9 4.5v5.5M9 12.6v.4" stroke="#12164F" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" className="shrink-0">
      <circle cx="9" cy="9" r="9" fill="#12164F" />
      <path d="m6 6 6 6M12 6l-6 6" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

const statusWord: Record<StepStatus, string> = { ok: "Bien", alerta: "A revisar", error: "No pasó" };

function Outcome({ result, onAgain }: { result: Extract<PublishResult, { ok: true }>; onAgain: () => void }) {
  const next =
    result.decision === "aprobada"
      ? result.mode === "real"
        ? "Ya está a la venta en la página del evento."
        : "En la demo queda en Mis publicaciones; en la versión real aparecería en la página del evento."
      : result.decision === "revision"
        ? "Una persona del equipo la revisa. Verás el resultado en Mis publicaciones."
        : "No se publicó y no se cobró nada. Si crees que es un error, escríbenos y lo revisamos.";
  const heading = useRevealHeading();
  return (
    <div className="rounded-control bg-blanco p-5 sm:p-6" role="status">
      <h2 ref={heading} tabIndex={-1} className="display scroll-mt-28 text-2xl text-ultramar focus:outline-none">
        {result.headline}
      </h2>
      <p className="mt-2">{next}</p>
      {result.reasons.length > 0 && (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
          {result.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}
      <ol className="mt-5 grid gap-3 border-t border-linea pt-4" aria-label="Resultado de cada revisión">
        {result.steps.map((s) => (
          <li key={s.id} className="flex items-start gap-3">
            <span className="mt-0.5">
              <StepIcon status={s.status} />
            </span>
            <span>
              <span className="font-bold">{s.label}</span>
              <span className="sr-only">: {statusWord[s.status]}.</span>
              <span className="block text-sm text-tinta-suave">{s.detail}</span>
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-sm text-tinta-suave">Revisión hecha en {(result.durationMs / 1000).toLocaleString("es-CL", { maximumFractionDigits: 1 })} segundos.</p>
      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        {result.decision === "aprobada" && result.mode === "real" ? (
          <Link href={`/evento/${result.eventSlug}`} className="grid h-12 place-items-center rounded-control bg-ultramar font-bold text-blanco">
            Ver mi entrada publicada
          </Link>
        ) : (
          <Link href="/mi-perfil" className="grid h-12 place-items-center rounded-control bg-ultramar font-bold text-blanco">
            Ver mis publicaciones
          </Link>
        )}
        <button type="button" onClick={onAgain} className="h-12 rounded-control border-2 border-ultramar font-bold text-ultramar">
          Publicar otra entrada
        </button>
      </div>
    </div>
  );
}
