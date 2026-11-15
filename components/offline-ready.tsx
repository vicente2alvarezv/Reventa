"use client";

import { useEffect, useSyncExternalStore } from "react";

const subscribe = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
};

/**
 * Mis entradas works without signal: registers the service worker that keeps this page (public/sw.js)
 * and says so when the phone is offline. Only on the built site, never while developing.
 */
export function OfflineReady() {
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* private mode or blocked: the page still works online */
    });
  }, []);

  if (online) return null;
  return (
    <p role="status" className="mt-4 rounded-[14px] border border-white/25 bg-black/25 px-4 py-3 text-sm">
      <strong>Estás sin conexión.</strong> Estas son tus entradas guardadas en este teléfono: los códigos sirven igual. Lo demás se actualiza cuando vuelva la señal.
    </p>
  );
}
