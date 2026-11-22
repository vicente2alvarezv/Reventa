import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("Marejada aparece bajo el video, abre su ficha y la Gala ya no está", async ({ page }) => {
  await page.goto("/");
  const fiesta = page.getByRole("region", { name: /MAREJADA/ });
  await expect(fiesta.getByText("Evento oficial").first()).toBeVisible();
  await expect(fiesta.getByRole("button", { name: "Comprar seguro $27.990" })).toBeVisible();
  await expect(fiesta.getByText("Entrada $25.000 + comisión $2.990").first()).toBeVisible();
  await expect(fiesta.getByText(/Trato directo/)).toHaveCount(0);
  await expect(fiesta.getByRole("link", { name: "Vender mi entrada" })).toBeVisible();
  await expect(page.getByText(/GALA|Gala Comercial UC/)).toHaveCount(0);
  await fiesta.getByRole("button", { name: "Ver toda la información de la fiesta" }).click();
  const sheet = page.getByRole("dialog", { name: /Marejada: la fiesta de Aguas Claras/ });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText("Aguas Claras 651").first()).toBeVisible();
  await expect(sheet.getByText("Entrada general $25.000")).toBeVisible();
  await expect(sheet.getByText(/Compra segura \$27\.990/).first()).toBeVisible();
  const results = await new AxeBuilder({ page }).include("dialog[open]").withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
  await sheet.getByRole("button", { name: "Cerrar" }).click();
  await expect(sheet).toBeHidden();
  // The Gala left the catalog: its old link says so (streamed pages may answer 200 with the not-found page).
  await page.goto("/evento/gala-comercial-uc-2026");
  await expect(page.getByRole("heading", { name: "Esta página no existe" })).toBeVisible();
});

test("Compra segura y Vender de la portada cuentan cada toque sin estorbar al botón", async ({ page }) => {
  const sent: { button: string; place: string; device: string; visitor: string }[] = [];
  await page.route("**/api/clic", async (route) => {
    sent.push(JSON.parse(route.request().postData() ?? "{}"));
    await route.fulfill({ status: 204 });
  });
  await page.goto("/");
  const fiesta = page.getByRole("region", { name: /MAREJADA/ });
  await fiesta.getByRole("button", { name: "Comprar seguro $27.990" }).click();
  await page.getByRole("dialog", { name: "La compra segura abre muy pronto" }).getByRole("button", { name: "Ahora no" }).click();
  await page.getByRole("region", { name: /MAREJADA/ }).getByRole("link", { name: "Vender mi entrada" }).click();
  await expect(page).toHaveURL(/\/vender\?evento=marejada-aguas-claras/);
  await expect.poll(() => sent.length).toBe(2);
  expect(sent.map((s) => `${s.button}@${s.place}`)).toEqual(["marejada-compra-segura@portada", "marejada-vender@portada"]);
  // Same browser, same anonymous id: two taps, one person.
  expect(sent[0].visitor).toMatch(/^[0-9a-f-]{36}$/);
  expect(sent[1].visitor).toBe(sent[0].visitor);
  expect(["movil", "escritorio"]).toContain(sent[0].device);
});

test("compra segura: muestra el total con comisión, dice la verdad y cuenta a quienes la comprarían", async ({ page }) => {
  const sent: string[] = [];
  await page.route("**/api/clic", async (route) => {
    sent.push(JSON.parse(route.request().postData() ?? "{}").button);
    await route.fulfill({ status: 204 });
  });
  await page.goto("/");
  await page.getByRole("region", { name: /MAREJADA/ }).getByRole("button", { name: "Comprar seguro $27.990" }).click();
  const sheet = page.getByRole("dialog", { name: "La compra segura abre muy pronto" });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText("hoy no se cobra nada", { exact: false })).toBeVisible();
  await expect(sheet.getByText("$2.990")).toBeVisible();
  const results = await new AxeBuilder({ page }).include("dialog[open]").withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
  await sheet.getByRole("button", { name: "Sí, la compraría a $27.990" }).click();
  await expect(page.getByRole("dialog", { name: "¡Gracias! Lo anotamos" })).toBeVisible();
  await expect.poll(() => sent).toEqual(["marejada-compra-segura", "marejada-segura-si"]);
});

test("el contador acepta solo toques bien formados y siempre responde al tiro", async ({ page }) => {
  for (const data of [{ button: "marejada-comprar", place: "portada", visitor: "00000000-0000-4000-8000-000000000001", device: "movil" }, { button: "DROP TABLE", visitor: "x" }, "no es json"]) {
    const r = await page.request.post("/api/clic", { data });
    expect(r.status()).toBe(204);
  }
});

test("la página de Marejada solo ofrece la compra segura, sin trato directo ni etiqueta de ejemplo", async ({ page }) => {
  await page.goto("/evento/marejada-aguas-claras");
  await expect(page.getByText(/Evento oficial/).first()).toBeVisible();
  await expect(page.getByText("Evento de ejemplo: no es real")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Comprar seguro $27.990" })).toBeVisible();
  await expect(page.locator("main").getByText(/trato directo|WhatsApp|Reservar/i)).toHaveCount(0);
});

test("los eventos ficticios dicen que son de ejemplo", async ({ page }) => {
  await page.goto("/evento/joaquina-rios-fuego-lento");
  await expect(page.getByText("Evento de ejemplo: no es real")).toBeVisible();
});

test("vender desde la portada deja la fiesta y el tipo ya elegidos", async ({ page }) => {
  await page.goto("/mi-perfil");
  await page.getByLabel("Nombre").fill("Vicente");
  await page.getByLabel("Correo").fill("demo@ejemplo.cl");
  await page.getByLabel("Celular").fill("9 1234 5678");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await page.goto("/vender?evento=marejada-aguas-claras");
  await expect(page.getByRole("combobox", { name: /^Evento/ })).toHaveValue("marejada-aguas-claras");
  await expect(page.getByRole("combobox", { name: /^Tipo de entrada/ })).toHaveValue("tt-marejada-general");
  await expect(page.getByText(/la venta es directa/)).toHaveCount(0);
});
