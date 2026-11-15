"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { markNoticesRead, useNotices } from "@/lib/notifications";
import { useClock } from "@/lib/use-clock";

function ago(iso: string, now: number): string {
  if (!now) return "";
  const m = Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000));
  if (m < 1) return "recién";
  if (m < 60) return `hace ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? "ayer" : `hace ${d} días`;
}

/** Mi perfil → Avisos. Shown only when there is something to tell; opening the page marks them read. */
export function NotificationsPanel() {
  const id = useId();
  const notices = useNotices();
  const now = useClock();
  const [all, setAll] = useState(false);
  // What was unread when the page opened stays highlighted during this visit.
  const [fresh, setFresh] = useState<Set<number> | null>(null);

  useEffect(() => {
    if (!notices || fresh) return;
    const unread = new Set(notices.filter((n) => !n.read_at).map((n) => n.id));
    const t = window.setTimeout(() => {
      setFresh(unread);
      void markNoticesRead();
    }, 1500);
    return () => window.clearTimeout(t);
  }, [notices, fresh]);

  if (!notices || notices.length === 0) return null;
  const shown = all ? notices : notices.slice(0, 4);
  const isNew = (n: { id: number; read_at: string | null }) => !n.read_at || !!fresh?.has(n.id);

  return (
    <section id="avisos" className="calma scroll-mt-24" aria-labelledby={`${id}-avisos`}>
      <div className="mx-auto max-w-3xl px-4 pt-10 sm:px-6">
        <h2 id={`${id}-avisos`} className="display text-2xl text-ultramar sm:text-3xl">
          Avisos
        </h2>
        <ul className="mt-5 divide-y divide-linea rounded-control bg-blanco">
          {shown.map((n) => (
            <li key={n.id}>
              <Link href={n.href} className="flex items-start gap-3 px-4 py-3.5 hover:bg-celeste-fondo">
                <span aria-hidden="true" className={`mt-1.5 size-2.5 shrink-0 rounded-full ${isNew(n) ? "bg-rosa" : "bg-linea"}`} />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="font-bold">
                      {n.title}
                      {isNew(n) && <span className="sr-only"> (nuevo)</span>}
                    </span>
                    <span className="text-xs text-tinta-suave">{ago(n.created_at, now)}</span>
                  </span>
                  <span className="mt-0.5 block text-sm text-tinta-suave">{n.body}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {notices.length > 4 && (
          <button type="button" onClick={() => setAll((v) => !v)} className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-ultramar underline underline-offset-4">
            {all ? "Ver menos" : `Ver los ${notices.length} avisos`}
          </button>
        )}
      </div>
    </section>
  );
}
