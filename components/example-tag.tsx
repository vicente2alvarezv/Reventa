/**
 * Red "Ejemplo" ribbon (swallowtail end) on every piece of demo content, so nobody takes a fictional
 * event, seller or ticket for a real one. Same look everywhere; `className` only positions it.
 */
export function ExampleTag({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center bg-[#d3193a] py-1 pl-2.5 pr-4 text-[0.6875rem] font-extrabold uppercase leading-none tracking-[0.12em] text-white shadow-[0_2px_8px_rgb(120_0_20/0.35)] [clip-path:polygon(0_0,100%_0,calc(100%-7px)_50%,100%_100%,0_100%)] ${className}`}
      title="Evento de ejemplo: no es real"
    >
      Ejemplo
    </span>
  );
}
