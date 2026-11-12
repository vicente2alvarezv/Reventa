import { chromium, devices } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import QRCode from "qrcode";
import sharp from "sharp";

// Smoke test against a deployed site (demo mode): create the browser account, publish a generated
// QR ticket, check it is verified, and save screenshots at phone and desktop width.
// Usage: node scripts/smoke-publish.mjs [baseURL] [outDir]
const [base = "https://reventa-red.vercel.app", out = "screenshots/smoke"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });

async function ticket(payload) {
  const qr = await QRCode.toBuffer(payload, { width: 480, margin: 4 });
  return sharp({ create: { width: 900, height: 1440, channels: 3, background: "#ffffff" } })
    .composite([{ input: qr, top: 420, left: 210 }])
    .png()
    .toBuffer();
}

const browser = await chromium.launch({ channel: "chrome" });
// The iPhone 13 descriptor names WebKit; drop that so it runs on the Chrome launched above.
const { defaultBrowserType, ...iphone } = devices["iPhone 13"];
void defaultBrowserType;
const runs = [
  { name: "celular", ctx: iphone },
  { name: "computador", ctx: { viewport: { width: 1440, height: 900 } } },
];
let failed = false;
for (const run of runs) {
  const ctx = await browser.newContext(run.ctx);
  const page = await ctx.newPage();
  await page.goto(`${base}/mi-perfil`);
  await page.getByLabel("Nombre").fill("Prueba");
  await page.getByLabel("Correo").fill("prueba@ejemplo.cl");
  await page.getByLabel("Celular").fill("9 1234 5678");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await page.goto(`${base}/vender`);
  await page.getByRole("combobox", { name: /^Evento/ }).selectOption({ label: "Joaquina Ríos: Fuego Lento" });
  await page.getByRole("combobox", { name: /^Tipo de entrada/ }).selectOption({ index: 1 });
  await page.getByLabel("¿Cuánto pagaste?").fill("70400");
  await page.getByLabel("¿A cuánto la vendes?").fill("64000");
  await page.getByLabel("Tu entrada (PDF o captura)").setInputFiles({ name: "entrada.png", mimeType: "image/png", buffer: await ticket(`SMOKE-${run.name}-${Date.now()}`) });
  const started = Date.now();
  await page.getByRole("button", { name: "Publicar entrada" }).click();
  try {
    await page.getByRole("heading", { name: "Entrada verificada y publicada" }).waitFor({ timeout: 60_000 });
    await page.waitForTimeout(800); // let the smooth scroll to the result finish before the screenshot
    console.log(`ok   ${run.name}: verified and published in ${((Date.now() - started) / 1000).toFixed(1)} s`);
  } catch {
    failed = true;
    console.log(`FAIL ${run.name}: ${await page.locator("main").innerText().catch(() => "?")}`.slice(0, 600));
  }
  await page.screenshot({ path: join(out, `publicada-${run.name}.png`), fullPage: run.name === "celular" ? false : true });
  await ctx.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
