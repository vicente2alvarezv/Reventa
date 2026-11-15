"use client";

/**
 * In-app notices for real accounts (0011_checkout.sql): an offer arrived, a ticket sold, a payment
 * was released… One shared poll (every 30 s while the page is visible) feeds the list in Mi perfil
 * and the dot on the tab bar.
 */
import { useSyncExternalStore } from "react";
import { browserClient } from "@/lib/db/browser";

export interface Notice {
  id: number;
  kind: string;
  title: string;
  body: string;
  href: string;
  created_at: string;
  read_at: string | null;
}

let notices: Notice[] | null = null;
const listeners = new Set<() => void>();
let timer: number | undefined;

function emit(next: Notice[] | null) {
  notices = next;
  listeners.forEach((l) => l());
}

export async function reloadNotices() {
  const sb = browserClient();
  if (!sb) return;
  const { data: session } = await sb.auth.getSession();
  if (!session.session) return emit(null);
  const { data, error } = await sb.rpc("my_notifications");
  if (!error) emit((data as Notice[] | null) ?? []);
}

export async function markNoticesRead() {
  const sb = browserClient();
  if (!sb || !notices?.some((n) => !n.read_at)) return;
  const now = new Date().toISOString();
  await sb.rpc("mark_notifications_read");
  emit((notices ?? []).map((n) => (n.read_at ? n : { ...n, read_at: now })));
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (timer === undefined) {
    const tick = () => {
      if (document.visibilityState === "visible") void reloadNotices();
    };
    tick();
    timer = window.setInterval(tick, 30_000);
    document.addEventListener("visibilitychange", tick);
  }
  return () => {
    listeners.delete(cb);
  };
}

const NONE: Notice[] | null = null;

/** `null` while loading, signed out, or in the demo. */
export function useNotices(): Notice[] | null {
  return useSyncExternalStore(
    subscribe,
    () => notices,
    () => NONE,
  );
}

export function useUnreadCount(): number {
  const list = useNotices();
  return list ? list.filter((n) => !n.read_at).length : 0;
}
