import type { Metadata } from "next";
import { TicketStub } from "@/components/catalog";
import { FairTag, GuaranteeSteps, Seal, VerifiedBadge } from "@/components/trust";
import { getListingsForEvent } from "@/lib/data/repo";

export const metadata: Metadata = { title: "Sistema de diseño", robots: { index: false } };

const colors = [
  { name: "Ultramar", token: "--ultramar", hex: "#1A1F7A", use: "Color dominante. Fondo de descubrimiento y tinta de confianza." },
  { name: "Ultramar claro", token: "--ultramar-claro", hex: "#2A32A8", use: "Superficies sobre ultramar." },
  { name: "Plata (cromo)", token: "--rosa", hex: "#ECEEF8", use: "Acento sobre metal: botones con degradado cromo (.cromo), el sello y el logo." },
  { name: "Metal cobalto", token: "--metal-cobalto", hex: "#1F3BD6", use: "Inicio del metal líquido (.metal / .noche)." },
  { name: "Metal índigo", token: "--metal-indigo", hex: "#3B2FB8", use: "Tramo medio del metal." },
  { name: "Metal morado", token: "--metal-morado", hex: "#6424A6", use: "Tramo medio del metal." },
  { name: "Metal granate", token: "--metal-granate", hex: "#8A1552", use: "Final del metal." },
  { name: "Noche profunda", token: "--metal-noche", hex: "#0A0B24", use: "Fondo de Mis entradas; las tarjetas metálicas resaltan encima." },
  { name: "Tinta", token: "--tinta", hex: "#12164F", use: "Texto sobre fondos claros." },
  { name: "Hielo", token: "--hielo", hex: "#F4F6FC", use: "Fondo del registro calma (pago y garantía)." },
  { name: "Verde", token: "--verde", hex: "#00744A", use: "Éxito y precio bajo el oficial. Apto para texto." },
  { name: "Rosa suave", token: "--rosa-suave", hex: "#FFE2EF", use: "Precio sobre el oficial. Nunca como fondo grande." },
  { name: "Niebla", token: "--celeste-fondo", hex: "#E3E7FB", use: "Superficies suaves, afiches y avisos." },
];

const scale = [
  { px: 76, cls: "text-6xl" }, { px: 60, cls: "text-5xl" }, { px: 48, cls: "text-4xl" },
  { px: 38, cls: "text-3xl" }, { px: 30, cls: "text-2xl" }, { px: 24, cls: "text-xl" },
  { px: 20, cls: "text-lg" }, { px: 17, cls: "text-base" }, { px: 15, cls: "text-sm" }, { px: 13, cls: "text-xs" },
];

export default async function DesignPage() {
  const sample = (await getListingsForEvent("ev-joaquina"))[0];
  return (
    <div className="calma">
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <h1 className="display text-4xl text-ultramar sm:text-5xl">Sistema de diseño</h1>
        <p className="mt-4 max-w-[60ch] text-tinta-suave">
          Dirección: metal nocturno. Un metal líquido que fluye de azul cobalto a morado y granate, con un destello que lo cruza, y botones de cromo. Dos registros:
          noche (descubrir, con energía y metal) y calma (pagar y seguir la garantía, fondo claro sin distracciones).
        </p>

        <h2 className="display mt-12 text-2xl text-ultramar">Color</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {colors.map((c) => (
            <li key={c.token} className="flex gap-4 rounded-control bg-blanco p-3">
              <span className="size-16 shrink-0 rounded-boleto border border-linea" style={{ background: c.hex }} />
              <div>
                <p className="font-bold">{c.name}</p>
                <p className="text-sm text-tinta-suave">
                  <code>{c.token}</code> {c.hex}
                </p>
                <p className="text-sm">{c.use}</p>
              </div>
            </li>
          ))}
        </ul>

        <h2 className="display mt-12 text-2xl text-ultramar">Tipografía</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="rounded-control bg-blanco p-5">
            <p className="display text-3xl">Plus Jakarta Sans</p>
            <p className="mt-2 text-sm text-tinta-suave">Títulos y nombres de eventos. Peso 800, interletra -0,02em. Clase <code>.display</code>.</p>
            <p className="display-condensada mt-5 text-3xl">$70.400 · 12 dic</p>
            <p className="mt-2 text-sm text-tinta-suave">Precios y fechas, peso 700 con cifras tabulares. Clase <code>.display-condensada</code>.</p>
          </div>
          <div className="rounded-control bg-blanco p-5">
            <p className="text-xl font-bold">Una sola familia</p>
            <p className="mt-2">
              Texto corrido, formularios y avisos también van en Plus Jakarta Sans (400 a 600). El contraste entre títulos y texto
              lo da el peso, no una segunda tipografía.
            </p>
          </div>
        </div>
        <ul className="mt-4 space-y-1 rounded-control bg-blanco p-5">
          {scale.map((s) => (
            <li key={s.px} className="flex items-baseline gap-4">
              <span className="w-12 shrink-0 text-xs text-tinta-suave">{s.px}px</span>
              <span className={`${s.px >= 30 ? "display" : ""} ${s.cls} truncate`}>Tu entrada a tu nombre</span>
            </li>
          ))}
        </ul>

        <h2 className="display mt-12 text-2xl text-ultramar">Espaciado y radios</h2>
        <p className="mt-2 text-tinta-suave">Escala de 4 px: 4, 8, 12, 16, 24, 32, 48, 64, 96. Radios con jerarquía: boleto 6 px, controles 12 px, filtros en pastilla.</p>

        <h2 className="display mt-12 text-2xl text-ultramar">Confianza</h2>
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-control bg-blanco p-5">
          <VerifiedBadge />
          <FairTag price={58000} official={64000} />
          <FairTag price={64000} official={64000} />
          <FairTag price={76000} official={64000} />
        </div>

        <h2 className="display mt-12 text-2xl text-ultramar">Boleto y sello (registro noche)</h2>
        <div className="noche mt-4 grid gap-6 rounded-control p-5 sm:grid-cols-[1fr_auto] sm:p-8">
          {sample && <TicketStub listing={sample} eventSlug="joaquina-rios-fuego-lento" eventName="Joaquina Ríos: Fuego Lento" />}
          <Seal label="Reemisión oficial" className="size-36 text-rosa" />
        </div>

        <h2 className="display mt-12 text-2xl text-ultramar">Línea de tiempo de la garantía</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="rounded-control bg-blanco p-5">
            <p className="mb-4 font-bold">Evento aliado</p>
            <GuaranteeSteps allied />
          </div>
          <div className="rounded-control bg-blanco p-5">
            <p className="mb-4 font-bold">Evento no aliado</p>
            <GuaranteeSteps allied={false} />
          </div>
        </div>

        <h2 className="display mt-12 text-2xl text-ultramar">Principios</h2>
        <ul className="mt-4 max-w-[64ch] list-disc space-y-2 pl-5">
          <li>El precio grande siempre es el total final. Nunca aparecen cargos después.</li>
          <li>Una sola acción principal por pantalla en el registro calma.</li>
          <li>El único movimiento automático es el sello al aparecer. Todo lo demás responde a lo que hace la persona.</li>
          <li>Foco visible en plata sobre metal y en ultramar sobre claro. Contraste AA en todo el texto.</li>
          <li>Copy en tuteo, frases cortas, sin promesas que la garantía no cubra.</li>
        </ul>
      </div>
    </div>
  );
}
