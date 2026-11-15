"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Stars } from "@/components/trust";
import { MASK_NOTICE } from "@/lib/domain/chat";
import type { OrderView } from "@/lib/domain/orders";
import { leaveReview, replyReview, sendOrderMessage, useOrderChat, useOrderReview } from "@/lib/order-extras";

type Tone = "dark" | "light";

const CHAT_STATES: OrderView["state"][] = ["held", "reissued", "transferred", "checked_in", "disputed"];

/**
 * What a purchase or a sale carries besides its state: the private chat with the other party
 * (while the payment is held) and the review (once the order is completed).
 */
export function OrderExtras({ order, tone }: { order: OrderView; tone: Tone }) {
  const chat = CHAT_STATES.includes(order.state);
  const review = order.state === "released";
  if (!chat && !review) return null;
  return (
    <div className={`mt-4 border-t pt-3 ${tone === "dark" ? "border-white/20" : "border-linea"}`}>
      {chat && <Chat order={order} tone={tone} />}
      {review && <Review order={order} tone={tone} />}
    </div>
  );
}

/* Chat ------------------------------------------------------------------------------------------- */

function Chat({ order, tone }: { order: OrderView; tone: Tone }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [warned, setWarned] = useState(false);
  const [pending, start] = useTransition();
  const { messages, reload } = useOrderChat(order, open);
  const end = useRef<HTMLLIElement>(null);
  const count = messages?.length ?? 0;
  const dark = tone === "dark";

  useEffect(() => {
    if (open) end.current?.scrollIntoView({ block: "nearest" });
  }, [open, count]);

  const who = order.role === "comprador" ? "el vendedor" : "el comprador";

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`${id}-chat`}
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex min-h-11 items-center gap-2 text-sm font-semibold underline underline-offset-4 ${dark ? "" : "text-ultramar"}`}
      >
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path d="M2 3.5A1.5 1.5 0 0 1 3.5 2h9A1.5 1.5 0 0 1 14 3.5v6A1.5 1.5 0 0 1 12.5 11H7l-3.5 3v-3A1.5 1.5 0 0 1 2 9.5z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
        {open ? "Cerrar mensajes" : `Escribirle a ${order.counterpart}`}
      </button>

      {open && (
        <div id={`${id}-chat`} className={`mt-2 rounded-[16px] p-3 ${dark ? "bg-black/25" : "bg-hielo"}`}>
          <p className={`text-xs ${dark ? "text-white/80" : "text-tinta-suave"}`}>
            Conversación privada con {who}. No compartas teléfono, correo ni redes: los ocultamos para que el trato siga protegido.
            {order.source === "demo" && " En la demostración el vendedor responde solo."}
          </p>
          <ul className="mt-3 grid max-h-64 gap-2 overflow-y-auto" aria-label={`Mensajes con ${order.counterpart}`} aria-live="polite">
            {messages === null && <li className="h-8" aria-busy="true" />}
            {messages?.length === 0 && <li className={`text-sm ${dark ? "text-white/80" : "text-tinta-suave"}`}>Aún no hay mensajes.</li>}
            {messages?.map((m) => (
              <li key={m.id} className={`flex ${m.mine ? "justify-end" : "justify-start"}`}>
                <p
                  className={`max-w-[85%] rounded-[14px] px-3 py-2 text-sm [overflow-wrap:anywhere] ${
                    m.mine ? "bg-ultramar text-blanco" : dark ? "bg-white text-[#0e0f2e]" : "bg-blanco text-tinta"
                  }`}
                >
                  <span className="sr-only">{m.mine ? "Tú: " : `${order.counterpart}: `}</span>
                  {m.body}
                </p>
              </li>
            ))}
            <li ref={end} aria-hidden="true" />
          </ul>
          {warned && (
            <p role="status" className={`mt-2 rounded-[10px] px-3 py-2 text-xs font-semibold ${dark ? "bg-[#3a2a12] text-[#ffe2a8]" : "bg-rosa-suave text-tinta"}`}>
              {MASK_NOTICE}
            </p>
          )}
          {error && (
            <p role="alert" className={`mt-2 rounded-[10px] px-3 py-2 text-xs font-semibold ${dark ? "bg-[#4a1630] text-[#ffc2d4]" : "bg-rosa-suave text-tinta"}`}>
              {error}
            </p>
          )}
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!text.trim()) return;
              start(async () => {
                setError("");
                const r = await sendOrderMessage(order, text);
                if (!r.ok) return setError(r.error);
                setText("");
                setWarned(!!r.masked);
                await reload();
              });
            }}
          >
            <label htmlFor={`${id}-msg`} className="sr-only">
              Mensaje para {order.counterpart}
            </label>
            <input
              id={`${id}-msg`}
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={500}
              autoComplete="off"
              placeholder="Escribe un mensaje"
              className={`h-11 min-w-0 flex-1 rounded-full px-4 text-base text-tinta ${dark ? "bg-white" : "border border-linea bg-blanco"}`}
            />
            <button type="submit" disabled={pending || !text.trim()} className={`h-11 shrink-0 rounded-full px-4 font-bold disabled:opacity-60 ${dark ? "cromo" : "bg-ultramar text-blanco"}`}>
              Enviar
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

/* Review ----------------------------------------------------------------------------------------- */

const RATING_WORDS = ["", "Muy mala", "Mala", "Regular", "Buena", "Excelente"];

function Review({ order, tone }: { order: OrderView; tone: Tone }) {
  const id = useId();
  const review = useOrderReview(order);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [reply, setReply] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const dark = tone === "dark";
  const soft = dark ? "text-white/85" : "text-tinta-suave";

  if (review === undefined) return <div className="h-11" aria-busy="true" />;

  if (review) {
    return (
      <div className="text-sm">
        <p className="flex flex-wrap items-center gap-2 font-bold">
          {order.role === "comprador" ? "Tu reseña" : `Reseña de ${order.counterpart}`}
          <span className={dark ? "[&_span]:text-white" : ""}>
            <Stars value={review.rating} />
          </span>
        </p>
        {review.comment && <p className={`mt-1 ${soft}`}>«{review.comment}»</p>}
        {review.reply && (
          <p className={`mt-2 border-l-2 pl-3 ${dark ? "border-white/40" : "border-linea"} ${soft}`}>
            {order.role === "vendedor" ? "Tu respuesta" : `Respuesta de ${order.counterpart}`}: {review.reply}
          </p>
        )}
        {order.role === "vendedor" && !review.reply && order.source === "real" && (
          <form
            className="mt-3 flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                setError("");
                const r = await replyReview(order, reply);
                if (!r.ok) setError(r.error);
              });
            }}
          >
            <label htmlFor={`${id}-respuesta`} className="sr-only">
              Tu respuesta a la reseña
            </label>
            <input id={`${id}-respuesta`} value={reply} onChange={(e) => setReply(e.target.value)} maxLength={500} placeholder="Responder (se publica en tu perfil)" className="h-11 min-w-0 flex-1 rounded-control border border-linea bg-blanco px-3 text-base text-tinta" />
            <button type="submit" disabled={pending || reply.trim().length < 3} className="h-11 rounded-control bg-ultramar px-4 font-bold text-blanco disabled:opacity-60">
              Responder
            </button>
          </form>
        )}
        {error && (
          <p role="alert" className="mt-2 font-semibold">
            {error}
          </p>
        )}
      </div>
    );
  }

  if (order.role !== "comprador") return null;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setError("");
          const r = await leaveReview(order, rating, comment);
          if (!r.ok) setError(r.error);
        });
      }}
    >
      <fieldset>
        <legend className="text-sm font-bold">¿Cómo te fue con {order.counterpart}?</legend>
        <div className="mt-1 flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="grid size-11 cursor-pointer place-items-center rounded-full has-[:focus-visible]:outline has-[:focus-visible]:outline-2">
              <input type="radio" name={`${id}-nota`} value={n} checked={rating === n} onChange={() => setRating(n)} className="sr-only" />
              <span className="sr-only">
                {n} {n === 1 ? "estrella" : "estrellas"}: {RATING_WORDS[n]}
              </span>
              <svg aria-hidden="true" width="26" height="26" viewBox="0 0 16 16">
                <path d="M8 1.2l2 4.3 4.7.5-3.5 3.2 1 4.6L8 11.5l-4.2 2.3 1-4.6L1.3 6l4.7-.5z" fill={n <= rating ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
              </svg>
            </label>
          ))}
          <span className={`ml-2 text-sm ${soft}`} aria-hidden="true">
            {RATING_WORDS[rating]}
          </span>
        </div>
      </fieldset>
      <label htmlFor={`${id}-comentario`} className="mt-2 block text-sm font-bold">
        Cuéntale a otros compradores <span className={`font-normal ${soft}`}>(opcional)</span>
      </label>
      <textarea
        id={`${id}-comentario`}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        rows={2}
        maxLength={500}
        className={`mt-1 block w-full rounded-[12px] px-3 py-2 text-base text-tinta ${dark ? "bg-white" : "border border-linea bg-blanco"}`}
      />
      <p className={`mt-1 text-xs ${soft}`}>
        {order.source === "demo" ? "En la demostración tu reseña queda solo en este navegador." : "Se publica en el perfil del vendedor con tu nombre e inicial. Nunca tu correo ni tu teléfono."}
      </p>
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold">
          {error}
        </p>
      )}
      <button type="submit" disabled={pending || rating === 0} className={`mt-3 h-11 rounded-full px-5 font-bold disabled:opacity-60 ${dark ? "cromo" : "bg-ultramar text-blanco"}`}>
        {pending ? "Enviando…" : "Publicar reseña"}
      </button>
    </form>
  );
}
