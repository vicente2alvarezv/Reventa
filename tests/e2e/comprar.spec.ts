import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { ticketPng } from "../fixtures/tickets";

test("desde WhatsApp: evento → entrada → revisar compra con el total final", async ({ page }) => {
  await page.goto("/evento/joaquina-rios-fuego-lento");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Joaquina Ríos: Fuego Lento");
  await expect(page.getByRole("heading", { name: "5 entradas disponibles" })).toBeVisible();

  await page.getByRole("button", { name: /Cancha general/ }).click();
  await expect(page.getByRole("link", { name: /^Comprar por/ })).toHaveCount(3);

  const buy = page.getByRole("link", { name: "Comprar por $69.120" });
  await buy.click();
  await expect(page.getByRole("heading", { name: "Revisa tu compra" })).toBeVisible();
  await expect(page.getByText("Total a pagar")).toBeVisible();
  // Without an account the buyer is sent to create one first.
  await expect(page.getByRole("link", { name: "Crea tu cuenta para comprar" })).toBeVisible();
});

test("comprar en la demo: la entrada queda en Mis entradas con QR, y se ven las rechazadas y la billetera", async ({ page }) => {
  await page.goto("/mi-perfil");
  await page.getByLabel("Nombre").fill("Macarena V.");
  await page.getByLabel("Correo").fill("demo@revent.cl");
  await page.getByLabel("Celular").fill("+56912345678");
  await page.getByRole("button", { name: "Crear cuenta" }).click();

  await page.goto("/comprar/l-05");
  await page.getByRole("button", { name: /^Pagar / }).click();
  await page.waitForURL("**/mis-entradas");
  await expect(page.getByRole("heading", { name: "Mis entradas", level: 1 })).toBeVisible();

  // Re-issue finishes after a few seconds: the ticket shows a QR in the buyer's name.
  await expect(page.getByRole("tab", { name: /^En proceso \(0\)/ })).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole("img", { name: /Código QR de tu entrada/ }).first()).toBeVisible();
  await expect(page.getByText("Macarena V.").first()).toBeVisible();

  await page.getByRole("tab", { name: /^Reembolsadas/ }).click();
  await expect(page.getByText(/Te devolvimos/).first()).toBeVisible();

  await page.goto("/mi-perfil#billetera");
  await expect(page.getByRole("heading", { name: "Billetera" })).toBeVisible();
  await expect(page.getByText("Saldo disponible")).toBeVisible();
  await expect(page.getByText("Retenido en garantía")).toBeVisible();
});

test("buscar sin tildes encuentra eventos con tildes", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("searchbox").fill("concepcion");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(page.getByRole("link", { name: /Kumbra en Concepción/ })).toBeVisible();
});

for (const path of ["/", "/evento/joaquina-rios-fuego-lento", "/comprar/l-05", "/buscar?q=fiesta", "/evento/hermanas-ferrada-club-chocolate", "/mis-entradas", "/mi-perfil"]) {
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
  await expect(dialog.getByText("$37.990", { exact: true })).toBeVisible(); // 35.000 + 2.990 fee
  await dialog.getByRole("button", { name: "Ofrecer $35.000 (pagas $37.990)" }).click();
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

test("fútbol profesional: una oferta tampoco puede superar el precio oficial", async ({ page }) => {
  await page.goto("/evento/deportes-cordillera-vs-union-pacifico");
  await page.getByRole("button", { name: /Galería Norte/ }).click().catch(() => {});
  const stub = page.getByRole("article", { name: /^Galería Norte/ }).first();
  await stub.getByRole("button", { name: "Ofrecer" }).click();
  const dialog = page.getByRole("dialog", { name: "Ofrece tu monto" });
  await expect(dialog.getByText(/precio oficial, por ley/)).toBeVisible();
  const input = dialog.getByLabel("Tu oferta por la entrada");
  await input.fill("15000");
  await input.blur();
  await expect(dialog.getByText(/ofrece hasta \$12\.000/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Enviar oferta" })).toBeDisabled();
  await input.fill("12000");
  await expect(dialog.getByRole("button", { name: /^Ofrecer \$12\.000/ })).toBeEnabled();
});

test("el celular se acepta como lo escribe la gente, sin +56", async ({ page }) => {
  await page.goto("/mi-perfil");
  await page.getByLabel("Nombre").fill("Vicente");
  await page.getByLabel("Correo").fill("demo@ejemplo.cl");
  await page.getByLabel("Celular").fill("9 1234-5678");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Vicente");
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
  await page.getByLabel("Tu entrada (PDF o captura)").setInputFiles({ name: "entrada.png", mimeType: "image/png", buffer: await ticketPng(`PT-PICAFLORES-${Date.now().toString(36)}`) });
  await page.getByRole("button", { name: "Publicar entrada" }).click();
  await page.getByRole("link", { name: "Ver mis publicaciones" }).click({ timeout: 30_000 });
  await expect(page.getByText("Los Picaflores: 20 años")).toBeVisible();
});

/** Real touch gesture on mobile (CDP touch events); mouse drag on desktop. */
async function swipe(page: import("@playwright/test").Page, isMobile: boolean, from: { x: number; y: number }, to: { x: number; y: number }, steps = 10) {
  const pts = Array.from({ length: steps + 1 }, (_, i) => ({ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }));
  if (isMobile) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [pts[0]] });
    for (const p of pts.slice(1)) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [p] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } else {
    await page.mouse.move(pts[0].x, pts[0].y);
    await page.mouse.down();
    for (const p of pts.slice(1)) await page.mouse.move(p.x, p.y);
    await page.mouse.up();
  }
}

test("la cinta de tendencias sigue al dedo y el destacado avanza uno por deslizamiento", async ({ page, isMobile }) => {
  await page.goto("/");
  const tape = page.getByRole("region", { name: /Eventos en tendencia/ });
  await tape.scrollIntoViewIfNeeded();
  const box = (await tape.boundingBox())!;
  const offset = async () =>
    tape.locator("> div").evaluate((el) => -new DOMMatrix(getComputedStyle(el).transform).m41);

  // Drag 300 px to the left: the tape jumps ahead by about that much (plus momentum), and no link opens.
  const y = box.y + box.height / 2;
  const before = await offset();
  await swipe(page, isMobile, { x: box.x + box.width - 20, y }, { x: box.x + box.width - 320, y });
  const after = await offset();
  const half = await tape.locator("> div").evaluate((el) => el.scrollWidth / 2);
  expect((after - before + half) % half).toBeGreaterThan(240);
  await expect(page).toHaveURL(/\/$/);

  // Featured rotator: one swipe = one slide.
  const dots = page.getByRole("group", { name: "Elegir evento destacado" }).getByRole("button");
  const current = async () => dots.evaluateAll((els) => els.findIndex((b) => b.getAttribute("aria-current") === "true"));
  const start = await current();
  const featured = page.locator(".touch-pan-y").last();
  await featured.scrollIntoViewIfNeeded();
  const fb = (await featured.boundingBox())!;
  await swipe(page, isMobile, { x: fb.x + fb.width * 0.8, y: fb.y + 40 }, { x: fb.x + fb.width * 0.2, y: fb.y + 42 }, 6);
  expect(await current()).toBe((start + 1) % (await dots.count()));
  await expect(page).toHaveURL(/\/$/);
});
