import { BRAND } from "@/lib/brand";

/**
 * Logo "Perforación": the name printed on a ticket, torn between "re" and "vent".
 * The split is specific to the name Revent; change it if BRAND.name changes.
 * Paper and ink come from --marca-papel / --marca-tinta (globals.css), so the logo
 * follows the site palette. Size it with font-size (text-* utilities).
 */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`marca ${className}`} role="img" aria-label={BRAND.name}>
      <span aria-hidden="true" className="marca-talon">
        re
      </span>
      <span aria-hidden="true" className="marca-cuerpo">
        vent
      </span>
    </span>
  );
}
