import { diffVsOfficial, fairness, type FairnessLevel } from "@/lib/domain/pricing";

/* Fair-price tag ----------------------------------------------------------- */

const fairCopy: Record<FairnessLevel, { label: string; className: string }> = {
  bajo: { label: "Bajo el precio oficial", className: "bg-verde-fondo text-verde" },
  en_rango: { label: "Cerca del precio oficial", className: "bg-celeste-fondo text-tinta" },
  sobre: { label: "Sobre el precio oficial", className: "bg-amarillo text-tinta" },
};

export function FairTag({ price, official }: { price: number; official: number }) {
  const level = fairness(price, official);
  const diff = diffVsOfficial(price, official);
  const detail = diff === 0 ? "igual al oficial" : diff > 0 ? `${diff}% más` : `${Math.abs(diff)}% menos`;
  const { label, className } = fairCopy[level];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${className}`}>
      <FairGlyph level={level} />
      {label}
      <span className="font-normal">({detail})</span>
    </span>
  );
}

function FairGlyph({ level }: { level: FairnessLevel }) {
  const d = level === "bajo" ? "M6 2v8m0 0L2.5 6.5M6 10l3.5-3.5" : level === "sobre" ? "M6 10V2m0 0L2.5 5.5M6 2l3.5 3.5" : "M2 6h8";
  return (
    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none">
      <path d={d} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* Verified badge ----------------------------------------------------------- */

export function VerifiedBadge({ tone = "light" }: { tone?: "light" | "dark" }) {
  const cls = tone === "light" ? "text-ultramar" : "text-blanco";
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-bold ${cls}`}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
        <path
          d="M8 .8l1.7 1.3 2.1-.2.7 2 1.8 1.1-.5 2.1.9 1.9-1.5 1.5-.1 2.1-2.1.4-1.2 1.8L8 13.9l-1.8.9-1.2-1.8-2.1-.4-.1-2.1L1.3 9l.9-1.9-.5-2.1 1.8-1.1.7-2 2.1.2z"
          fill="currentColor"
        />
        <path d="m5.2 8.1 1.9 1.8 3.7-3.8" stroke={tone === "light" ? "#fff" : "#1a1f7a"} strokeWidth="1.7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      Entrada verificada
    </span>
  );
}

/* Round stamp: the one bold, animated element ------------------------------ */

export function Seal({ label, className = "" }: { label: string; className?: string }) {
  const text = `${label} · ${label} · `;
  return (
    <svg viewBox="0 0 120 120" className={`sello-animado ${className}`} role="img" aria-label={label}>
      <defs>
        <path id="aro" d="M60 60m-44 0a44 44 0 1 1 88 0a44 44 0 1 1-88 0" />
      </defs>
      <circle cx="60" cy="60" r="57" fill="none" stroke="currentColor" strokeWidth="3" />
      <circle cx="60" cy="60" r="31" fill="none" stroke="currentColor" strokeWidth="2" />
      <text fill="currentColor" style={{ fontFamily: "var(--font-display)", fontStretch: "100%", fontWeight: 800, fontSize: 12.5, letterSpacing: "0.04em" }}>
        <textPath href="#aro" textLength="270">{text}</textPath>
      </text>
      <path d="m45 61 10 10 21-22" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* Guarantee timeline (a real sequence, so it is numbered) ------------------ */

export function GuaranteeSteps({ allied, compact = false }: { allied: boolean; compact?: boolean }) {
  const steps = allied
    ? [
        { t: "Pagas aquí", d: "Con tarjeta o Mercado Pago. Ves el total antes de pagar." },
        { t: "Tu plata queda retenida", d: "El vendedor todavía no recibe nada." },
        { t: "La entrada se emite a tu nombre", d: "La productora anula el código anterior y te envía uno nuevo." },
        { t: "Entras al evento", d: "Con tu código nuevo. Nadie más tiene una copia que sirva." },
        { t: "Recién ahí se paga al vendedor", d: "Si algo falla antes, te devolvemos el total." },
      ]
    : [
        { t: "Pagas aquí", d: "Con tarjeta o Mercado Pago. Ves el total antes de pagar." },
        { t: "Tu plata queda retenida", d: "El vendedor todavía no recibe nada." },
        { t: "Recibes la entrada en tu cuenta", d: "Revisamos que el código no se haya vendido antes en la plataforma." },
        { t: "Entras al evento", d: "Si no puedes entrar con ella, lo reportas desde Mis entradas." },
        { t: "Se paga al vendedor 24 horas después", d: "Solo si no reportaste problemas. Si los hubo, te devolvemos el total." },
      ];
  return (
    <ol className="relative grid gap-0">
      {steps.map((s, i) => (
        <li key={s.t} className="relative grid grid-cols-[2rem_1fr] gap-x-3 pb-5 last:pb-0">
          {i < steps.length - 1 && (
            <span aria-hidden="true" className="absolute left-[0.95rem] top-8 bottom-1 w-0.5 bg-linea" />
          )}
          <span
            aria-hidden="true"
            className={`display-condensada grid size-8 place-items-center rounded-full text-base ${
              i === steps.length - 1 ? "bg-verde text-blanco" : "border-2 border-ultramar text-ultramar"
            }`}
          >
            {i + 1}
          </span>
          <div className="pt-1">
            <p className="font-bold leading-snug">{s.t}</p>
            {!compact && <p className="mt-0.5 text-sm text-tinta-suave">{s.d}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

/* Seller reputation -------------------------------------------------------- */

export function SellerLine({
  name,
  sales,
  claims,
  identityVerified,
}: {
  name: string;
  sales: number;
  claims: number;
  identityVerified: boolean;
}) {
  const record =
    sales === 0
      ? "Vende por primera vez"
      : claims === 0
        ? `${sales} ${sales === 1 ? "venta" : "ventas"} sin reclamos`
        : `${sales} ventas, ${claims} ${claims === 1 ? "reclamo resuelto" : "reclamos resueltos"}`;
  return (
    <div className="flex items-center gap-2.5 text-sm">
      <span
        aria-hidden="true"
        className="display-condensada grid size-8 shrink-0 place-items-center rounded-full bg-celeste-fondo text-sm text-ultramar"
      >
        {name.slice(0, 1)}
      </span>
      <p className="leading-tight">
        <span className="block font-semibold">Vende {name}</span>
        <span className="block text-tinta-suave">
          {record}
          {identityVerified ? ", identidad verificada" : ", identidad sin verificar"}
        </span>
      </p>
    </div>
  );
}
