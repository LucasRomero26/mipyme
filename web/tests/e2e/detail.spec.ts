import { expect, type Page, test } from "@playwright/test";

// The build reads tests/fixtures/data (DATA_FIXTURES). CO1.REQ.9000002 is Buga's cleaning supplies, closing today at
// 3:00 p.m.: its entity had one bidder in 12 of 20 contracts, its category (471318) in 149 of 412 nationwide.
// CO1.REQ.9000005 has only a login link on SECOP and a category with no awards; CO1.REQ.9000007's category has 3.
// CO1.REQ.9000001 closed at 9:00 a.m.
test.use({ reducedMotion: "reduce" });

const NOON_18_DEC = new Date("2026-12-18T15:00:00Z");
const CLEANING = "/proceso/CO1-REQ-9000002";
const SECOP_SEARCH = "https://community.secop.gov.co/Public/Tendering/ContractNoticeManagement/Index";

async function openAt(page: Page, path: string) {
  await page.clock.setFixedTime(NOON_18_DEC);
  await page.goto(path);
}

const facts = (page: Page) => page.getByRole("definition");
const toast = (page: Page) => page.locator(".toast");

test("shows the key facts, the competition at the entity and in the category, and the steps before bidding", async ({ page }) => {
  await openAt(page, CLEANING);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Suministro de elementos de aseo para las sedes educativas");
  await expect(page.locator(".who")).toHaveText("MUNICIPIO DE EJEMPLO · Buga, Valle del Cauca");
  await expect(page.locator(".pills")).toContainText("Cierra hoy, 3:00");
  await expect(page.locator(".pills")).toContainText("Poca competencia");
  await expect(facts(page).first()).toHaveText("$45 M");
  await expect(page.locator(".facts")).toContainText("18 de diciembre");
  await expect(page.locator(".facts")).toContainText("Viernes, 3:00");
  await expect(page.locator(".facts")).toContainText("Mínima cuantía");
  await expect(page.locator(".facts")).toContainText("45 días");

  const [entity, category] = await page.locator(".comp-row").all();
  await expect(entity).toContainText("En esta entidad");
  await expect(entity).toContainText(/60\s?%/);
  await expect(entity).toContainText("Normalmente se presenta 1 empresa. Calculado con 20 contratos.");
  await expect(entity.locator(".people svg.on")).toHaveCount(1);
  await expect(category).toContainText("En Soluciones de limpieza y desinfección, en todo el país");
  await expect(category).toContainText(/36\s?%/);
  await expect(category).toContainText("Normalmente se presentan 2 empresas. Calculado con 412 contratos.");

  await expect(page.getByRole("heading", { name: "Antes de ofertar" })).toBeVisible();
  await expect(page.getByText("La app no dice si cumples los requisitos")).toBeVisible();
  await expect(page.locator(".about")).toContainText("PROC-002-2026");
  await expect(page.locator(".about")).toContainText("11 de diciembre de 2026");
  await expect(page.locator(".about")).toContainText("Soluciones de limpieza y desinfección");
  await expect(page.locator(".fresh")).toBeVisible();
  await expect(page).toHaveTitle(/^Suministro de elementos de aseo/);
});

test("speaks English under /en with the same path", async ({ page }) => {
  await openAt(page, `/en${CLEANING}`);
  await expect(page.locator(".facts")).toContainText("December 18");
  await expect(page.locator(".facts")).toContainText("45 days");
  await expect(page.locator(".comp-row").first()).toContainText("Usually 1 company bids.");
  await expect(page.locator(".comp-row").nth(1)).toContainText("In Cleaning and disinfecting solutions, nationwide");
  await expect(page.getByRole("heading", { name: "Before you bid" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to results" })).toHaveAttribute("href", "/en/buscar");
});

test("opens the process on SECOP in a new tab when it has a public link", async ({ page }) => {
  await openAt(page, CLEANING);
  const secop = page.getByRole("link", { name: /Ver (la convocatoria )?en el SECOP/ }).first();
  await expect(secop).toHaveAttribute("href", /noticeUID=CO1\.NTC\.9000002$/);
  await expect(secop).toHaveAttribute("target", "_blank");
});

test("offers to search SECOP with the reference copied when SECOP gives only a login link", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await context.route("https://community.secop.gov.co/**", (route) => route.fulfill({ body: "SECOP" }));
  await openAt(page, "/proceso/CO1-REQ-9000005");
  const search = page.locator("a.btn:visible", { hasText: "Buscar en el SECOP" });
  await expect(search).toHaveAttribute("href", SECOP_SEARCH);
  const [secop] = await Promise.all([context.waitForEvent("page"), search.click()]);
  await secop.close();
  await expect(toast(page)).toHaveText("Copiamos la referencia PROC-005-2026: pégala en el buscador del SECOP.");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("PROC-005-2026");
});

test("says when there are no or too few awarded contracts to judge the competition", async ({ page }) => {
  await openAt(page, "/proceso/CO1-REQ-9000005");
  await expect(page.locator(".comp-row").first()).toContainText(/10\s?%/);
  await expect(page.locator(".comp-row").nth(1)).toContainText("Datos insuficientes");
  await expect(page.locator(".comp-row").nth(1)).toContainText("Todavía no hay contratos adjudicados para calcularlo.");

  await page.goto("/proceso/CO1-REQ-9000007");
  await expect(page.locator(".comp-row").nth(1)).toContainText("Datos insuficientes");
  await expect(page.locator(".comp-row").nth(1)).toContainText("Solo hay 3 contratos");
  await expect(page.locator(".comp-row").nth(1).locator(".people")).toHaveCount(0);
});

test("copies the page link", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openAt(page, CLEANING);
  await page.getByRole("button", { name: "Copiar enlace" }).locator("visible=true").click();
  await expect(toast(page)).toHaveText("Enlace copiado");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/proceso\/CO1-REQ-9000002$/);
});

