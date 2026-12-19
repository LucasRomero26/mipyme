import { expect, type Page, test } from "@playwright/test";

// The build reads tests/fixtures/data (DATA_FIXTURES). Competition per entity, from the weekly load of 13 December:
// the municipality low, the governorate some, the hospital and the national entity high, the institute too few
// contracts, and the services company none on record.
test.use({ reducedMotion: "reduce" });

const NOON_18_DEC = new Date("2026-12-18T15:00:00Z");

async function openAt(page: Page, path: string, now = NOON_18_DEC) {
  await page.clock.setFixedTime(now);
  await page.goto(path);
  await expect(page.locator(".res").first()).toBeVisible();
}

const cards = (page: Page) => page.locator(".res");
const card = (page: Page, name: RegExp) => cards(page).filter({ has: page.getByRole("heading", { name }) });

test("each result shows the competition level of its entity", async ({ page }) => {
  await openAt(page, "/buscar");
  await expect(card(page, /Suministro de elementos de aseo/)).toContainText("Poca competencia");
  await expect(card(page, /pavimentación de vías urbanas/)).toContainText("Competencia media");
  await expect(card(page, /Mantenimiento preventivo/)).toContainText("Mucha competencia");
  await expect(card(page, /Compra de papelería/)).toContainText("Datos insuficientes");
  // An entity with no awarded process on record.
  await openAt(page, "/buscar?q=uniformes");
  await expect(card(page, /Dotación de uniformes/)).toContainText("Datos insuficientes");
});

test("the low-competition switch keeps only low-competition entities and lives in the URL", async ({ page }) => {
  await openAt(page, "/buscar?q=aseo");
  const lowOnly = page.getByRole("button", { name: "Solo poca competencia" });
  await expect(lowOnly).toHaveAttribute("aria-pressed", "false");
  await lowOnly.click();

  await expect(page).toHaveURL(/\/buscar\?q=aseo&competencia=poca$/);
  await expect(lowOnly).toHaveAttribute("aria-pressed", "true");
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page).first()).toContainText("Suministro de elementos de aseo");

  await page.reload();
  await expect(cards(page)).toHaveCount(1);
  await lowOnly.click();
  await expect(page).toHaveURL(/\/buscar\?q=aseo$/);
  await expect(cards(page)).toHaveCount(4);
});

test("sorting by least competition puts low competition first and too little data last", async ({ page }) => {
  await openAt(page, "/buscar?q=aseo");
  await page.getByLabel("Ordenar").selectOption({ label: "Menos competencia" });
  await expect(page).toHaveURL(/\/buscar\?q=aseo&orden=competencia$/);
  await expect(cards(page).locator(".lvl")).toHaveText([
    "Poca competencia",
    "Competencia media",
    "Mucha competencia",
    "Datos insuficientes",
  ]);
});

test("an empty low-competition search offers to clear the filters", async ({ page }) => {
  await page.clock.setFixedTime(NOON_18_DEC);
  await page.goto("/buscar?r=Cauca&competencia=poca");
  await expect(page.getByRole("heading", { name: "No hay contratos abiertos con esta búsqueda" })).toBeVisible();
  await page.getByRole("button", { name: "Quitar filtros" }).click();
  await expect(page).toHaveURL(/\/buscar\?r=Cauca$/);
  await expect(cards(page).first()).toBeVisible();
});

test("speaks English on the English route", async ({ page }) => {
  await openAt(page, "/en/buscar?competencia=poca&orden=competencia");
  await expect(page.getByRole("button", { name: "Low competition only" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Sort by")).toHaveValue("competition");
  await expect(cards(page).first()).toContainText("Low competition");
});

test("warns when the competition figures are more than 9 days old", async ({ page }) => {
  // The weekly load ran on 13 December at 10:00 UTC.
  await openAt(page, "/buscar", new Date("2026-12-22T09:00:00Z"));
  await expect(page.getByText(/Las cifras de competencia tienen más de 9 días/)).toHaveCount(0);
  await openAt(page, "/buscar", new Date("2026-12-22T11:00:00Z"));
  await expect(page.getByText(/Las cifras de competencia tienen más de 9 días/)).toBeVisible();
});

test("without competition figures the list still shows, with a notice", async ({ page }) => {
  await page.route("**/api/entity-indicators", (route) => route.fulfill({ status: 500, body: "" }));
  await openAt(page, "/buscar?q=aseo");
  await expect(cards(page)).toHaveCount(4);
  await expect(page.getByText(/Las cifras de competencia no están disponibles/)).toBeVisible();
  await expect(cards(page).first()).toContainText("Datos insuficientes");
});
