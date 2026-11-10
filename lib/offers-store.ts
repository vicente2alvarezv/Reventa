"use client";

/**
 * Demo persistence for offers: this browser only (localStorage).
 * In M3 this is replaced by the `offers` table behind Server Actions.
 */
import { useEffect, useSyncExternalStore } from "react";
import { applySellerAnswer, createOffer, expire, type Offer } from "@/lib/domain/offers";

const KEY = "revende.ofertas.v1";
/** In the demo the "seller" answers on their own after a few seconds. */
export const DEMO_ANSWER_MS = 12_000;

let cache: Offer[] | null = null;
const listeners = new Set<() => void>();

function read(): Offer[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as Offer[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function write(list: Offer[]) {
  cache = list;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage unavailable: keep in memory */
  }
  listeners.forEach((l) => l());
}

/** Applies time-based transitions (demo seller answer, expirations). */
function advance(list: Offer[], now: number): Offer[] {
  let changed = false;
  const next = list.map((o) => {
    let n = expire(o, now);
    if (n.status === "pendiente" && now - n.updatedAt >= DEMO_ANSWER_MS) n = applySellerAnswer(n, now);
    if (n !== o) changed = true;
    return n;
  });
  return changed ? next : list;
}

function snapshot(): Offer[] {
  if (cache === null) cache = advance(read(), Date.now());
  return cache;
}

const EMPTY: Offer[] = [];

export function useOffers(): Offer[] {
  const list = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    snapshot,
    () => EMPTY,
  );
  // Re-evaluate timers every second while anything is open.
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

export function saveOffer(offer: Offer) {
  write([offer, ...snapshot().filter((o) => o.id !== offer.id)]);
}

export function updateOffer(id: string, fn: (o: Offer) => Offer) {
  write(snapshot().map((o) => (o.id === id ? fn(o) : o)));
}

export function newOfferId(): string {
  return `of-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function sendOffer(input: Parameters<typeof createOffer>[0]): Offer {
  const offer = createOffer(input, Date.now(), newOfferId());
  saveOffer(offer);
  return offer;
}
