import { expect, type Page, test } from "@playwright/test";

// The build reads tests/fixtures/data (DATA_FIXTURES). Planned purchases in cleaning solutions (class 471318):
// a national entity's in December 2026, Medellín's in January 2027 and Buga's in February 2027. Popayán's lists
// another class of the same sector, and Tuluá's another sector.
test.use({ reducedMotion: "reduce" });

const NOON_18_DEC = new Date("2026-12-18T15:00:00Z");
const CLEANING = "/buscar?c=471318&tab=planeadas";

async function openAt(page: Page, path: string) {
  await page.clock.setFixedTime(NOON_18_DEC);
  await page.goto(path);
}

const cards = (page: Page) => page.locator(".res");
const tab = (page: Page, name: RegExp) => page.getByRole("tab", { name });

test("lists the planned purchases of the chosen category, soonest month first", async ({ page }) => {
  await openAt(page, CLEANING);
  await expect(cards(page)).toHaveCount(3);
  await expect(cards(page).first()).toContainText("Abre en diciembre de 2026");
  await expect(cards(page).first()).toContainText("Entidad nacional");
  await expect(cards(page).nth(1)).toContainText("Medellín, Antioquia");
  await expect(cards(page).nth(1)).toContainText("estimado");
  await expect(cards(page).nth(1)).toContainText("Menor cuantía");
  await expect(tab(page, /Compras que vienen/)).toHaveAttribute("aria-selected", "true");
  await expect(tab(page, /Compras que vienen/)).toContainText("3");
  await expect(tab(page, /Contratos abiertos/)).toContainText("2");
});

test("filters planned purchases by region, keeping national entities", async ({ page }) => {
  await openAt(page, `${CLEANING}&r=Valle+del+Cauca`);
  await expect(cards(page)).toHaveCount(2);
  await expect(cards(page).nth(1)).toContainText("Buga, Valle del Cauca");
});

test("asks for a category first, and takes the user to the category field", async ({ page }) => {
  await openAt(page, "/buscar?tab=planeadas");
  await expect(page.getByRole("heading", { name: "Elige una categoría para ver las compras que vienen" })).toBeVisible();
  await expect(cards(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Elegir categoría" }).click();
  await expect(page.locator("input[role=combobox]")).toBeFocused();
});

test("switches tabs with a click or the arrow keys and keeps the tab in the URL", async ({ page }) => {
  await openAt(page, "/buscar?c=471318");
  await expect(cards(page)).toHaveCount(2);
  await tab(page, /Compras que vienen/).click();
  await expect(page).toHaveURL(/tab=planeadas/);
  await expect(cards(page)).toHaveCount(3);
  await page.keyboard.press("ArrowRight");
  await expect(tab(page, /Contratos abiertos/)).toBeFocused();
  await expect(page).not.toHaveURL(/tab=/);
  await expect(cards(page)).toHaveCount(2);
});

test("an empty search speaks of planned purchases, not open contracts", async ({ page }) => {
  await openAt(page, `${CLEANING}&a=l`);
  await expect(page.getByRole("heading", { name: "No hay compras planeadas con esta búsqueda" })).toBeVisible();
  await expect(page.locator(".state p").first()).toHaveText("No hay compras planeadas de Soluciones de limpieza y desinfección en todo el país.");
});

test("orders by month with its own sort label", async ({ page }) => {
  await openAt(page, CLEANING);
  await expect(page.getByRole("combobox", { name: "Ordenar" })).toContainText("Abren primero");
});

test("the map counts planned purchases by town", async ({ page, isMobile }) => {
  test.skip(isMobile, "the map sits beside the list only on wide screens");
  await openAt(page, CLEANING);
  await expect(page.getByRole("button", { name: /^Buga,/ })).toHaveAccessibleName("Buga, 1 planeado, Poca competencia");
});

test("the English tab", async ({ page }) => {
  await openAt(page, `/en${CLEANING}`);
  await expect(tab(page, /Upcoming purchases/)).toHaveAttribute("aria-selected", "true");
  await expect(cards(page).first()).toContainText("Opens in December 2026");
  await expect(cards(page).nth(1)).toContainText("estimated");
});

test("no horizontal overflow at 320 px on the planned purchases tab", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openAt(page, CLEANING);
  await expect(cards(page)).toHaveCount(3);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBe(0);
});
