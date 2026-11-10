"use client";

/** Tiny per-browser store for demo data (account, own listings). Replaced by Supabase in M2. */
import { useSyncExternalStore } from "react";

export function createLocalStore<T>(key: string, initial: T) {
  const listeners = new Set<() => void>();
  let cache: T | undefined;
  const read = (): T => {
    if (cache !== undefined) return cache;
    try {
      const raw = window.localStorage.getItem(key);
      cache = raw ? (JSON.parse(raw) as T) : initial;
    } catch {
      cache = initial;
    }
    return cache;
  };
  const write = (value: T) => {
    cache = value;
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* storage unavailable: keep in memory */
    }
    listeners.forEach((l) => l());
  };
  const use = () =>
    useSyncExternalStore(
      (cb) => {
        listeners.add(cb);
        return () => listeners.delete(cb);
      },
      read,
      () => initial,
    );
  return { read, write, use };
}

export interface Account {
  name: string;
  email: string;
  phone: string;
  createdAt: number;
}
export const accountStore = createLocalStore<Account | null>("revende.cuenta.v1", null);

export interface OwnListing {
  id: string;
  eventSlug: string;
  eventName: string;
  ticketType: string;
  price: number;
  createdAt: number;
}
export const ownListingsStore = createLocalStore<OwnListing[]>("revende.publicaciones.v1", []);
/** In the demo, verification "finishes" after this long. */
export const DEMO_VERIFY_MS = 8000;

export function publishOwnListing(input: Omit<OwnListing, "id" | "createdAt">) {
  const now = Date.now();
  ownListingsStore.write([{ ...input, id: `pub-${now.toString(36)}`, createdAt: now }, ...ownListingsStore.read()]);
}
