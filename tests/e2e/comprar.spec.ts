import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("desde WhatsApp: evento → entrada → revisar compra con el total final", async ({ page }) => {
  await page.goto("/evento/joaquina-rios-fuego-lento");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Joaquina Ríos: Fuego Lento");
  await expect(page.getByRole("heading", { name: "5 entradas disponibles" })).toBeVisible();

  await page.getByRole("button", { name: /Cancha general/ }).click();
  await expect(page.getByRole("link", { name: /^Comprar por/ })).toHaveCount(3);

  const buy = page.getByRole("link", { name: "Comprar por $70.400" });
  await buy.click();
  await expect(page.getByRole("heading", { name: "Revisa tu compra" })).toBeVisible();
  await expect(page.getByText("Total a pagar")).toBeVisible();
  await expect(page.getByRole("button", { name: "Pagar $70.400" })).toBeDisabled();
});

test("buscar sin tildes encuentra eventos con tildes", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("searchbox").fill("concepcion");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(page.getByRole("link", { name: /Kumbra en Concepción/ })).toBeVisible();
});

for (const path of ["/", "/evento/joaquina-rios-fuego-lento", "/comprar/l-05", "/buscar?q=fiesta", "/evento/hermanas-ferrada-club-chocolate"]) {
  test(`sin errores de accesibilidad graves en ${path}`, async ({ page }) => {
    await page.goto(path);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
  });
}

test("desde la entrada se abre el perfil del vendedor con reseñas y ventas", async ({ page }) => {
  await page.goto("/evento/joaquina-rios-fuego-lento");
  await page.getByRole("link", { name: /Vende Camila R\./ }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Camila R.");
  await expect(page.getByRole("heading", { name: "Reseñas" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ventas anteriores" })).toBeVisible();
  await expect(page.getByText("Nunca quién compró.")).toBeVisible();
});

for (const path of ["/vendedor/s-javiera", "/vendedor/s-tomas"]) {
  test(`perfil accesible ${path}`, async ({ page }) => {
    await page.goto(path);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
  });
}
