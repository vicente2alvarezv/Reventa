"use client";

import { useState } from "react";
import { useDevice } from "@/components/mobile/device";

/**
 * Instagram/Facebook/TikTok open links in their own browser, which does not keep
 * your session, saved cards or Google sign-in. Most of our visitors arrive that way,
 * so we tell them — once, gently — how to jump to their real browser.
 */
export function InAppBrowserNotice() {
  const device = useDevice();
  const [closed, setClosed] = useState(false);
  if (!device?.inApp || closed) return null;

  const browser = device.ios ? "Safari" : "Chrome";
  return (
    <div role="note" className="bg-rosa-suave text-tinta md:hidden">
      <div className="mx-auto flex max-w-6xl items-start gap-3 py-2.5 pl-4 pr-2 text-sm">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mt-0.5 shrink-0">
          <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <p className="min-w-0 flex-1">
          Estás en el navegador de {device.inApp}. Para pagar y guardar tu entrada, ábrela en {browser}: toca{" "}
          <span className="font-bold">{device.ios ? "···" : "⋮"}</span> y elige <span className="font-bold">Abrir en el navegador</span>.
        </p>
        <button
          type="button"
          onClick={() => setClosed(true)}
          className="-my-1 grid size-11 shrink-0 place-items-center rounded-full"
          aria-label="Cerrar aviso"
        >
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="m2 2 10 10M12 2 2 12" />
          </svg>
        </button>
      </div>
    </div>
  );
}
