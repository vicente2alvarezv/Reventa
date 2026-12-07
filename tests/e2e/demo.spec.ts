import { expect, test } from "@playwright/test";

test("la portada parte con el video y Marejada ya no está en ninguna parte", async ({ page }) => {
  await page.goto("/");
  const main = page.locator("main");
  // The first thing in the page is the video hero.
  await expect(main.locator("video").first()).toBeAttached();
  await expect(page.getByText(/Marejada|MAREJADA|Aguas Claras/)).toHaveCount(0);
  await expect(page.getByText(/Comprar seguro|compra segura abre/i)).toHaveCount(0);
  await expect(page.getByText(/Esta es una demostración/).first()).toBeVisible();
  // Its old links say so (streamed pages may answer 200 with the not-found page).
  for (const path of ["/evento/marejada-aguas-claras", "/evento/gala-comercial-uc-2026"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Esta página no existe" })).toBeVisible();
  }
});

test("el contador acepta solo toques bien formados y siempre responde al tiro", async ({ page }) => {
  for (const data of [{ button: "portada-comprar", place: "portada", visitor: "00000000-0000-4000-8000-000000000001", device: "movil" }, { button: "DROP TABLE", visitor: "x" }, "no es json"]) {
    const r = await page.request.post("/api/clic", { data });
    expect(r.status()).toBe(204);
  }
});

test("los eventos ficticios dicen que son de ejemplo", async ({ page }) => {
  await page.goto("/evento/joaquina-rios-fuego-lento");
  await expect(page.getByText("Evento de ejemplo: no es real")).toBeVisible();
});

test("vender sigue funcionando como demostración, con el evento ya elegido", async ({ page }) => {
  await page.goto("/mi-perfil");
  await page.getByLabel("Nombre").fill("Vicente");
  await page.getByLabel("Correo").fill("demo@ejemplo.cl");
  await page.getByLabel("Celular").fill("9 1234 5678");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await page.goto("/vender?evento=joaquina-rios-fuego-lento");
  await expect(page.getByRole("combobox", { name: /^Evento/ })).toHaveValue("joaquina-rios-fuego-lento");
  // A made-up ticket lets anyone try the whole verification without having one at hand.
  await page.getByRole("combobox", { name: /^Tipo de entrada/ }).selectOption({ label: "Cancha general (oficial $64.000)" });
  await page.getByLabel("¿Cuánto pagaste?").fill("70400");
  await page.getByLabel("¿A cuánto la vendes?").fill("64000");
  await page.getByRole("button", { name: "Usar una entrada de ejemplo" }).click();
  await expect(page.getByText(/Usando una entrada de ejemplo/)).toBeVisible();
  await page.getByRole("button", { name: "Publicar entrada" }).click();
  await expect(page.getByRole("heading", { name: "Entrada verificada y publicada" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("list", { name: "Resultado de cada revisión" }).getByText("Código QR")).toBeVisible();
  await page.getByRole("button", { name: "Publicar otra entrada" }).click();
  // Its ticket types are there to pick from.
  await expect(page.getByRole("combobox", { name: /^Tipo de entrada/ }).locator("option")).not.toHaveCount(0);
  await expect(page.getByRole("combobox", { name: /^Tipo de entrada/ })).toBeEnabled();
});