test("goes back to the results with the search as it was", async ({ page }) => {
  await openAt(page, "/buscar?c=471318&r=Valle+del+Cauca");
  const card = page.locator(".res", { hasText: "Suministro de elementos de aseo para las sedes educativas" });
  await card.getByRole("link", { name: "Ver detalle" }).click();
  await expect(page).toHaveURL(/\/proceso\/CO1-REQ-9000002$/);
  await expect(page.getByRole("link", { name: "Volver a los resultados" })).toHaveAttribute(
    "href",
    "/buscar?c=471318&r=Valle+del+Cauca",
  );
  await page.getByRole("link", { name: "Volver a los resultados" }).click();
  await expect(page).toHaveURL(/\/buscar\?c=471318&r=Valle\+del\+Cauca$/);
  await expect(page.locator(".res", { hasText: "Suministro de elementos de aseo" })).toBeVisible();
});

test("says the contract was not found for an unknown or closed process", async ({ page }) => {
  await openAt(page, "/proceso/CO1-REQ-0000000");
  await expect(page.getByRole("heading", { name: "No encontramos este contrato" })).toBeVisible();
  await page.goto("/proceso/CO1-REQ-9000001");
  await expect(page.getByRole("heading", { name: "No encontramos este contrato" })).toBeVisible();
  await page.getByRole("link", { name: "Volver a buscar" }).click();
  await expect(page).toHaveURL(/\/buscar$/);
});

test("offers to retry when the data cannot be read", async ({ page }) => {
  await page.route("**/api/open-processes", (route) => route.fulfill({ status: 500 }));
  await openAt(page, CLEANING);
  await expect(page.getByRole("heading", { name: "No pudimos cargar el contrato" })).toBeVisible();
  await page.unroute("**/api/open-processes");
  await page.getByRole("button", { name: "Intentar de nuevo" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Suministro de elementos de aseo/);
});

test("keeps the actions in a bar fixed at the bottom on phones", async ({ page }, testInfo) => {
  await openAt(page, CLEANING);
  const bar = page.locator(".mbar");
  if (testInfo.project.name === "phone") {
    await expect(bar).toBeVisible();
    await expect(bar).toHaveCSS("position", "fixed");
    await expect(bar.getByRole("link", { name: /Ver en el SECOP/ })).toBeVisible();
    await expect(bar.getByRole("button", { name: "Copiar enlace" })).toBeVisible();
    await expect(page.locator(".head .cta")).toBeHidden();
  } else {
    await expect(bar).toBeHidden();
    await expect(page.locator(".head .cta").getByRole("link", { name: /Ver la convocatoria en el SECOP/ })).toBeVisible();
  }
});

test("warns when the competition figures are out of date", async ({ page }) => {
  const stale = page.getByText("Las cifras de competencia tienen más de 9 días");
  await openAt(page, "/proceso/CO1-REQ-9000007");
  await expect(page.locator(".comp-row").first()).toContainText(/35\s?%/);
  await expect(stale).toHaveCount(0);
  // The weekly fixture load is from 13 December, more than nine days before the 23rd.
  await page.clock.setFixedTime(new Date("2026-12-23T15:00:00Z"));
  await page.reload();
  await expect(stale).toBeVisible();
});

test("no horizontal overflow at 320 px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await openAt(page, CLEANING);
  await expect(page.locator(".comp-row").nth(1)).toContainText(/36\s?%/);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBe(0);
});
