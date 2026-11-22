"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { askSupport } from "@/app/ayuda/actions";
import type { SupportReply } from "@/lib/domain/support";

interface Turn {
  id: number;
  role: "user" | "assistant";
  text: string;
  link?: SupportReply["link"];
}

const STARTERS = ["¿Qué pasa con mi plata después de pagar?", "¿Cómo compro en Marejada?", "¿Cuánto cobra Revent?"];

/** Ask-anything box of the help centre. Answers come from the help entries (worded by AI when enabled). */
export function SupportChat() {
  const id = useId();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const end = useRef<HTMLLIElement>(null);
  const next = useRef(0);

  useEffect(() => {
    if (turns.length) end.current?.scrollIntoView({ block: "nearest" });
  }, [turns.length, pending]);

  const ask = (question: string) => {
    const q = question.trim();
    if (q.length < 2 || pending) return;
    const history = turns.map((t) => ({ role: t.role, text: t.text }));
    setTurns((t) => [...t, { id: next.current++, role: "user", text: q }]);
    setText("");
    setError("");
    start(async () => {
      const r = await askSupport({ question: q, history }).catch(() => null);
      if (!r || !r.ok) return setError(r?.error ?? "No pudimos responder ahora. Revisa las preguntas frecuentes más abajo.");
      setTurns((t) => [...t, { id: next.current++, role: "assistant", text: r.reply.text, link: r.reply.link }]);
    });
  };

  return (
    <section aria-labelledby={`${id}-titulo`} className="rounded-control bg-blanco p-5">
      <h2 id={`${id}-titulo`} className="text-lg font-bold">
        Pregúntale al asistente
      </h2>
      <p className="mt-1 text-sm text-tinta-suave">Responde al tiro con la información de esta página. No ve tu cuenta ni tus compras: para un problema con una entrada, repórtalo desde Mis entradas.</p>

      {turns.length === 0 ? (
        <ul className="mt-4 flex flex-wrap gap-2" aria-label="Preguntas de ejemplo">
          {STARTERS.map((s) => (
            <li key={s}>
              <button type="button" onClick={() => ask(s)} className="min-h-11 rounded-full border-2 border-linea px-4 text-left text-sm font-semibold text-ultramar hover:border-ultramar">
                {s}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="mt-4 grid max-h-[26rem] gap-3 overflow-y-auto" aria-label="Conversación con el asistente" aria-live="polite">
          {turns.map((t) => (
            <li key={t.id} className={`flex ${t.role === "user" ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[88%] rounded-[16px] px-4 py-2.5 [overflow-wrap:anywhere] ${t.role === "user" ? "bg-ultramar text-blanco" : "bg-hielo text-tinta"}`}>
                <span className="sr-only">{t.role === "user" ? "Tú: " : "Asistente: "}</span>
                <p className="whitespace-pre-line">{t.text}</p>
                {t.link && (
                  <Link href={t.link.href} className="mt-2 inline-flex min-h-11 items-center font-semibold text-ultramar underline underline-offset-4">
                    {t.link.label}
                  </Link>
                )}
              </div>
            </li>
          ))}
          {pending && (
            <li className="flex justify-start">
              <p className="rounded-[16px] bg-hielo px-4 py-2.5 text-tinta-suave">Escribiendo…</p>
            </li>
          )}
          <li ref={end} aria-hidden="true" />
        </ul>
      )}

      {error && (
        <p role="alert" className="mt-3 rounded-control bg-rosa-suave px-4 py-2 text-sm font-semibold">
          {error}
        </p>
      )}

      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          ask(text);
        }}
      >
        <label htmlFor={`${id}-pregunta`} className="sr-only">
          Tu pregunta
        </label>
        <input
          id={`${id}-pregunta`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={500}
          autoComplete="off"
          placeholder="Escribe tu pregunta"
          className="h-12 min-w-0 flex-1 rounded-control border-2 border-linea bg-blanco px-4 text-base focus:border-ultramar focus:outline-none"
        />
        <button type="submit" disabled={pending || text.trim().length < 2} className="h-12 shrink-0 rounded-control bg-ultramar px-5 font-bold text-blanco disabled:opacity-60">
          Preguntar
        </button>
      </form>
      <p className="mt-2 text-xs text-tinta-suave">No escribas contraseñas, códigos de ingreso ni datos de tarjeta.</p>
    </section>
  );
}
