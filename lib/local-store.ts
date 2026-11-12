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
  /** Result of the verification pipeline. Missing on listings saved before M2 (treated as published). */
  status?: "publicada" | "revision" | "rechazada" | "retirada";
  reasons?: string[];
  codeFingerprint?: string | null;
  phash?: string;
  /** Set when a reviewer decided in the demo review queue. */
  reviewedAt?: number;
}
export const ownListingsStore = createLocalStore<OwnListing[]>("revende.publicaciones.v1", []);

export function publishOwnListing(input: Omit<OwnListing, "id" | "createdAt">) {
  const now = Date.now();
  ownListingsStore.write([{ ...input, id: `pub-${now.toString(36)}`, createdAt: now }, ...ownListingsStore.read()]);
}

export function updateOwnListing(id: string, patch: Partial<OwnListing>) {
  ownListingsStore.write(ownListingsStore.read().map((l) => (l.id === id ? { ...l, ...patch } : l)));
}

/** Fingerprints of what this browser has listed and not withdrawn: the demo's duplicate memory. */
export function ownFingerprints(): { codeFingerprint: string | null; phash: string }[] {
  return ownListingsStore
    .read()
    .filter((l) => l.phash && l.status !== "rechazada" && l.status !== "retirada")
    .map((l) => ({ codeFingerprint: l.codeFingerprint ?? null, phash: l.phash! }));
}
