import { BRAND } from "@/lib/brand";

// Ticket outline in a 100-unit em: 1.5em tall, perforation at 1.78em, notch radius 0.2em.
const TICKET =
  "M24,0 H158 A20,20 0 0 0 198,0 H439 A24,24 0 0 1 463,24 V126 A24,24 0 0 1 439,150 H198 A20,20 0 0 0 158,150 H24 A24,24 0 0 1 0,126 V24 A24,24 0 0 1 24,0 Z";
// One full color loop (blue -> purple -> garnet -> purple -> blue), twice the ticket width.
const LOOP = 926;

/**
 * Logo "Perforación": white ticket with the notches and perforation; the letters carry the
 * site's metal scale (--metal-* tokens), so the logo follows the palette.
 * With `animated`, the colors flow slowly through the letters (still with prefers-reduced-motion).
 * Size it with font-size (text-* utilities): it is 1.58em tall.
 * `id` must be unique on the page (it names the SVG gradient and clip).
 */
export function Logo({ className = "", animated = false, id = "marca" }: { className?: string; animated?: boolean; id?: string }) {
  const tono = `${id}-tono`;
  const letras = `${id}-letras`;
  return (
    <svg viewBox="-4 -4 471 158" className={`marca ${className}`} role="img" aria-label={BRAND.name}>
      <defs>
        <linearGradient id={tono} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={LOOP} y2="0">
          <stop offset="0" style={{ stopColor: "var(--metal-cobalto)" }} />
          <stop offset="0.17" style={{ stopColor: "var(--metal-indigo)" }} />
          <stop offset="0.33" style={{ stopColor: "var(--metal-morado)" }} />
          <stop offset="0.5" style={{ stopColor: "var(--metal-granate)" }} />
          <stop offset="0.67" style={{ stopColor: "var(--metal-morado)" }} />
          <stop offset="0.83" style={{ stopColor: "var(--metal-indigo)" }} />
          <stop offset="1" style={{ stopColor: "var(--metal-cobalto)" }} />
        </linearGradient>
        <clipPath id={letras} className="marca-letras">
          <text x="89" y="100" textAnchor="middle">
            Re
          </text>
          <text x="214" y="100">
            vent
          </text>
        </clipPath>
      </defs>
      <path d={TICKET} fill="#ffffff" />
      <line x1="178" y1="30" x2="178" y2="122" style={{ stroke: "var(--metal-indigo)" }} strokeOpacity="0.45" strokeWidth="7" strokeDasharray="10 7.5" />
      <g clipPath={`url(#${letras})`}>
        <rect className={animated ? "marca-tono" : undefined} x={-LOOP} y="0" width={LOOP * 2} height="150" fill={`url(#${tono})`} />
      </g>
    </svg>
  );
}
