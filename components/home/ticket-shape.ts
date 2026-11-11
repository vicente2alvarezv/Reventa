/**
 * Geometry for the vertical "admission ticket": concave corners, side notches
 * at both perforations, an inset frame and dotted tear lines.
 * Everything lives in a fixed 200×300 box so arcs stay round when scaled.
 */
export const TICKET_W = 200;
export const TICKET_H = 300;
export const STUB = 50; // height of the top and bottom stubs
const CORNER = 14; // concave corner radius
const NOTCH = 8; // perforation notch radius

const f = (n: number) => Math.round(n * 100) / 100;

/** Outline of the ticket, optionally inset (for the inner frame). Clockwise, concave arcs use sweep 0. */
function outline(inset: number): string {
  const W = TICKET_W, H = TICKET_H, i = inset;
  const rc = CORNER + i, rn = NOTCH + i;
  const c = Math.sqrt(rc * rc - i * i); // reach of a corner arc along an inset edge
  const n = Math.sqrt(rn * rn - i * i); // half-height of a notch arc along an inset edge
  const y1 = STUB, y2 = H - STUB;
  const arc = (r: number, x: number, y: number) => `A${f(r)} ${f(r)} 0 0 0 ${f(x)} ${f(y)}`;
  return [
    `M${f(c)} ${i}`,
    `H${f(W - c)}`, arc(rc, W - i, c),
    `V${f(y1 - n)}`, arc(rn, W - i, y1 + n),
    `V${f(y2 - n)}`, arc(rn, W - i, y2 + n),
    `V${f(H - c)}`, arc(rc, W - c, H - i),
    `H${f(c)}`, arc(rc, i, H - c),
    `V${f(y2 + n)}`, arc(rn, i, y2 - n),
    `V${f(y1 + n)}`, arc(rn, i, y1 - n),
    `V${f(c)}`, arc(rc, c, i),
    "Z",
  ].join(" ");
}

const svg = (body: string) =>
  `url("data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${TICKET_W} ${TICKET_H}'>${body}</svg>`,
  )}")`;

/** CSS mask that cuts the paper into the ticket silhouette. */
export const ticketMask = svg(`<path d='${outline(0)}' fill='black'/>`);

/** Inner frame + tear lines, drawn in currentColor by the component. */
export const framePath = outline(6.5);
export const tearLines = [STUB, TICKET_H - STUB].map((y) => `M${CORNER + 4} ${y}H${TICKET_W - CORNER - 4}`).join(" ");
