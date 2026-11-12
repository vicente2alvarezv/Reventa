import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

// Compares full-page screenshots of two deployments (default: production vs a local build) at
// desktop widths, pixel by pixel. Usage: node scripts/compare-desktop.mjs [baseURL] [candidateURL] [outDir]
// Motion is reduced and videos paused so only real layout changes show up.
const [base = "https://reventa-red.vercel.app", cand = "http://localhost:3100", out = "screenshots/compare"] = process.argv.slice(2);
const pages = [
  "/",
  "/evento/joaquina-rios-fuego-lento",
  "/evento/deportes-cordillera-vs-union-pacifico",
  "/comprar/l-05",
  "/buscar?q=fiesta",
  "/categoria/deportes",
  "/categoria/discotecas-y-fiestas",
  "/vendedor/s-camila",
  "/mi-perfil",
  "/vender",
  "/mis-entradas",
  "/design",
];
const widths = [1024, 1280, 1440];
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: "chrome" });
async function shot(url, width) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  // The home hero streams video forever, so "networkidle" never comes: wait for load + a beat.
  await page.goto(url, { waitUntil: "load" });
  await page.waitForTimeout(1500);
  await page.addStyleTag({ content: "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important} video{visibility:hidden!important}" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  const buf = await page.screenshot({ fullPage: true });
  await ctx.close();
  return buf;
}

const rows = [];
for (const p of pages) {
  for (const w of widths) {
    const [a, b] = await Promise.all([shot(base + p, w), shot(cand + p, w)]);
    const ma = await sharp(a).metadata();
    const mb = await sharp(b).metadata();
    let diff = -1;
    if (ma.width === mb.width && ma.height === mb.height) {
      const ra = await sharp(a).raw().toBuffer();
      const rb = await sharp(b).raw().toBuffer();
      diff = 0;
      for (let i = 0; i < ra.length; i += 4) if (ra[i] !== rb[i] || ra[i + 1] !== rb[i + 1] || ra[i + 2] !== rb[i + 2]) diff++;
    }
    const name = `${p.replace(/[^a-z0-9]+/gi, "_") || "home"}_${w}`;
    if (diff !== 0) {
      writeFileSync(join(out, `${name}_base.png`), a);
      writeFileSync(join(out, `${name}_new.png`), b);
    }
    rows.push({ page: p, width: w, size: `${ma.width}x${ma.height} vs ${mb.width}x${mb.height}`, differentPixels: diff });
    console.log(`${diff === 0 ? "same" : "DIFF"}  ${w}  ${p}  ${diff === -1 ? "(size differs)" : `${diff} px`}`);
  }
}
await browser.close();
writeFileSync(join(out, "report.json"), JSON.stringify(rows, null, 2));
