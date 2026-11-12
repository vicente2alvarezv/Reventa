/**
 * Marks demo content. Every event (and its tickets) that is not `real` carries it, so nobody takes
 * a fictional event, seller or review for a real one.
 */
export function ExampleTag({ tone = "dark", className = "" }: { tone?: "dark" | "light" | "current"; className?: string }) {
  const cls = tone === "dark" ? "border-white/45 text-white/90" : tone === "light" ? "border-tinta-suave/50 text-tinta-suave" : "border-current/50";
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[0.6875rem] font-bold uppercase tracking-[0.08em] ${cls} ${className}`} title="Evento de ejemplo: no es real">
      Ejemplo
    </span>
  );
}
