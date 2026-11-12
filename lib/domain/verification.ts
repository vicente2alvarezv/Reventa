/**
 * Ticket verification decision (PLAN §5.3, H4). Pure: every signal is computed elsewhere and
 * passed in, so the rules are testable without images, models or a database.
 *
 * Order matters and mirrors the plan:
 *   1. Hard blocks: duplicate code (already listed) → rejected.
 *   2. Hard rejections: not a ticket, event or date that clearly does not match → rejected.
 *   3. Soft signals: edits, near-duplicate image, no readable QR, price higher than the ticket,
 *      low confidence, model unavailable → manual review (a person decides, never the machine alone).
 *   4. Nothing found → approved and published.
 */
import { normalize } from "@/lib/domain/search";
import type { TicketReading } from "@/lib/domain/ticket-reading";

export type Decision = "aprobada" | "revision" | "rechazada";
export type StepStatus = "ok" | "alerta" | "error";
export type StepId = "codigo" | "duplicados" | "datos" | "edicion";

export interface VerificationStep {
  id: StepId;
  label: string;
  status: StepStatus;
  detail: string;
}

export interface DeclaredTicket {
  eventName: string;
  /** Other names the event is known by (headliner), to compare against what is printed. */
  eventAliases?: string[];
  /** ISO 8601 with offset. */
  eventStartsAt: string;
  ticketTypeName: string;
  /** What the seller says they paid, CLP. */
  paidPrice: number;
  officialPrice: number;
}

export interface DuplicateSignals {
  /** The same QR code is already on an active listing of someone else. */
  codeListedByOther: boolean;
  /** The same QR code is already on one of this seller's active listings. */
  codeListedBySelf: boolean;
  /** A visually near-identical image is already listed (re-encoded / cropped screenshot). */
  nearImage: boolean;
}

export interface VerificationInput {
  declared: DeclaredTicket;
  /** Decoded QR payload, or null when no QR could be read. */
  codeFound: boolean;
  duplicates: DuplicateSignals;
  /** null when the vision model failed or timed out. */
  reading: TicketReading | null;
  image: { width: number; height: number };
}

export interface VerificationResult {
  decision: Decision;
  /** 0 (clean) .. 100 (certain fraud). For metrics and the review queue order, not shown to buyers. */
  riskScore: number;
  /** Short, plain-Spanish reasons, most important first. Empty when approved without remarks. */
  reasons: string[];
  steps: VerificationStep[];
}

/** Tolerance between the declared paid price (with charges) and the face value read on the ticket. */
export const PAID_PRICE_TOLERANCE = 1.2;
/** Below this the model is not sure enough to approve on its own. */
export const MIN_CONFIDENCE = 0.6;
/** Smallest side, in pixels, that still lets a person read the ticket. */
export const MIN_IMAGE_SIDE = 320;

const STOPWORDS = new Set(["de", "del", "la", "las", "el", "los", "en", "y", "a", "the", "vs", "con", "por", "tour", "show"]);

