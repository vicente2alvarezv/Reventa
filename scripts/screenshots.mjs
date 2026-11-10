// Usage: node scripts/screenshots.mjs <outDir> [baseUrl]
import { chromium } from "@playwright/test";
const out = process.argv[2] ?? "shots";
const base = process.argv[3] ?? "http://localhost:3000";
const pages = [
  ["home", "/"],
  ["evento", "/evento/joaquina-rios-fuego-lento"],
  ["evento-vacio", "/evento/hermanas-ferrada-club-chocolate"],
  ["buscar", "/buscar?q=concepcion"],
  ["comprar", "/comprar/l-05"],
  ["design", "/design"],
  ["vendedor", "/vendedor/s-javiera"],
];
const browser = await chromium.launch({ channel: "chrome" });
for (const [w, h, tag] of [[375, 812, "375"], [1440, 900, "1440"]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w < 500 ? 2 : 1, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  for (const [name, path] of pages) {
    await page.goto(base + path, { waitUntil: "networkidle" });
    await page.screenshot({ path: `${out}/${name}-${tag}.png`, fullPage: true });
  }
  await ctx.close();
}
await browser.close();
console.log("ok");
