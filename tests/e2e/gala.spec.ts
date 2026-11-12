import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("la Gala aparece bajo el video, abre su recuadro y lleva a vender con el evento elegido", async ({ page }) => {
  await page.goto("/");
  const gala = page.getByRole("region", { name: /GALA/ });
  await expect(gala.getByText(/Reventa oficial · CAAE UC/).first()).toBeVisible();
  await expect(gala.getByRole("link", { name: "Comprar entrada" })).toBeVisible();
  await expect(gala.getByRole("link", { name: "Vender mi entrada" })).toBeVisible();
  await expect(gala.getByText("La reventa de la Gala")).toBeVisible();
  await gala.getByRole("button", { name: "Ver toda la información de la Gala" }).click();
  const sheet = page.getByRole("dialog", { name: /Gala Comercial UC/ });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText("Botánico Centro de Eventos").first()).toBeVisible();
  await expect(sheet.getByText("Desde $25.500")).toBeVisible();
  const results = await new AxeBuilder({ page }).include("dialog[open]").withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
  await sheet.getByRole("button", { name: "Cerrar" }).click();
  await expect(sheet).toBeHidden();
});

test("la Gala es real: sin entradas inventadas ni etiqueta de ejemplo", async ({ page }) => {
  await page.goto("/evento/gala-comercial-uc-2026");
  await expect(page.getByText(/Reventa oficial/).first()).toBeVisible();
  await expect(page.getByText("Evento de ejemplo: no es real")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Sin entradas por ahora" })).toBeVisible();
});

test("los eventos ficticios dicen que son de ejemplo", async ({ page }) => {
  await page.goto("/evento/joaquina-rios-fuego-lento");
  await expect(page.getByText("Evento de ejemplo: no es real")).toBeVisible();
});

test("vender desde la Gala deja el evento y el tipo ya elegidos", async ({ page }) => {
  await page.goto("/mi-perfil");
  await page.getByLabel("Nombre").fill("Vicente");
  await page.getByLabel("Correo").fill("demo@ejemplo.cl");
  await page.getByLabel("Celular").fill("9 1234 5678");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await page.goto("/vender?evento=gala-comercial-uc-2026");
  await expect(page.getByRole("combobox", { name: /^Evento/ })).toHaveValue("gala-comercial-uc-2026");
  await expect(page.getByRole("combobox", { name: /^Tipo de entrada/ })).toHaveValue("tt-gala-general");
});
