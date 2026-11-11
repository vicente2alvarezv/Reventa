import { expect, test } from "@playwright/test";

const ROUTES = [
  "/",
  "/evento/joaquina-rios-fuego-lento",
  "/evento/hermanas-ferrada-club-chocolate",
  "/buscar?q=fiesta",
  "/categoria/conciertos",
  "/comprar/l-05",
  "/vender",
  "/mi-perfil",
  "/vendedor/s-javiera",
];

test.describe("sin desplazamiento lateral", () => {
  for (const width of [320, 375, 390, 430, 768, 1024, 1440]) {
    test(`a ${width} px ninguna página se mueve hacia el lado`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const wide: string[] = [];
      for (const path of ROUTES) {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        const [scroll, client] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
        if (scroll > client) wide.push(`${path} (${scroll}px)`);
      }
      expect(wide).toEqual([]);
    });
  }
});

test.describe("barra inferior tipo app", () => {
  const tabBar = (page: import("@playwright/test").Page) => page.getByRole("navigation", { name: "Accesos rápidos" });

  test("en el celular aparece, marca la sección y lleva a Vender", async ({ page, isMobile }) => {
    test.skip(!isMobile, "solo celular");
    await page.goto("/buscar?q=fiesta");
    await expect(tabBar(page)).toBeVisible();
    await expect(tabBar(page).getByRole("link", { name: "Buscar" })).toHaveAttribute("aria-current", "page");
    await tabBar(page).getByRole("link", { name: "Vender" }).click();
    await expect(page).toHaveURL(/\/vender$/);
    await expect(tabBar(page).getByRole("link", { name: "Vender" })).toHaveAttribute("aria-current", "page");
  });

  test("se oculta en el pago para no competir con el botón Pagar", async ({ page, isMobile }) => {
    test.skip(!isMobile, "solo celular");
    await page.goto("/comprar/l-05");
    await expect(tabBar(page)).toHaveCount(0);
    await expect(page.getByText(/^(Pagar \$|Crea tu cuenta para comprar)/).first()).toBeInViewport();
  });

  test("se esconde mientras escribes", async ({ page, isMobile }) => {
    test.skip(!isMobile, "solo celular");
    await page.goto("/mi-perfil");
    await page.getByLabel("Nombre").focus();
    await expect(tabBar(page)).toHaveAttribute("data-typing", "true");
  });

  test("en el computador no existe y el encabezado queda igual", async ({ page, isMobile }) => {
    test.skip(!!isMobile, "solo escritorio");
    await page.goto("/");
    await expect(tabBar(page)).toBeHidden();
    await expect(page.getByRole("link", { name: "Mi perfil" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Buscar eventos" })).toBeVisible();
  });
});

test("en el navegador de Instagram avisa cómo abrir el navegador real", async ({ browser, isMobile }) => {
  test.skip(!isMobile, "solo celular");
  const context = await browser.newContext({
    viewport: { width: 390, height: 664 },
    isMobile: true,
    hasTouch: true,
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0",
  });
  const page = await context.newPage();
  await page.goto("/evento/joaquina-rios-fuego-lento");
  await expect(page.getByRole("note")).toContainText("navegador de Instagram");
  await page.getByRole("button", { name: "Cerrar aviso" }).click();
  await expect(page.getByRole("note")).toHaveCount(0);
  await context.close();
});

test("el manifest trae íconos PNG para instalar la app", async ({ request }) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
  expect(sizes).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === "maskable")).toBe(true);
  expect((await request.get("/icons/maskable-512.png")).ok()).toBe(true);
});
