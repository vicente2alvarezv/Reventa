"use client";

/**
 * Per-order chat and review. Real orders use the SQL functions of 0012 (the database masks contact
 * data and decides who may write); demo purchases keep both in this browser, with a canned seller
 * reply so the conversation can be shown.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { browserClient } from "@/lib/db/browser";
import { hasContact, maskContact, type ChatMessage } from "@/lib/domain/chat";
import type { OrderView } from "@/lib/domain/orders";
import { createLocalStore } from "@/lib/local-store";

export type ExtraResult = { ok: true; masked?: boolean } | { ok: false; error: string };

const MESSAGES: Record<string, string> = {
  sesion: "Tu sesión expiró. Vuelve a entrar.",
  no_encontrada: "No encontramos esa compra.",
  chat_cerrado: "Esta conversación ya está cerrada.",
  mensaje_invalido: "Escribe un mensaje de hasta 500 caracteres.",
  limite: "Enviaste muchos mensajes seguidos. Espera un rato.",
  aun_no: "Podrás calificar cuando la compra esté completada, después del evento.",
  nota_invalida: "Elige de 1 a 5 estrellas.",
  ya_opinaste: "Ya calificaste esta compra.",
  respuesta_corta: "Escribe tu respuesta.",
};
const explain = (m?: string) => (m && MESSAGES[m.trim()]) || "No pudimos completar la acción. Intenta de nuevo.";

/* Chat ------------------------------------------------------------------------------------------- */

const demoChats = createLocalStore<Record<string, ChatMessage[]>>("revent.chat.v1", {});
const DEMO_REPLIES = [
  "¡Hola! Sí, todo en orden con la entrada. Cualquier cosa me escribes por aquí.",
  "Perfecto. Recuerda que el pago queda retenido hasta después del evento, así que los dos estamos protegidos.",
  "Dale, que lo pases muy bien.",
];

function pushDemo(orderId: string, message: ChatMessage) {
  const all = demoChats.read();
  demoChats.write({ ...all, [orderId]: [...(all[orderId] ?? []), message] });
}

export function useOrderChat(order: OrderView, open: boolean): { messages: ChatMessage[] | null; reload: () => Promise<void> } {
  const demo = demoChats.use();
  const [rows, setRows] = useState<ChatMessage[] | null>(null);
  const real = order.source === "real";

  const reload = useCallback(async () => {
    const sb = browserClient();
    if (!sb || !real) return;
    const { data, error } = await sb.rpc("order_chat", { p_order: order.id });
    if (error) return;
    setRows(((data as { id: number; mine: boolean; body: string; masked: boolean; created_at: string }[] | null) ?? []).map((m) => ({ id: String(m.id), mine: m.mine, body: m.body, masked: m.masked, at: Date.parse(m.created_at) })));
  }, [order.id, real]);

  useEffect(() => {
    if (!open || !real) return;
    const tick = () => {
      if (document.visibilityState === "visible") void reload();
    };
    tick();
    const id = window.setInterval(tick, 8000);
    return () => window.clearInterval(id);
  }, [open, real, reload]);

  return { messages: real ? rows : (demo[order.id] ?? []), reload };
}

export async function sendOrderMessage(order: OrderView, text: string): Promise<ExtraResult> {
  const body = text.trim();
  if (body.length < 1 || body.length > 500) return { ok: false, error: MESSAGES.mensaje_invalido };
  if (order.source === "demo") {
    const now = Date.now();
    pushDemo(order.id, { id: `m-${now}`, mine: true, body: maskContact(body), masked: hasContact(body), at: now });
    const sent = (demoChats.read()[order.id] ?? []).filter((m) => m.mine).length;
    window.setTimeout(() => {
      pushDemo(order.id, { id: `m-${Date.now()}`, mine: false, body: DEMO_REPLIES[Math.min(sent, DEMO_REPLIES.length) - 1], masked: false, at: Date.now() });
    }, 2500);
    return { ok: true, masked: hasContact(body) };
  }
  const sb = browserClient();
  if (!sb) return { ok: false, error: explain() };
  const { data, error } = await sb.rpc("send_order_message", { p_order: order.id, p_body: body });
  if (error) return { ok: false, error: explain(error.message) };
  return { ok: true, masked: data === true };
}

/* Reviews ---------------------------------------------------------------------------------------- */

export interface OrderReview {
  rating: number;
  comment: string;
  reply: string | null;
}

const demoReviews = createLocalStore<Record<string, OrderReview>>("revent.resenas.v1", {});
let realReviews: Record<string, OrderReview> | null = null;
let loading = false;
const listeners = new Set<() => void>();

async function reloadReviews() {
  const sb = browserClient();
  if (!sb || loading) return;
  loading = true;
  const { data, error } = await sb.rpc("my_reviews");
  loading = false;
  if (error) return;
  const next: Record<string, OrderReview> = {};
  for (const r of (data as { order_id: string; rating: number; comment: string; seller_reply: string | null }[] | null) ?? []) {
    next[r.order_id] = { rating: r.rating, comment: r.comment, reply: r.seller_reply };
  }
  realReviews = next;
  listeners.forEach((l) => l());
}

/** The review of this order, `null` when there is none yet, `undefined` while loading. */
export function useOrderReview(order: OrderView): OrderReview | null | undefined {
  const demo = demoReviews.use();
  const real = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => realReviews,
    () => null,
  );
  useEffect(() => {
    if (order.source === "real" && realReviews === null) void reloadReviews();
  }, [order.source]);
  if (order.source === "demo") return demo[order.id] ?? null;
  return real === null ? undefined : (real[order.id] ?? null);
}

export async function leaveReview(order: OrderView, rating: number, comment: string): Promise<ExtraResult> {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { ok: false, error: MESSAGES.nota_invalida };
  if (order.source === "demo") {
    demoReviews.write({ ...demoReviews.read(), [order.id]: { rating, comment: maskContact(comment.trim()).slice(0, 500), reply: null } });
    return { ok: true };
  }
  const sb = browserClient();
  if (!sb) return { ok: false, error: explain() };
  const { error } = await sb.rpc("leave_review", { p_order: order.id, p_rating: rating, p_comment: comment.trim() });
  if (error) return { ok: false, error: explain(error.message) };
  await reloadReviews();
  return { ok: true };
}

export async function replyReview(order: OrderView, reply: string): Promise<ExtraResult> {
  const sb = browserClient();
  if (!sb || order.source !== "real") return { ok: false, error: explain() };
  const { error } = await sb.rpc("reply_review", { p_order: order.id, p_reply: reply.trim() });
  if (error) return { ok: false, error: explain(error.message) };
  await reloadReviews();
  return { ok: true };
}
