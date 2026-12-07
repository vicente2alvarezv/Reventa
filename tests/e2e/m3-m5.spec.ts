import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { parseCsv } from "../../lib/domain/csv";

/** M3–M5 in the demo (no Supabase): dispute, chat, waiting list, organizer panel, help, admin gates. */

async function createAccount(page: Page, name = "Macarena V.") {
  await page.goto("/mi-perfil");
  await page.getByLabel("Nombre").fill(name);
  await page.getByLabel("Correo").fill("demo@revent.cl");
  await page.getByLabel("Celular").fill("+56912345678");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
}

async function buyAndWaitReady(page: Page) {
  await createAccount(page);
  await page.goto("/comprar/l-05");
  await page.getByRole("button", { name: /^Pagar / }).click();
  await expect(page.getByRole("heading", { name: "Mis entradas", level: 1 })).toBeVisible();
  // Re-issue finishes ~8 s later: nothing left "En proceso".
  await expect(page.getByRole("tab", { name: /^En proceso \(0\)/ })).toBeVisible({ timeout: 15000 });
}

const serious = async (page: Page) => {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  return results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`);
};

test("reclamar: la compra queda en revisión con la plata retenida y termina reembolsada", async ({ page }) => {
  test.setTimeout(90_000);
  await buyAndWaitReady(page);
  const card = page.getByRole("article", { name: /^Entrada para / }).first();
  await card.getByRole("button", { name: "Tengo un problema con esta entrada" }).click();
  await card.getByRole("button", { name: "Reportar el problema" }).click();
  await expect(card.getByText(/al menos una frase/)).toBeVisible();
  await card.getByLabel("¿Qué pasó?").fill("El código no funcionó en la puerta del recinto");
  await card.getByRole("button", { name: "Reportar el problema" }).click();

  await page.getByRole("tab", { name: /^En proceso \(1\)/ }).click();
  await expect(page.getByText("Estamos revisando tu reclamo")).toBeVisible();
  await expect(page.getByText(/Tu plata sigue retenida/)).toBeVisible();
  expect(await serious(page)).toEqual([]);

  // Nobody is on the other side in the demo: it is refunded a few seconds later.
  await expect(page.getByRole("tab", { name: /^En proceso \(0\)/ })).toBeVisible({ timeout: 25000 });
  await page.getByRole("tab", { name: /^Reembolsadas/ }).click();
  await expect(page.getByText("Reclamo resuelto · reembolsada")).toBeVisible();
  await page.goto("/mi-perfil#billetera");
  await expect(page.getByText("Reembolso").first()).toBeVisible();
});

test("chat de la compra: oculta el teléfono, explica por qué y el vendedor responde", async ({ page }) => {
  test.setTimeout(90_000);
  await buyAndWaitReady(page);
  const card = page.getByRole("article", { name: /^Entrada para / }).first();
  await card.getByRole("button", { name: /^Escribirle a / }).click();
  await card.getByLabel(/^Mensaje para /).fill("Hola, escríbeme al +56 9 8765 4321");
  await card.getByRole("button", { name: "Enviar" }).click();
  await expect(card.getByText("Hola, escríbeme al •••")).toBeVisible();
  await expect(card.getByText(/Ocultamos los datos de contacto/)).toBeVisible();
  await expect(card.getByText(/Cualquier cosa me escribes por aquí/)).toBeVisible({ timeout: 10000 });
  await expect(card.getByText("+56 9 8765 4321")).toHaveCount(0);
  expect(await serious(page)).toEqual([]);
});

test("lista de espera: me anoto en un evento sin entradas y aparece en Mis alertas", async ({ page }) => {
  await page.goto("/evento/desierto-sonoro-antofagasta");
  await expect(page.getByRole("heading", { name: "Sin entradas por ahora" })).toBeVisible();
  await page.getByRole("button", { name: "Avísame cuando haya entradas" }).click();
  await page.getByLabel(/¿Hasta cuánto pagarías/).fill("12");
  await page.getByRole("button", { name: "Avísame", exact: true }).click();
  await expect(page.getByText(/entre \$1\.000 y \$5\.000\.000/)).toBeVisible();
  await page.getByLabel(/¿Hasta cuánto pagarías/).fill("30.000");
  await page.getByRole("button", { name: "Avísame", exact: true }).click();
  await expect(page.getByText(/Te avisaremos cuando publiquen una entrada de hasta \$30\.000/)).toBeVisible();

  await page.goto("/mi-perfil");
  const alerts = page.getByRole("region", { name: "Mis alertas" });
  await expect(alerts.getByRole("link", { name: "Desierto Sonoro" })).toBeVisible();
  await alerts.getByRole("button", { name: /Quitar la alerta/ }).click();
  await expect(page.getByRole("heading", { name: "Mis alertas" })).toHaveCount(0);
});

test("panel de productora (ejemplo): cambiar el tope, ver titulares y descargar un CSV válido", async ({ page }) => {
  await page.goto("/organizador");
  await expect(page.getByRole("heading", { name: "Para productoras", level: 1 })).toBeVisible();
  await expect(page.getByText("Ejemplo", { exact: true }).first()).toBeVisible();
  const event = page.getByRole("article").first();
  const cap = event.getByLabel(/Tope de reventa/);
  await expect(event.getByRole("button", { name: "Guardar" })).toBeDisabled();
  await cap.fill("250");
  await expect(event.getByText("Escribe un número entre 0 y 100.")).toBeVisible();
  await cap.fill("0");
  await expect(event.getByText("Solo se puede revender al precio pagado.")).toBeVisible();
  await event.getByRole("button", { name: "Guardar" }).click();
  await expect(event.getByRole("status")).toHaveText(/Guardado/);

  await event.getByRole("button", { name: "Ver quién tiene cada entrada" }).click();
  await expect(event.getByRole("table")).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent("download"), event.getByRole("button", { name: "Descargar lista (CSV)" }).click()]);
  expect(download.suggestedFilename()).toMatch(/^revent-titulares-.+\.csv$/);
  const rows = parseCsv(readFileSync(await download.path(), "utf8"));
  expect(rows[0]).toEqual(["Titular", "Tipo de entrada", "Código", "Canal", "Estado", "Fecha"]);
  expect(rows.length).toBeGreaterThan(3);
  expect(rows.every((r) => r.length === 6)).toBe(true);
  expect(rows[1][2]).toMatch(/^RVT-/);
  expect(await serious(page)).toEqual([]);
});

test("ayuda: el asistente responde con la información del sitio y las preguntas frecuentes se abren", async ({ page }) => {
  await page.goto("/ayuda");
  await page.getByLabel("Tu pregunta").fill("cuanto cobran de comision");
  await page.getByRole("button", { name: "Preguntar" }).click();
  const chat = page.getByRole("list", { name: "Conversación con el asistente" });
  await expect(chat.getByText(/\$2\.990 o el 8%/)).toBeVisible();
  await page.getByLabel("Tu pregunta").fill("¿cuál es la capital de Francia?");
  await page.getByRole("button", { name: "Preguntar" }).click();
  await expect(chat.getByText(/No tengo una respuesta segura/)).toBeVisible();

  const faq = page.getByText("¿Ya se cobra dinero de verdad?");
  await faq.click();
  await expect(page.getByText(/Este sitio es una demostración/).last()).toBeVisible();
  await expect(page.getByText(/Marejada/)).toHaveCount(0);
  expect(await serious(page)).toEqual([]);
});

test("administración: sin cuenta de administración no muestra datos", async ({ page }) => {
  for (const path of ["/admin", "/admin/disputas", "/admin/productoras"]) {
    await page.goto(path);
    await expect(page.getByText(/Este panel funciona con cuentas reales|Entra con tu cuenta de administración/)).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Administración" }).getByRole("link", { name: "Reclamos" })).toBeVisible();
  }
  const response = await page.request.get("/admin/exportar");
  expect([401, 403]).toContain(response.status());
  const cron = await page.request.get("/api/cron/tareas");
  expect(cron.status()).toBe(401);
  const hook = await page.request.post("/api/webhooks/payments/mock", { data: { eventId: "x" } });
  expect([401, 404]).toContain(hook.status());
});

test("páginas nuevas: no se mueven hacia el lado en ningún ancho", async ({ page }) => {
  test.setTimeout(180_000);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const wide: string[] = [];
    for (const path of ["/ayuda", "/organizador", "/admin", "/admin/disputas", "/evento/joaquina-rios-fuego-lento", "/mis-entradas"]) {
      await page.goto(path);
      await page.waitForLoadState("load");
      await page.waitForTimeout(400);
      const [scroll, client] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
      if (scroll > client) wide.push(`${path} a ${width} (${scroll}px)`);
    }
    expect(wide).toEqual([]);
  }
});

test("Mis entradas abre sin internet con el QR guardado en el teléfono", async ({ page, context }) => {
  test.setTimeout(90_000);
  await buyAndWaitReady(page);
  // The service worker keeps the page; wait until it controls it, then load once more so the copy is saved.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect(page.getByRole("img", { name: /Código QR de tu entrada/ }).first()).toBeVisible();
  await page.waitForTimeout(1500);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Mis entradas", level: 1 })).toBeVisible();
  await expect(page.getByText("Estás sin conexión.")).toBeVisible();
  await expect(page.getByRole("img", { name: /Código QR de tu entrada/ }).first()).toBeVisible();
  await context.setOffline(false);
});
