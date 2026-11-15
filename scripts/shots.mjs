import { chromium, devices } from "@playwright/test";
import { mkdirSync } from "node:fs";

// Screenshots of the pages given as arguments, phone (390) and desktop (1440), with a demo account
// and one purchase already made so the signed-in screens have content.
//   node scripts/shots.mjs <outDir> [baseUrl] [path...]
const [out = "screenshots/review", base = "http://localhost:3100", ...paths] = process.argv.slice(2);
const routes = paths.length ? paths : ["/", "/mis-entradas", "/mi-perfil", "/ayuda", "/organizador", "/admin"];
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });

for (const [name, options] of [
  ["movil", { ...devices["iPhone 13"], browserName: "chromium", channel: "chrome" }],
  ["escritorio", { viewport: { width: 1440, height: 900 } }],
]) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  if (!process.env.NO_ACCOUNT) {
    await page.goto(`${base}/mi-perfil`);
    if (await page.getByLabel("Nombre").count()) {
      await page.getByLabel("Nombre").fill("Macarena V.");
      await page.getByLabel("Correo").fill("demo@revent.cl");
      await page.getByLabel("Celular").fill("+56912345678");
      await page.getByRole("button", { name: "Crear cuenta" }).click();
      await page.goto(`${base}/comprar/l-05`);
      await page.getByRole("button", { name: /^Pagar / }).click();
      await page.waitForURL(/mis-entradas/);
      await page.waitForTimeout(9500);
    }
  }
  for (const path of routes) {
    await page.goto(`${base}${path}`);
    await page.waitForLoadState("load");
    await page.waitForTimeout(process.env.WAIT ? Number(process.env.WAIT) : 1200);
    const file = `${out}/${name}${path.replace(/[^a-z0-9]+/gi, "-").replace(/-$/, "") || "-inicio"}.png`;
    await page.screenshot({ path: file, fullPage: !process.env.VIEWPORT_ONLY });
    console.log(file);
  }
  await context.close();
}
await browser.close();
