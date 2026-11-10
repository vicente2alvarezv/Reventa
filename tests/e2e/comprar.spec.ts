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

test("ofrecer un monto: total en vivo, validación y aparece en Mis ofertas", async ({ page }) => {
  await page.goto("/evento/joaquina-rios-fuego-lento");
  await page.getByRole("button", { name: "Ofrecer" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Ofrece tu monto" });
  await expect(dialog).toBeVisible();

  const input = dialog.getByLabel("Tu oferta por la entrada");
  await input.fill("500");
  await input.blur();
  await expect(dialog.getByText(/La oferta mínima es/)).toBeVisible();

  await input.fill("35000");
  await expect(dialog.getByText("$38.500", { exact: true })).toBeVisible(); // 35.000 + 3.500 fee
  await dialog.getByRole("button", { name: "Ofrecer $35.000 (pagas $38.500)" }).click();
  await expect(page.getByRole("dialog", { name: "Oferta enviada" })).toBeVisible();

  await page.getByRole("link", { name: "Ver mis ofertas" }).click();
  await expect(page.getByRole("heading", { name: "Mis ofertas" })).toBeVisible();
  await expect(page.getByText("Esperando al vendedor")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Pendientes (1)" })).toBeVisible();
});

test("perfil propio accesible", async ({ page }) => {
  await page.goto("/mi-perfil");
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
});

test("menú Explorar lleva a una categoría y se filtra por subcategoría", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Explorar" }).click();
  await page.getByRole("link", { name: /^Deportes Fútbol/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Deportes");
  await page.getByRole("button", { name: /^Fútbol/ }).click();
  const list = page.getByRole("region", { name: "Todas las fechas" });
  await expect(list.getByRole("link", { name: /Deportes Cordillera vs\. Unión Pacífico/ })).toBeVisible();
  await expect(list.getByRole("link", { name: /Leyendas del Sur/ })).toHaveCount(0);
});

test("fútbol profesional nunca supera el precio oficial", async ({ page }) => {
  await page.goto("/evento/deportes-cordillera-vs-union-pacifico");
  await expect(page.getByText(/Ley 19\.327/)).toBeVisible();
  await expect(page.getByText(/Sobre el precio oficial/)).toHaveCount(0);
});

for (const path of ["/categoria/deportes", "/categoria/discotecas-y-fiestas"]) {
  test(`categoría accesible ${path}`, async ({ page }) => {
    await page.goto(path);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
  });
}

test("crear cuenta y publicar una entrada aparece en Mis publicaciones", async ({ page }) => {
  await page.goto("/mi-perfil");
  await page.getByLabel("Nombre").fill("Macarena");
  await page.getByLabel("Correo").fill("demo@ejemplo.cl");
  await page.getByLabel("Celular").fill("+56 9 1234 5678");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Macarena");

  await page.getByRole("link", { name: "Publicar una entrada" }).click();
  await page.getByRole("combobox", { name: /^Evento/ }).selectOption({ label: "Los Picaflores: 20 años" });
  await page.getByRole("combobox", { name: /^Tipo de entrada/ }).selectOption({ index: 1 });
  await page.getByLabel("¿Cuánto pagaste?").fill("53800");
  await page.getByLabel("¿A cuánto la vendes?").fill("90000");
  await expect(page.getByText(/El máximo para esta entrada es/)).toBeVisible();
  await page.getByLabel("¿A cuánto la vendes?").fill("50000");
  await page.getByLabel("Tu entrada (PDF o captura)").setInputFiles({ name: "entrada.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
  await page.getByRole("button", { name: "Publicar entrada" }).click();
  await page.getByRole("link", { name: "Ver mis publicaciones" }).click();
  await expect(page.getByText("Los Picaflores: 20 años")).toBeVisible();
});
