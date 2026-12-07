import { chromium, devices } from "@playwright/test";
import { mkdirSync } from "node:fs";

// Tryout on the live site, with no account: pick an example event, use the sample ticket, publish,
// and see the verification. Phone (390) and desktop (1440), with screenshots of each step.
//   node scripts/smoke-tryout.mjs [outDir] [baseUrl]
const [out = "screenshots/vender-prueba", base = "https://reventa-red.vercel.app"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
let failed = false;

for (const [name, options] of [
  ["movil", { ...devices["iPhone 13"], browserName: "chromium", channel: "chrome" }],
  ["escritorio", { viewport: { width: 1440, height: 900 } }],
]) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    await page.goto(`${base}/vender`);
    await page.getByText("Modo prueba.").waitFor({ timeout: 20_000 });
    await page.getByRole("combobox", { name: /^Evento/ }).selectOption({ label: "Joaquina Ríos: Fuego Lento" });
    await page.getByRole("combobox", { name: /^Tipo de entrada/ }).selectOption({ index: 1 });
    await page.getByLabel("¿Cuánto pagaste?").fill("70400");
    await page.getByLabel("¿A cuánto la vendes?").fill("64000");
    await page.getByRole("button", { name: "Usar una entrada de ejemplo" }).click();
    await page.getByText(/Usando una entrada de ejemplo/).waitFor();
    await page.screenshot({ path: `${out}/${name}-1-formulario.png`, fullPage: true });
    await page.getByRole("button", { name: "Publicar entrada" }).click();
    const heading = page.getByRole("heading", { name: /Entrada verificada|quedó en revisión|No pudimos publicar/ });
    await heading.waitFor({ timeout: 60_000 });
    console.log(`${name}: ${await heading.textContent()}`);
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${out}/${name}-2-resultado.png`, fullPage: true });
  } catch (e) {
    failed = true;
    console.log(`${name}: FAILED ${e.message.split("\n")[0]}`);
    await page.screenshot({ path: `${out}/${name}-error.png`, fullPage: true });
  }
  if (errors.length) {
    failed = true;
    console.log(`${name}: page errors ${errors.join(" | ")}`);
  }
  await context.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
