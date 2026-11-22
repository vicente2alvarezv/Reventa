"use client";

import { useId, useRef, useState } from "react";
import { formatCLP } from "@/lib/domain/pricing";
import { trackClick } from "@/lib/track";

export interface SecurePrice {
  price: number;
  fee: number;
  total: number;
}

function Check() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" className="mt-0.5 shrink-0">
      <circle cx="8" cy="8" r="8" fill="#2de2d0" />
      <path d="m4.6 8.2 2.3 2.2 4.5-4.6" fill="none" stroke="#03192a" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export const SECURE_BENEFITS = [
  "Te conectamos con quien vende: no tienes que buscar a nadie",
  "Tu plata queda retenida hasta que entras",
  "Si la entrada no funciona, te devolvemos el 100%",
];

/**
 * "Compra segura" for an event in the willingness-to-pay test (Marejada): the price with Revent's
 * fee, the guarantee, and a button. Protected payments cannot be charged yet (PLAN R1), so the
 * button opens a sheet that says so, shows the breakdown and asks "would you buy it like this?".
 * Both taps are counted (lib/track.ts → /admin): "<key>-compra-segura" and "<key>-segura-si".
 */
export function SecureBuy({ secure: s, counterKey, eventName, place, className = "" }: { secure: SecurePrice; counterKey: string; eventName: string; place: string; className?: string }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [wants, setWants] = useState(false);
  const open = () => {
    trackClick(`${counterKey}-compra-segura`, place);
    setWants(false);
    sheet.current?.showModal();
  };
  const close = () => sheet.current?.close();

  return (
    <>
      <article aria-labelledby={`${id}-titulo`} className={`relative flex flex-col rounded-[22px] border-2 border-[#7ff5ea] bg-[#e8fffb] p-5 text-left text-[#03192a] shadow-[0_0_40px_rgb(45_226_208/0.35)] sm:p-6 ${className}`}>
        <p className="absolute -top-3 left-5 rounded-full bg-[#2de2d0] px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#03192a]">Compra 100% segura</p>
        <h3 id={`${id}-titulo`} className="mt-1 text-lg font-extrabold">
          Compra segura
        </h3>
        <p className="mt-1 text-[2.6rem] font-extrabold leading-none tracking-[-0.03em]">{formatCLP(s.total)}</p>
        <p className="mt-1.5 text-sm text-[#2a4a5a]">
          Entrada {formatCLP(s.price)} + comisión {formatCLP(s.fee)}
        </p>
        <ul className="mt-3 grid gap-1.5 text-sm font-semibold">
          {SECURE_BENEFITS.map((b) => (
            <li key={b} className="flex gap-2">
              <Check /> {b}
            </li>
          ))}
        </ul>
        <button type="button" onClick={open} aria-haspopup="dialog" className="mt-4 min-h-13 rounded-full bg-[#03192a] px-5 py-3 text-lg font-extrabold text-[#e8fffb]">
          Comprar seguro {formatCLP(s.total)}
        </button>
      </article>

      <dialog
        ref={sheet}
        aria-labelledby={`${id}-hoja`}
        className="m-0 mt-auto w-full max-w-none rounded-t-[26px] bg-transparent p-0 text-left backdrop:bg-black/70 backdrop:backdrop-blur-sm sm:m-auto sm:max-w-lg sm:rounded-[26px]"
        onClick={(e) => e.target === sheet.current && close()}
      >
        <div className="calma px-5 pb-7 pt-5 text-tinta sm:px-7">
          <div className="flex items-start justify-between gap-4">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-tinta-suave">Compra segura · {eventName}</p>
            <button type="button" onClick={close} aria-label="Cerrar" className="grid size-11 shrink-0 place-items-center rounded-full border border-linea text-tinta hover:bg-hielo">
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
                <path d="m3 3 10 10M13 3 3 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          {wants ? (
            <div role="status">
              <h2 id={`${id}-hoja`} className="display mt-3 text-2xl text-ultramar">
                ¡Gracias! Lo anotamos
              </h2>
              <p className="mt-2 text-tinta-suave">Estamos abriendo la compra segura de {eventName}. Con tu respuesta sabemos cuántas personas la quieren a este precio.</p>
              <button type="button" onClick={close} className="mt-5 h-12 w-full rounded-control bg-ultramar font-bold text-blanco">
                Listo
              </button>
            </div>
          ) : (
            <div>
              <h2 id={`${id}-hoja`} className="display mt-3 text-2xl text-ultramar">
                La compra segura abre muy pronto
              </h2>
              <dl className="mt-4 grid grid-cols-[1fr_auto] gap-y-1.5 rounded-control bg-blanco p-4">
                <dt>Entrada General</dt>
                <dd className="text-right">{formatCLP(s.price)}</dd>
                <dt>Comisión de servicio (incluye la garantía)</dt>
                <dd className="text-right">{formatCLP(s.fee)}</dd>
                <dt className="border-t border-linea pt-2 font-bold">Total</dt>
                <dd className="display-condensada border-t border-linea pt-1.5 text-right text-2xl text-ultramar">{formatCLP(s.total)}</dd>
              </dl>
              <p className="mt-4 text-tinta-suave">Todavía no podemos cobrar con pago retenido para {eventName}, así que hoy no se cobra nada. Si la abriéramos a este precio, ¿la comprarías así?</p>
              <div className="mt-5 grid gap-2">
                <button
                  type="button"
                  onClick={() => {
                    trackClick(`${counterKey}-segura-si`, "compra-segura");
                    setWants(true);
                  }}
                  className="h-12 rounded-control bg-ultramar font-bold text-blanco"
                >
                  Sí, la compraría a {formatCLP(s.total)}
                </button>
                <button type="button" onClick={close} className="h-12 rounded-control border-2 border-ultramar font-bold text-ultramar">
                  Ahora no
                </button>
              </div>
            </div>
          )}
        </div>
      </dialog>
    </>
  );
}