function tokens(s: string): string[] {
  return normalize(s)
    .replace(/[^a-z0-9ñ ]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

/**
 * Share of the declared event's meaningful words found in what was read (0..1). Printed names
 * are often shorter or longer than ours ("JOAQUINA RIOS" vs "Joaquina Ríos: Fuego Lento"), so
 * the best match over the event name and its aliases wins.
 */
export function eventNameMatch(read: string, declared: string, aliases: string[] = []): number {
  const r = new Set(tokens(read));
  if (r.size === 0) return 0;
  let best = 0;
  for (const candidate of [declared, ...aliases]) {
    const d = tokens(candidate);
    if (d.length === 0) continue;
    const hits = d.filter((t) => r.has(t)).length;
    // Either most of our words are printed, or most printed words are ours.
    const score = Math.max(hits / d.length, hits / r.size);
    best = Math.max(best, score);
  }
  return best;
}

/** Calendar day of an ISO instant in Chile. */
export function chileDay(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

/** Days between two YYYY-MM-DD dates (absolute). */
function dayGap(a: string, b: string): number {
  return Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000;
}

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

export function decide(input: VerificationInput): VerificationResult {
  const { declared, duplicates, reading } = input;
  const reasons: string[] = [];
  let risk = 0;
  let decision: Decision = "aprobada";
  const escalate = (to: Decision) => {
    if (to === "rechazada" || (to === "revision" && decision === "aprobada")) decision = to;
  };

  // 1. Code ------------------------------------------------------------------------------------
  const codigo: VerificationStep = input.codeFound
    ? { id: "codigo", label: "Código QR", status: "ok", detail: "Leímos el código de la entrada." }
    : { id: "codigo", label: "Código QR", status: "alerta", detail: "No pudimos leer un código QR. Una persona lo revisa." };
  if (!input.codeFound) {
    risk += 20;
    reasons.push("No pudimos leer el código QR de la entrada.");
    escalate("revision");
  }

  // 2. Duplicates ------------------------------------------------------------------------------
  let duplicados: VerificationStep = { id: "duplicados", label: "Publicada una sola vez", status: "ok", detail: "Esta entrada no está publicada en otra parte de Revent." };
  if (duplicates.codeListedBySelf) {
    risk = 100;
    reasons.unshift("Ya publicaste esta misma entrada.");
    duplicados = { ...duplicados, status: "error", detail: "Ya tienes esta entrada publicada." };
    escalate("rechazada");
  } else if (duplicates.codeListedByOther) {
    risk = 100;
    reasons.unshift("Esta entrada ya está publicada por otra persona: el mismo código no se puede vender dos veces.");
    duplicados = { ...duplicados, status: "error", detail: "El mismo código ya está publicado por otra persona." };
    escalate("rechazada");
  } else if (duplicates.nearImage) {
    risk += 45;
    reasons.push("La imagen es casi igual a otra entrada ya publicada.");
    duplicados = { ...duplicados, status: "alerta", detail: "Se parece mucho a otra entrada publicada. Una persona lo revisa." };
    escalate("revision");
  }

  // 3. Data: is it a ticket, for this event, this day, at this price -----------------------------
  let datos: VerificationStep = { id: "datos", label: "Evento, fecha y precio", status: "ok", detail: "Coinciden con lo que publicaste." };
  const datosIssues: string[] = [];
  let datosStatus: StepStatus = "ok";
  if (!reading) {
    risk += 15;
    reasons.push("La revisión automática no estuvo disponible.");
    datosIssues.push("No pudimos leerla automáticamente: una persona la revisa.");
    datosStatus = "alerta";
    escalate("revision");
  } else if (!reading.isTicket) {
    risk = Math.max(risk, 90);
    reasons.push("El archivo no parece una entrada.");
    datosIssues.push("El archivo no parece una entrada.");
    datosStatus = "error";
    escalate("rechazada");
  } else {
    if (reading.eventName) {
      const match = eventNameMatch(reading.eventName, declared.eventName, declared.eventAliases);
      if (match < 0.34 && reading.confidence >= MIN_CONFIDENCE) {
        risk = Math.max(risk, 85);
        reasons.push(`La entrada dice "${reading.eventName}", que no coincide con ${declared.eventName}.`);
        datosIssues.push("El evento de la entrada no coincide.");
        datosStatus = "error";
        escalate("rechazada");
      } else if (match < 0.5) {
        risk += 25;
        reasons.push("No estamos seguros de que la entrada sea de este evento.");
        datosIssues.push("No calza del todo el nombre del evento.");
        if (datosStatus === "ok") datosStatus = "alerta";
        escalate("revision");
      }
    }
    if (reading.eventDate) {
      const gap = dayGap(reading.eventDate, chileDay(declared.eventStartsAt));
      // Shows after midnight are often printed with the next day: one day of slack.
      if (gap > 1 && reading.confidence >= MIN_CONFIDENCE) {
        risk = Math.max(risk, 85);
        reasons.push(`La fecha de la entrada (${reading.eventDate}) no es la del evento.`);
        datosIssues.push("La fecha no coincide.");
        datosStatus = "error";
        escalate("rechazada");
      }
    }
    if (reading.price !== null && reading.price > 0 && declared.paidPrice > Math.round(reading.price * PAID_PRICE_TOLERANCE)) {
      risk += 25;
      reasons.push("Declaraste haber pagado bastante más que el precio impreso en la entrada.");
      datosIssues.push("El precio que declaraste es mayor al de la entrada.");
      if (datosStatus === "ok") datosStatus = "alerta";
      escalate("revision");
    }
    if (reading.confidence < MIN_CONFIDENCE) {
      risk += 15;
      reasons.push("La imagen no se lee con suficiente claridad.");
      datosIssues.push("No se lee del todo bien.");
      if (datosStatus === "ok") datosStatus = "alerta";
      escalate("revision");
    }
  }
  if (Math.min(input.image.width, input.image.height) < MIN_IMAGE_SIDE) {
    risk += 10;
    reasons.push("La imagen es muy pequeña para revisarla bien.");
    datosIssues.push("La imagen es muy pequeña.");
    if (datosStatus === "ok") datosStatus = "alerta";
    escalate("revision");
  }
  if (datosIssues.length) datos = { ...datos, status: datosStatus, detail: datosIssues.join(" ") };

  // 4. Edits -----------------------------------------------------------------------------------
  let edicion: VerificationStep = { id: "edicion", label: "Sin señales de edición", status: "ok", detail: "No vimos partes pegadas ni texto cambiado." };
  if (reading && reading.isTicket && reading.editSignals.length > 0) {
    risk += 35;
    reasons.push(`Posible edición: ${reading.editSignals[0]}`);
    edicion = { ...edicion, label: "Señales de edición", status: "alerta", detail: "Vimos algo que podría estar editado. Una persona lo revisa." };
    escalate("revision");
  } else if (!reading || !reading.isTicket) {
    edicion = { ...edicion, status: reading ? "error" : "alerta", detail: reading ? "No aplica: el archivo no es una entrada." : "Pendiente de revisión manual." };
  }

  const riskScore = decision === "aprobada" ? clamp(Math.min(risk, 30)) : decision === "revision" ? clamp(Math.max(risk, 31)) : clamp(Math.max(risk, 80));
  return { decision, riskScore, reasons, steps: [codigo, duplicados, datos, edicion] };
}

/** What the seller sees after verification, in one line. */
export function decisionHeadline(d: Decision): string {
  switch (d) {
    case "aprobada":
      return "Entrada verificada y publicada";
    case "revision":
      return "Tu entrada quedó en revisión";
    case "rechazada":
      return "No pudimos publicar tu entrada";
  }
}
