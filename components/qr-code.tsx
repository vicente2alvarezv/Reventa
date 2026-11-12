import QRCode from "qrcode";

/** Real, scannable QR drawn as one SVG path (crisp at any size, no canvas). */
export function QrCode({ value, size = 184, label }: { value: string; size?: number; label: string }) {
  const { modules } = QRCode.create(value, { errorCorrectionLevel: "M" });
  const n = modules.size;
  /* 2 modules here + the white card's 12 px padding ≈ the 4-module quiet zone ISO/IEC 18004 asks for. Keep the white padding. */
  const quiet = 2;
  let d = "";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (modules.get(r, c)) d += `M${c + quiet} ${r + quiet}h1v1h-1z`;
    }
  }
  const box = n + quiet * 2;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${box} ${box}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={box} height={box} fill="#ffffff" />
      <path d={d} fill="#0e0f2e" />
    </svg>
  );
}
