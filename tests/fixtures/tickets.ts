import QRCode from "qrcode";
import sharp from "sharp";

/**
 * Synthetic ticket images for tests: a white "ticket" with a real QR code and some blocks of
 * fake text. Not a real ticket of any company. The QR payload carries the mock-vision markers
 * (EDITADA, OTRO-EVENTO, NO-ENTRADA) when a test needs them.
 */
export async function ticketPng(payload: string, opts: { width?: number; shade?: number } = {}): Promise<Buffer> {
  const width = opts.width ?? 900;
  const height = Math.round(width * 1.6);
  const qrSize = Math.round(width * 0.55);
  const qr = await QRCode.toBuffer(payload, { width: qrSize, margin: 4, errorCorrectionLevel: "M" });
  const shade = opts.shade ?? 40;
  const bar = (top: number, w: number) =>
    sharp({ create: { width: w, height: Math.round(width * 0.04), channels: 3, background: { r: shade, g: shade, b: shade + 60 } } }).png().toBuffer().then((input) => ({ input, top, left: Math.round(width * 0.1) }));
  const bars = await Promise.all([bar(Math.round(height * 0.06), Math.round(width * 0.7)), bar(Math.round(height * 0.12), Math.round(width * 0.45)), bar(Math.round(height * 0.85), Math.round(width * 0.6))]);
  return sharp({ create: { width, height, channels: 3, background: "#ffffff" } })
    .composite([...bars, { input: qr, top: Math.round(height * 0.3), left: Math.round((width - qrSize) / 2) }])
    .png()
    .toBuffer();
}

/** Same layout, no QR (a blurred-out or barcode-only ticket). */
export async function ticketWithoutCode(width = 900): Promise<Buffer> {
  const height = Math.round(width * 1.6);
  return sharp({ create: { width, height, channels: 3, background: "#ffffff" } })
    .composite([{ input: await sharp({ create: { width: 500, height: 40, channels: 3, background: "#223" } }).png().toBuffer(), top: 100, left: 80 }])
    .png()
    .toBuffer();
}
