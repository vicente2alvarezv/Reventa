/**
 * Marks demo content so nobody takes a fictional event, seller or ticket for a real one.
 *
 * ExampleCorner: a red satin ribbon wrapped diagonally around a card's corner, like a gift. It may
 * cover part of the card (the date) on purpose. The card needs `position: relative`.
 * ExampleTag: the inline version for places without a card corner (headlines, notices).
 */
export function ExampleCorner({ side = "right", size = "md" }: { side?: "left" | "right"; size?: "sm" | "md" }) {
  const right = side === "right";
  const sm = size === "sm";
  return (
    <span className={`pointer-events-none absolute top-0 z-10 overflow-hidden ${sm ? "size-[4.75rem]" : "size-[6.5rem]"} ${right ? "right-0" : "left-0"}`}>
      <span
        className={`absolute block border-y-2 border-white/45 bg-[linear-gradient(180deg,#ef3a58_0%,#d3193a_45%,#a90f2b_100%)] text-center font-extrabold uppercase tracking-[0.16em] text-white shadow-[0_3px_10px_rgb(90_0_20/0.45)] ${
          sm ? "top-[0.9rem] w-[7.25rem] py-0.5 text-[0.5625rem]" : "top-[1.35rem] w-[9.5rem] py-1 text-[0.6875rem]"
        } ${right ? (sm ? "-right-[1.85rem] rotate-45" : "-right-[2.4rem] rotate-45") : sm ? "-left-[1.85rem] -rotate-45" : "-left-[2.4rem] -rotate-45"}`}
        title="Evento de ejemplo: no es real"
      >
        Ejemplo
      </span>
    </span>
  );
}

export function ExampleTag({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full bg-[#d3193a] px-2.5 py-1 text-[0.6875rem] font-extrabold uppercase leading-none tracking-[0.12em] text-white ${className}`}
      title="Evento de ejemplo: no es real"
    >
      Ejemplo
    </span>
  );
}
