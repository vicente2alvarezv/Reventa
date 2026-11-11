"use client";

import { useEffect, useState } from "react";
import { useDevice } from "@/components/mobile/device";
import { BRAND } from "@/lib/brand";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/**
 * "Add Revent to your Home Screen" card, phones only.
 * iPhone has no install prompt, so we show the three Safari steps;
 * Android Chrome gets a real install button via beforeinstallprompt.
 */
export function InstallHint() {
  const device = useDevice();
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPromptEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (!device || device.standalone || closed) return null;
  const showIos = device.iosSafari;
  const showAndroid = !!promptEvent;
  if (!showIos && !showAndroid) return null;

  return (
    <section aria-label={`Instalar ${BRAND.name}`} className="relative mt-6 rounded-control bg-blanco p-5 pr-12 text-tinta md:hidden">
      <button
        type="button"
        onClick={() => setClosed(true)}
        aria-label="Cerrar"
        className="absolute right-1 top-1 grid size-11 place-items-center rounded-full text-tinta-suave"
      >
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="m2 2 10 10M12 2 2 12" />
        </svg>
      </button>
      <p className="font-bold text-ultramar">Ten {BRAND.name} como app en tu celular</p>
      <p className="mt-1 text-sm text-tinta-suave">Abre tus entradas con un toque, sin buscar el link de nuevo.</p>
      {showAndroid ? (
        <button
          type="button"
          onClick={async () => {
            await promptEvent.prompt();
            setPromptEvent(null);
          }}
          className="mt-4 h-11 rounded-control bg-ultramar px-4 font-bold text-blanco"
        >
          Instalar {BRAND.name}
        </button>
      ) : (
        <ol className="mt-4 grid gap-2 text-sm">
          <li className="flex items-center gap-3">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-celeste-fondo font-bold text-ultramar">1</span>
            <span>
              Toca <span className="font-bold">Compartir</span>
              <svg aria-label="(ícono de compartir)" role="img" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mx-1 inline align-[-3px]">
                <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              en Safari
            </span>
          </li>
          <li className="flex items-center gap-3">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-celeste-fondo font-bold text-ultramar">2</span>
            <span>
              Elige <span className="font-bold">Agregar a inicio</span>
            </span>
          </li>
          <li className="flex items-center gap-3">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-celeste-fondo font-bold text-ultramar">3</span>
            <span>
              Toca <span className="font-bold">Agregar</span>
            </span>
          </li>
        </ol>
      )}
    </section>
  );
}
