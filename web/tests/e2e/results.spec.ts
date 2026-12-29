import { expect, type Locator, type Page, test } from "@playwright/test";

// The build reads tests/fixtures/data (DATA_FIXTURES): 24 open processes loaded at 5:00 a.m. Bogotá on
// 18 December 2026; one of them closed at 9:00 a.m. that day.
test.use({ reducedMotion: "reduce" });

const NOON_18_DEC = new Date("2026-12-18T15:00:00Z");

async function openAt(page: Page, path: string, now = NOON_18_DEC) {
  await page.clock.setFixedTime(now);
  await page.goto(path);
  await expect(page.locator(".res").first()).toBeVisible();
}

const cards = (page: Page) => page.locator(".res");
const openTab = (page: Page) => page.getByRole("tab", { name: /Contratos abiertos|Open contracts/ });

test("the landing finder opens the matching open processes, national entities included", async ({ page }) => {
  await page.clock.setFixedTime(NOON_18_DEC);
  await page.goto("/");
  await page.getByLabel("¿Qué vendes?").fill("aseo");
  // Typing opens category suggestions over the fields below; Escape leaves the typed words.
  await page.getByLabel("¿Qué vendes?").press("Escape");
  await page.getByLabel("¿Dónde?").selectOption("Valle del Cauca");
  await page.getByRole("search").getByRole("button", { name: "Buscar" }).click();

  await expect(page).toHaveURL(/\/buscar\?q=aseo&r=Valle\+del\+Cauca$/);
  await expect(cards(page)).toHaveCount(3);
  await expect(openTab(page)).toContainText("3");
  await expect(cards(page).nth(1)).toContainText("Entidad nacional");
  await expect(cards(page).nth(1)).not.toContainText("Bogotá");
  await expect(cards(page).first()).toContainText("MUNICIPIO DE EJEMPLO · Buga, Valle del Cauca");
  await expect(page.getByRole("status").filter({ hasText: "3 contratos abiertos" })).toBeAttached();
});

test("lists every open process closing soonest first and hides the ones that already closed", async ({ page }) => {
  await openAt(page, "/buscar");
  await expect(openTab(page)).toContainText("23");
  await expect(page.getByText("Suministro de café")).toHaveCount(0);

  const first = cards(page).first();
  await expect(first).toContainText("Cierra hoy, 3:00 p. m.");
  await expect(first.locator(".pill.soon")).toBeVisible();
  await expect(first).toContainText("$45 M");
  await expect(first).toContainText("Mínima cuantía");
  await expect(first.getByRole("link", { name: /Ver en el SECOP/ })).toHaveAttribute("href", /OpportunityDetail\/Index\?noticeUID=/);
  await expect(cards(page).nth(1)).toContainText("Cierra mañana");
  await expect(cards(page).nth(2)).toContainText("Cierra en 3 días");
  await expect(cards(page).nth(2).locator(".pill.soon")).toBeVisible();
  await expect(cards(page).nth(3).locator(".pill.soon")).toHaveCount(0);
  await expect(cards(page).nth(4)).toContainText("Cierra en 6 días");
  await expect(cards(page).nth(4).locator(".pill.soon")).toHaveCount(0);

  const noLink = cards(page).nth(3);
  await expect(noLink).toContainText("Valor sin publicar");
  await expect(noLink).toContainText("Ref. PROC-005-2026");
  await expect(noLink.getByRole("link", { name: /SECOP/ })).toHaveCount(0);
  await expect(noLink.getByRole("link", { name: "Ver detalle" })).toHaveAttribute("href", "/proceso/CO1-REQ-9000005");
  // The buttons fill the card's row, shared with the SECOP link when there is one.
  const boxOf = async (part: Locator) => (await part.boundingBox())!;
  const widthOf = async (part: Locator) => (await boxOf(part)).width;
  const row = await widthOf(noLink.locator(".who"));
  const detail = (card: Locator) => card.getByRole("link", { name: "Ver detalle" });
  expect(await widthOf(detail(noLink))).toBeCloseTo(row, 0);
  const secopBox = await boxOf(first.getByRole("link", { name: /Ver en el SECOP/ }));
  const detailBox = await boxOf(detail(first));
  expect(detailBox.y).toBeCloseTo(secopBox.y, 0);
  expect(detailBox.x + detailBox.width - secopBox.x).toBeCloseTo(row, 0);
});

test("shows ten more results at a time without moving the page", async ({ page }) => {
  await openAt(page, "/buscar");
  await expect(cards(page)).toHaveCount(10);
  const more = page.getByRole("button", { name: "Mostrar más" });
  await more.scrollIntoViewIfNeeded();
  const tenth = cards(page).nth(9);
  const before = await tenth.boundingBox();

  await more.click();
  await expect(cards(page)).toHaveCount(20);
  expect((await tenth.boundingBox())?.y).toBeCloseTo(before!.y, 0);
  await expect(cards(page).nth(10)).toBeFocused();
  await expect(page.getByText("Mostrando 20 de 23")).toBeVisible();

  await more.click();
  await expect(cards(page)).toHaveCount(23);
  await expect(more).toHaveCount(0);
});

