"use client";

/**
 * Turns whatever the seller attaches (phone screenshot, photo, PDF from the ticketing site) into
 * one clean JPEG of at most 1600 px. Done in the browser so a 6 MB screenshot uploads as
 * ~300 KB on 4G, and so photos lose their EXIF (location) before leaving the phone.
 */
const MAX_SIDE = 1600;
export const MAX_ORIGINAL_BYTES = 2_500_000;

export interface PreparedTicket {
  image: Blob;
  /** The PDF as uploaded (kept as evidence); null for images, whose clean JPEG is enough. */
  original: File | null;
  width: number;
  height: number;
}

export class TicketFileError extends Error {}

function canvasToJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new TicketFileError("No pudimos procesar la imagen."))), "image/jpeg", 0.9),
  );
}

function fit(w: number, h: number) {
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

async function fromImage(file: File): Promise<PreparedTicket> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new TicketFileError("No pudimos abrir la imagen. Prueba con una captura en PNG o JPG.");
  }
  const { width, height } = fit(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return { image: await canvasToJpeg(canvas), original: null, width, height };
}

async function fromPdf(file: File): Promise<PreparedTicket> {
  if (file.size > MAX_ORIGINAL_BYTES) throw new TicketFileError("El PDF pesa más de 2,5 MB. Sube una captura de la entrada.");
  const pdfjs = await import("pdfjs-dist");
  // Runs pdf.js in this thread ("fake worker"): one page, no separate worker file to serve.
  await import("pdfjs-dist/build/pdf.worker.min.mjs");
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  let pdf;
  try {
    pdf = await task.promise;
  } catch {
    void task.destroy();
    throw new TicketFileError("No pudimos abrir el PDF. Sube una captura de la entrada.");
  }
  const page = await pdf.getPage(1);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: Math.min(4, MAX_SIDE / Math.max(base.width, base.height)) });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  await page.render({ canvas, viewport, background: "#ffffff" }).promise;
  await task.destroy();
  return { image: await canvasToJpeg(canvas), original: file, width: canvas.width, height: canvas.height };
}

export async function prepareTicket(file: File): Promise<PreparedTicket> {
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) return fromPdf(file);
  if (file.type.startsWith("image/")) return fromImage(file);
  throw new TicketFileError("Sube tu entrada en PDF o como imagen (captura de pantalla).");
}
