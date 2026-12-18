import { expect, test } from "@playwright/test";

test.describe("landing", () => {
  test("is in Spanish at the root by default", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Contratos del Estado donde casi nadie compite.");
    await expect(page.getByText("Proyecto independiente, no afiliado a Colombia Compra Eficiente ni al SECOP.")).toBeVisible();
    await expect(page.getByText(/Fuente: Colombia Compra Eficiente – SECOP II, datos\.gov\.co/)).toBeVisible();
  });

  test("is in English under /en", async ({ page }) => {
    await page.goto("/en");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Government contracts where almost no one competes.");
    await expect(page.getByText("Independent project, not affiliated with Colombia Compra Eficiente or SECOP.")).toBeVisible();
  });

  test("remembers English and sends Spanish URLs to their English page", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("navigation", { name: "Idioma" }).getByRole("link", { name: "English" }).click();
    await expect(page).toHaveURL(/\/en$/);
    await page.goto("/");
    await expect(page).toHaveURL(/\/en$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });

  test("switching back to Spanish is remembered too", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("navigation", { name: "Idioma" }).getByRole("link", { name: "English" }).click();
    await expect(page).toHaveURL(/\/en$/);
    await page.getByRole("navigation", { name: "Language" }).getByRole("link", { name: "Español" }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto("/");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
  });

  test("keeps the query string when switching language", async ({ page }) => {
    await page.goto("/?ref=share");
    await page.getByRole("navigation", { name: "Idioma" }).getByRole("link", { name: "English" }).click();
    await expect(page).toHaveURL(/\/en\?ref=share$/);
  });

  test("an unknown address answers in both languages with the footer", async ({ page }) => {
    const response = await page.goto("/no-existe");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "No encontramos esta página" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "We couldn't find this page" })).toBeVisible();
    await expect(page.getByText("Proyecto independiente, no afiliado a Colombia Compra Eficiente ni al SECOP.")).toBeVisible();
  });

  test("the finder searches what the business sells and where", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("¿Qué vendes?").fill("aseo");
    // Typing opens category suggestions over the fields below; Escape leaves the typed words.
    await page.getByLabel("¿Qué vendes?").press("Escape");
    await page.getByLabel("¿Dónde?").selectOption("Valle del Cauca");
    await page.getByRole("button", { name: "Buscar", exact: true }).click();
    await expect(page).toHaveURL(/\/buscar\?q=aseo&r=Valle\+del\+Cauca$/);
  });

  test("the walkthrough can be paused", async ({ page }) => {
    await page.goto("/");
    await page.locator("#recorrido").scrollIntoViewIfNeeded();
    const pause = page.getByRole("button", { name: "Pausar recorrido" });
    await pause.click();
    await expect(page.getByRole("button", { name: "Reanudar recorrido" })).toBeVisible();
  });

  test("shows every section's text with reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await page.getByRole("heading", { name: "Empieza gratis" }).scrollIntoViewIfNeeded();
    await expect(page.getByRole("heading", { name: "Empieza gratis" })).toBeVisible();
    await expect(page.getByText("Próximamente")).toBeVisible();
  });
});

test.describe("layout", () => {
  test.skip(({ isMobile }) => isMobile, "widths are set explicitly");

  for (const width of [320, 375, 768, 1024]) {
    for (const path of ["/", "/en"]) {
      test(`no horizontal overflow at ${width}px on ${path}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        for (const id of ["recorrido", "arg", "ejemplo", "para-quien", "precios", "preguntas"]) {
          await page.locator(`#${id}`).scrollIntoViewIfNeeded();
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          expect(overflow, `#${id}`).toBe(0);
        }
      });
    }
  }
});