test("keeps the search, amount and sort in the URL and restores the previous search on back", async ({ page }) => {
  await openAt(page, "/buscar?q=aseo");
  await expect(cards(page)).toHaveCount(4);

  await page.getByRole("combobox", { name: /Ordenar/ }).selectOption("value");
  await expect(page).toHaveURL(/\/buscar\?q=aseo&orden=valor$/);
  await expect(cards(page).first()).toContainText("$380 M");

  if (await page.locator(".summary").isVisible()) await page.locator(".summary").click();
  await page.getByLabel("Valor", { exact: true }).selectOption("s");
  await page.getByRole("search").getByRole("button", { name: "Buscar" }).click();
  await expect(page).toHaveURL(/\/buscar\?q=aseo&a=s&orden=valor$/);
  await expect(cards(page)).toHaveCount(2);

  await page.goBack();
  await expect(page).toHaveURL(/\/buscar\?q=aseo&orden=valor$/);
  await expect(cards(page)).toHaveCount(4);
});

test("an empty search offers to search the whole country and to clear filters", async ({ page }) => {
  await page.clock.setFixedTime(NOON_18_DEC);
  await page.goto("/buscar?q=pavimentacion&r=Cauca&a=s");
  await expect(page.getByRole("heading", { name: "No hay contratos abiertos con esta búsqueda" })).toBeVisible();
  await expect(page.getByText("No encontramos “pavimentacion” en Cauca.")).toBeVisible();

  await page.getByRole("button", { name: "Buscar en todo el país" }).click();
  await expect(page).toHaveURL(/\/buscar\?q=pavimentacion&a=s$/);
  await expect(page.getByRole("button", { name: "Buscar en todo el país" })).toHaveCount(0);

  await page.getByRole("button", { name: "Quitar filtros" }).click();
  await expect(page).toHaveURL(/\/buscar\?q=pavimentacion$/);
  await expect(cards(page)).toHaveCount(1);
});

test("shows skeletons while loading and a retry when the data fails", async ({ page }) => {
  await page.clock.setFixedTime(NOON_18_DEC);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  let fail = true;
  await page.route("**/api/open-processes", async (route) => {
    await held;
    if (fail) await route.fulfill({ status: 500, body: "" });
    else await route.continue();
  });
  await page.goto("/buscar?q=aseo");
  await expect(page.locator(".list[aria-busy='true'] .skel")).toHaveCount(4);
  await expect(page.getByRole("status").filter({ hasText: "Cargando contratos…" })).toBeAttached();

  release();
  await expect(page.getByRole("alert").filter({ hasText: "No pudimos cargar los contratos" })).toBeVisible();
  await expect(page.getByLabel("¿Qué vendes?")).toHaveValue("aseo");

  fail = false;
  await page.getByRole("button", { name: "Intentar de nuevo" }).click();
  await expect(cards(page)).toHaveCount(4);
});

test("warns when the data is more than two days old", async ({ page }) => {
  await openAt(page, "/buscar", new Date("2026-12-20T15:00:00Z"));
  await expect(page.locator(".fresh")).toHaveText("Actualizado el 18 de dic, 5:00 a. m.");
  await expect(page.locator(".stale")).toContainText("Estos datos tienen más de 2 días");
});

test("speaks English on the English route", async ({ page }) => {
  await openAt(page, "/en/buscar?r=Antioquia");
  await expect(page.locator(".fresh")).toHaveText("Updated today, 5:00 AM");
  await expect(openTab(page)).toContainText("Open contracts");
  await expect(cards(page).first()).toContainText("Closes tomorrow");
  await expect(cards(page).first()).toContainText("National entity");
  await expect(cards(page).nth(1)).toContainText("COP 2.4B");
  await expect(cards(page).nth(1)).toContainText("Public tender");
  await expect(page.locator(".stale")).toHaveCount(0);
});

test("the English empty and error states", async ({ page }) => {
  await page.clock.setFixedTime(NOON_18_DEC);
  await page.goto("/en/buscar?q=pavimentacion&r=Cauca");
  await expect(page.getByRole("heading", { name: "No open contracts match this search" })).toBeVisible();
  await expect(page.getByText("We didn't find “pavimentacion” in Cauca.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Search all of Colombia" })).toBeVisible();

  await page.route("**/api/open-processes", (route) => route.fulfill({ status: 500, body: "" }));
  await page.reload();
  await expect(page.getByRole("alert").filter({ hasText: "We couldn't load the contracts" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
});

test("the English stale warning", async ({ page }) => {
  await openAt(page, "/en/buscar", new Date("2026-12-21T15:00:00Z"));
  await expect(page.locator(".stale")).toContainText("This data is more than 2 days old");
});

test.describe("on a phone", () => {
  test.beforeEach(({ isMobile }) => test.skip(!isMobile, "the summary bar replaces the form only on phones"));

  test("sums up the search and opens the form to edit it", async ({ page }) => {
    await openAt(page, "/buscar?q=aseo&r=Valle+del+Cauca&a=s");
    const summary = page.locator(".summary");
    await expect(summary).toContainText("aseo");
    await expect(summary).toContainText("Valle del Cauca · Hasta $100 M");
    await expect(page.getByLabel("Valor", { exact: true })).toHaveValue("s");
    await expect(page.getByRole("search")).toBeHidden();

    await summary.click();
    await expect(page.getByRole("search")).toBeVisible();
    await expect(page.getByLabel("¿Qué vendes?")).toBeFocused();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
