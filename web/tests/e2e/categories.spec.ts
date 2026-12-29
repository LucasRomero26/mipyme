import { expect, type Page, test } from "@playwright/test";

// The build reads tests/fixtures/data (DATA_FIXTURES): the catalogue holds the classes of the 24 fixture processes.
test.use({ reducedMotion: "reduce" });

const NOON_18_DEC = new Date("2026-12-18T15:00:00Z");

const cards = (page: Page) => page.locator(".res");

async function searchFieldAt(page: Page, path: string, label: string) {
  await page.clock.setFixedTime(NOON_18_DEC);
  await page.goto(path);
  await expect(cards(page).first()).toBeVisible();
  // On phones the form sits behind the summary bar.
  if (await page.locator(".summary").isVisible()) await page.locator(".summary").click();
  return page.getByRole("combobox", { name: label });
}

// Picking a category runs the search; on phones the form then folds back into the summary bar.
async function expectChosen(page: Page, isMobile: boolean, label: string, name: string) {
  if (isMobile) await expect(page.locator(".summary")).toContainText(name);
  else await expect(page.getByRole("combobox", { name: label })).toHaveValue(name);
}

test("picking a suggested category with the keyboard filters by its class", async ({ page, isMobile }) => {
  const field = await searchFieldAt(page, "/buscar", "¿Qué vendes?");
  await field.fill("ASEO");

  const options = page.getByRole("listbox", { name: "Categorías sugeridas" }).getByRole("option");
  await expect(options.first()).toContainText(
    "Servicios de limpieza y mantenimiento de edificios generales y de oficinas",
  );
  await expect(options.first()).toContainText("2 abiertos");
  await expect(options.nth(1)).toContainText("Soluciones de limpieza y desinfección");
  await field.press("ArrowDown");
  await expect(options.first()).toHaveAttribute("aria-selected", "true");
  await expect(field).toHaveAttribute("aria-activedescendant", (await options.first().getAttribute("id"))!);
  await field.press("Enter");

  await expect(page).toHaveURL(/\/buscar\?c=761115$/);
  await expect(cards(page)).toHaveCount(2);
  await expectChosen(
    page,
    isMobile,
    "¿Qué vendes?",
    "Servicios de limpieza y mantenimiento de edificios generales y de oficinas",
  );
  await expect(page.getByRole("listbox", { name: "Categorías sugeridas" })).toBeHidden();
});

test("English words suggest categories named in English, picked with a click", async ({ page, isMobile }) => {
  const field = await searchFieldAt(page, "/en/buscar", "What do you sell?");
  await field.fill("cleaning");

  const listbox = page.getByRole("listbox", { name: "Suggested categories" });
  await expect(
    listbox.getByRole("option", {
      name: /General building and office cleaning/,
    }),
  ).toBeVisible();
  await listbox.getByRole("option", { name: /Cleaning and disinfecting solutions/ }).click();

  await expect(page).toHaveURL(/\/en\/buscar\?c=471318$/);
  await expect(cards(page)).toHaveCount(2);
  await expectChosen(page, isMobile, "What do you sell?", "Cleaning and disinfecting solutions");
});

test("Escape closes the suggestions and the typed words still search process names", async ({ page }) => {
  const field = await searchFieldAt(page, "/buscar", "¿Qué vendes?");
  await field.fill("vigilancia");
  await expect(page.getByRole("listbox", { name: "Categorías sugeridas" })).toBeVisible();
  await field.press("Escape");
  await expect(page.getByRole("listbox", { name: "Categorías sugeridas" })).toBeHidden();
  await expect(field).toHaveAttribute("aria-expanded", "false");
  await field.press("Enter");

  await expect(page).toHaveURL(/\/buscar\?q=vigilancia$/);
  await expect(cards(page)).toHaveCount(1);
});

test("a category picked on the landing travels to the results", async ({ page }) => {
  await page.clock.setFixedTime(NOON_18_DEC);
  await page.goto("/");
  const field = page.getByRole("combobox", { name: "¿Qué vendes?" });
  await field.fill("computadores");
  await expect(page.getByRole("option", { name: /Computadores/ })).toBeVisible();
  await field.press("ArrowDown");
  await field.press("Enter");
  await expect(field).toHaveValue("Computadores");
  await page.getByRole("search").getByRole("button", { name: "Buscar" }).click();

  await expect(page).toHaveURL(/\/buscar\?c=432115&r=$/);
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page).first()).toContainText("Adquisición de computadores portátiles");
});

test("words that match no process name but only one category open that category", async ({ page, isMobile }) => {
  await page.clock.setFixedTime(NOON_18_DEC);
  await page.goto("/en/buscar?q=fuel");

  await expect(page).toHaveURL(/\/en\/buscar\?c=151015$/);
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page).first()).toContainText("Suministro de combustible para el parque automotor");
  await expectChosen(page, isMobile, "What do you sell?", "Petroleum and distillates");
});

test("the category opened for the words keeps the other filters and the way back", async ({ page }) => {
  await page.clock.setFixedTime(NOON_18_DEC);
  await page.goto("/en");
  await page.goto("/en/buscar?q=fuel&r=Nari%C3%B1o&orden=valor");

  await expect(page).toHaveURL(/\/en\/buscar\?c=151015&r=Nari%C3%B1o&orden=valor$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/en$/);
});

test("words that match no process name but several categories offer them", async ({ page }) => {
  await page.clock.setFixedTime(NOON_18_DEC);
  await page.goto("/en/buscar?q=cleaning");
  await expect(
    page.getByText("No open contract mentions “cleaning” in its name. Pick one of these categories:"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cleaning and disinfecting solutions" }).click();

  await expect(page).toHaveURL(/\/en\/buscar\?c=471318$/);
  await expect(cards(page)).toHaveCount(2);
});

test("a shared link to a category with no open contracts today still names the filter", async ({ page, isMobile }) => {
  await page.clock.setFixedTime(NOON_18_DEC);
  await page.goto("/buscar?c=101015");
  await expect(
    page.getByRole("heading", {
      name: "No hay contratos abiertos con esta búsqueda",
    }),
  ).toBeVisible();
  await expectChosen(page, isMobile, "¿Qué vendes?", "Categoría 101015");
});
