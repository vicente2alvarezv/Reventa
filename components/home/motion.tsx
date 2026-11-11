"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

/**
 * Shared play/pause for every auto-moving element on the page.
 * WCAG 2.2.2: anything that moves on its own for more than 5 s must be pausable.
 * Starts paused when the person prefers reduced motion.
 */
const MotionContext = createContext<{ paused: boolean; toggle: () => void }>({ paused: false, toggle: () => {} });

export function MotionProvider({ children }: { children: ReactNode }) {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => mq.matches && setPaused(true);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  return (
    <MotionContext.Provider value={{ paused, toggle: () => setPaused((p) => !p) }}>
      <div data-paused={paused ? "true" : "false"}>{children}</div>
    </MotionContext.Provider>
  );
}

export const useMotion = () => useContext(MotionContext);

export function MotionToggle({ className = "" }: { className?: string }) {
  const { paused, toggle } = useMotion();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={paused}
      className={`inline-flex min-h-10 max-md:min-h-11 items-center gap-2 rounded-full border border-white/35 px-3.5 text-sm font-semibold hover:border-white ${className}`}
    >
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="currentColor">
        {paused ? <path d="M3 1.5v11l9-5.5z" /> : <path d="M3 1.5h3v11H3zM8 1.5h3v11H8z" />}
      </svg>
      {paused ? "Reanudar movimiento" : "Pausar movimiento"}
    </button>
  );
}

/** Cycles through items every `ms`, honoring the shared pause. */
export function useRotation(length: number, ms = 3800) {
  const { paused } = useMotion();
  const [index, setIndex] = useState(0);
  // A timeout per index, so a manual swipe gets a full interval before the next auto-advance.
  useEffect(() => {
    if (paused || length < 2) return;
    const id = window.setTimeout(() => setIndex((i) => (i + 1) % length), ms);
    return () => window.clearTimeout(id);
  }, [paused, length, ms, index]);
  return [index, setIndex] as const;
}
