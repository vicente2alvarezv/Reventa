import { BRAND } from "@/lib/brand";

/**
 * Logo "Perforación": the name printed on a ticket, torn between "re" and "vent".
 * The split is specific to the name Revent (Re | vent); change it if BRAND.name changes.
 * Chrome paper and deep ink come from --marca-papel / --marca-tinta; `shine` adds a light sweep.
 * Paper and ink come from --marca-papel / --marca-tinta (globals.css), so the logo
 * follows the site palette. Size it with font-size (text-* utilities).
 */
export function Logo({ className = "", shine = false }: { className?: string; shine?: boolean }) {
  return (
    <span className={`marca ${shine ? "marca-viva" : ""} ${className}`} role="img" aria-label={BRAND.name}>
      <span aria-hidden="true" className="marca-talon">
        Re
      </span>
      <span aria-hidden="true" className="marca-cuerpo">
        vent
      </span>
    </span>
  );
}
