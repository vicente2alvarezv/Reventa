"use client";

/**
 * Demo persistence for purchases: this browser only (localStorage).
 * In M3 this is replaced by `orders` + `escrow_transactions` behind Server Actions.
 */
import { useEffect, useSyncExternalStore } from "react";
import { advancePurchase, createPurchase, openDemoDispute, type NewPurchase, type Purchase } from "@/lib/domain/purchases";

const KEY = "revent.compras.v1";
const SEEDED_KEY = "revent.compras.ejemplos.v1";

let cache: Purchase[] | null = null;
const listeners = new Set<() => void>();

function read(): Purchase[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as Purchase[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function write(list: Purchase[]) {
  cache = list;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage unavailable: keep in memory */
  }
  listeners.forEach((l) => l());
}

function advance(list: Purchase[], now: number): Purchase[] {
  let changed = false;
  const next = list.map((p) => {
    const n = advancePurchase(p, now);
    if (n !== p) changed = true;
    return n;
  });
  return changed ? next : list;
}

function snapshot(): Purchase[] {
  if (cache === null) cache = advance(read(), Date.now());
  return cache;
}

const EMPTY: Purchase[] = [];

export function usePurchases(): Purchase[] {
  const list = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    snapshot,
    () => EMPTY,
  );
  useEffect(() => {
    const id = window.setInterval(() => {
      const current = snapshot();
      const next = advance(current, Date.now());
      if (next !== current) write(next);
    }, 1000);
    return () => window.clearInterval(id);
  }, []);
  return list;
}

function newId(): string {
  return `co-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function disputePurchase(id: string, reason: string) {
  const now = Date.now();
  write(snapshot().map((p) => (p.id === id ? openDemoDispute(p, reason, now) : p)));
}

export function buy(input: NewPurchase): Purchase {
  const p = createPurchase(input, Date.now(), newId());
  write([p, ...snapshot()]);
  return p;
}

/**
 * Seeds sample purchases once per browser so the demo shows every state.
 * One is already re-issued, one finishes re-issuing a few seconds after you arrive, one was refunded.
 */
export function seedExamples(examples: NewPurchase[], holder: string) {
  try {
    if (window.localStorage.getItem(SEEDED_KEY)) return;
    window.localStorage.setItem(SEEDED_KEY, "1");
  } catch {
    return;
  }
  const now = Date.now();
  const seeded = examples.map((e, i) => {
    const p = createPurchase({ ...e, holder, example: true }, now - (i === 1 ? 0 : 3 * 24 * 3600 * 1000), `ej-${i}-${now.toString(36)}`);
    return i === 1 ? p : advancePurchase(p, now);
  });
  write([...snapshot(), ...seeded]);
}
