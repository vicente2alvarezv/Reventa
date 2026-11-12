import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { jpegToPdf } from "../fixtures/pdf";
import { ticketPng } from "../fixtures/tickets";

/** M2: publish with real verification (demo mode: mock vision, duplicates kept in the browser). */

async function createDemoAccount(page: Page) {
  await page.goto("/mi-perfil");
  await page.getByLabel("Nombre").fill("Vicente");
  await page.getByLabel("Correo").fill("demo@ejemplo.cl");
  await page.getByLabel("Celular").fill("9 1234 5678");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Vicente");
}

async function fillSellForm(page: Page, file: { name: string; mimeType: string; buffer: Buffer }) {
  await page.goto("/vender");
  await page.getByRole("combobox", { name: /^Evento/ }).selectOption({ label: "Joaquina Ríos: Fuego Lento" });
  await page.getByRole("combobox", { name: /^Tipo de entrada/ }).selectOption({ label: "Cancha general (oficial $64.000)" });
  await page.getByLabel("¿Cuánto pagaste?").fill("70400");
  await page.getByLabel("¿A cuánto la vendes?").fill("64000");
  await page.getByLabel("Tu entrada (PDF o captura)").setInputFiles(file);
  await page.getByRole("button", { name: "Publicar entrada" }).click();
}

const png = async (payload: string) => ({ name: "entrada.png", mimeType: "image/png", buffer: await ticketPng(payload) });
// Unique per test run and per project, so parallel runs never collide on the server's demo index.
const code = (tag: string, info: { project: { name: string } }) => `PT-${tag}-${info.project.name}-${Date.now().toString(36)}`;

test("publicar: la entrada se verifica en segundos y queda publicada", async ({ page }, info) => {
  await createDemoAccount(page);
  const started = Date.now();
  await fillSellForm(page, await png(code("OK", info)));
  await expect(page.getByRole("heading", { name: "Entrada verificada y publicada" })).toBeVisible({ timeout: 30_000 });
  expect(Date.now() - started).toBeLessThan(120_000); // PLAN: publishing in under 2 minutes
  // On a phone the result's heading is brought into view, not left above the fold.
  await expect(page.getByRole("heading", { name: "Entrada verificada y publicada" })).toBeInViewport();
  const steps = page.getByRole("list", { name: "Resultado de cada revisión" });
  await expect(steps.getByRole("listitem")).toHaveCount(4);
  await expect(steps.getByText("Código QR")).toBeVisible();

  await page.getByRole("link", { name: "Ver mis publicaciones" }).click();
  await expect(page.getByRole("heading", { name: "Mis publicaciones" })).toBeVisible();
  await expect(page.getByText("Joaquina Ríos: Fuego Lento")).toBeVisible();
  await expect(page.getByText("Verificada y publicada", { exact: true })).toBeVisible();
});

test("publicar la misma entrada dos veces se bloquea", async ({ page }, info) => {
  await createDemoAccount(page);
  const file = await png(code("DOBLE", info));
  await fillSellForm(page, file);
  await expect(page.getByRole("heading", { name: "Entrada verificada y publicada" })).toBeVisible({ timeout: 30_000 });
  await fillSellForm(page, file);
  await expect(page.getByRole("heading", { name: "No pudimos publicar tu entrada" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Ya publicaste esta misma entrada.")).toBeVisible();
});

test("una entrada con señales de edición queda en revisión y el revisor la aprueba", async ({ page }, info) => {
  await createDemoAccount(page);
  await fillSellForm(page, await png(code("EDITADA", info)));
  await expect(page.getByRole("heading", { name: "Tu entrada quedó en revisión" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Posible edición/)).toBeVisible();

  await page.goto("/mi-perfil");
  await expect(page.getByText("En revisión")).toBeVisible();
  await page.getByRole("link", { name: "abrir la cola de revisión" }).click();
  await expect(page.getByRole("heading", { name: "1 por revisar" })).toBeVisible();
  await page.getByRole("button", { name: "Aprobar y publicar" }).click();
  await expect(page.getByRole("heading", { name: "Nada por revisar" })).toBeVisible();

  await page.goto("/mi-perfil");
  await expect(page.getByText("Verificada y publicada")).toBeVisible();
});

test("rechazar en revisión exige un motivo, y el vendedor lo ve", async ({ page }, info) => {
  await createDemoAccount(page);
  await fillSellForm(page, await png(code("EDITADA", info)));
  await expect(page.getByRole("heading", { name: "Tu entrada quedó en revisión" })).toBeVisible({ timeout: 30_000 });
  await page.goto("/admin/revision");
  await page.getByRole("button", { name: "Rechazar" }).click();
  await expect(page.getByText("Escribe el motivo del rechazo")).toBeVisible();
  await page.getByLabel(/^Motivo/).fill("La fecha fue cambiada a mano.");
  await page.getByRole("button", { name: "Rechazar" }).click();
  await page.goto("/mi-perfil");
  await expect(page.getByText("No publicada")).toBeVisible();
  await expect(page.getByText("La fecha fue cambiada a mano.")).toBeVisible();
});

test("una entrada de otro evento se rechaza con el motivo", async ({ page }, info) => {
  await createDemoAccount(page);
  await fillSellForm(page, await png(code("OTRO-EVENTO", info)));
  await expect(page.getByRole("heading", { name: "No pudimos publicar tu entrada" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/no coincide con Joaquina Ríos/).first()).toBeVisible();
});

test("el PDF que manda la ticketera también se verifica", async ({ page }, info) => {
  await createDemoAccount(page);
  const raw = await ticketPng(code("PDF", info), { width: 600 });
  const { data, info: meta } = await sharp(raw).jpeg({ quality: 90 }).toBuffer({ resolveWithObject: true });
  await fillSellForm(page, { name: "entrada.pdf", mimeType: "application/pdf", buffer: jpegToPdf(data, meta.width, meta.height) });
  await expect(page.getByRole("heading", { name: "Entrada verificada y publicada" })).toBeVisible({ timeout: 30_000 });
});

test("un archivo que no es entrada se rechaza con un mensaje claro", async ({ page }) => {
  await createDemoAccount(page);
  await fillSellForm(page, { name: "notas.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 roto") });
  await expect(page.getByRole("alert").filter({ hasText: "No pudimos abrir el PDF" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Publicar entrada" })).toBeVisible();
});

test("entrar: en la demo lleva a crear la cuenta en Mi perfil", async ({ page }) => {
  await page.goto("/entrar");
  await expect(page.getByRole("heading", { name: "Entra a Revent" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ir a Mi perfil" })).toBeVisible();
});

for (const path of ["/vender", "/entrar", "/admin/revision"]) {
  test(`sin errores de accesibilidad graves en ${path}`, async ({ page }) => {
    await page.goto(path);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
  });
}

test("el resultado de la verificación es accesible", async ({ page }, info) => {
  await createDemoAccount(page);
  await fillSellForm(page, await png(code("A11Y", info)));
  await expect(page.getByRole("heading", { name: "Entrada verificada y publicada" })).toBeVisible({ timeout: 30_000 });
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
});
