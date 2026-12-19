import { expect, type Page, test } from "@playwright/test";

// The build reads tests/fixtures/data (DATA_FIXTURES). PAA.9000001 is Buga's cleaning supplies for February 2027,
// 30 million by mínima cuantía, with a contact in its plan; PAA.9000002 is Medellín's for January 2027, with none.
test.use({ reducedMotion: "reduce" });

const NOON_18_DEC = new Date("2026-12-18T15:00:00Z");
const BUGA = "/compra/47/PAA-9000001";

async function openAt(page: Page, path: string) {
  await page.clock.setFixedTime(NOON_18_DEC);
  await page.goto(path);
}

const card = (page: Page, heading: RegExp) =>
  page.locator(".card").filter({ has: page.getByRole("heading", { name: heading }) });

test("shows the expected month, estimated value, indicators and the entity's contact", async ({ page }) => {
  await openAt(page, BUGA);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Compra de insumos de aseo para las escuelas del municipio");
  await expect(page.locator(".pills")).toContainText("Compra planeada");
  await expect(page.locator(".facts")).toContainText("$30 M");
  await expect(page.locator(".facts")).toContainText("febrero de 2027");
  await expect(page.locator(".facts")).toContainText("Mínima cuantía");
  await expect(card(page, /Todavía no ha abierto/)).toContainText("cerca de febrero de 2027");
  await expect(card(page, /¿Hay competencia\?/)).toBeVisible();
  await expect(card(page, /¿Cuánto se paga\?/).locator(".pb-pin")).toHaveText("Esta compra$30 M");
  await expect(card(page, /Quién suele ganar/).getByRole("listitem")).toHaveCount(3);

  const contact = page.locator(".contact");
  await expect(contact).toContainText("Oficina de Contratación");
  await expect(contact.getByRole("link", { name: "contratacion@buga.example.gov.co" })).toHaveAttribute(
    "href",
    /^mailto:contratacion@buga\.example\.gov\.co\?subject=Compra%20de%20insumos/,
  );
  await expect(contact.getByRole("link", { name: "6022280000 105" })).toHaveAttribute("href", "tel:6022280000");
});

test("is in English under /en", async ({ page }) => {
  await openAt(page, `/en${BUGA}`);
  await expect(page.locator(".pills")).toContainText("Planned purchase");
  await expect(page.locator(".facts")).toContainText("February 2027");
  await expect(page.locator(".contact")).toContainText("Oficina de Contratación");
  await expect(card(page, /What does it pay\?/).locator(".pb-pin")).toHaveText("This purchaseCOP 30M");
});

test("says when the entity published no contact, and offers no email", async ({ page }) => {
  await openAt(page, "/compra/47/PAA-9000002");
  await expect(card(page, /Todavía no ha abierto/)).toContainText("La entidad no publicó un contacto para esta compra.");
  await expect(page.getByRole("link", { name: /Escribir a la entidad/ })).toHaveCount(0);
  await expect(card(page, /¿Cuánto se paga\?/)).toContainText("Datos insuficientes");
});

test("offers to retry when the contact can't be loaded", async ({ page }) => {
  let fail = true;
  await page.route("**/api/plan-contact/**", (route) => (fail ? route.fulfill({ status: 500 }) : route.fallback()));
  await openAt(page, BUGA);
  const plan = card(page, /Todavía no ha abierto/);
  await expect(plan).toContainText("El contacto no está disponible por ahora.");
  fail = false;
  await plan.getByRole("button", { name: "Intentar de nuevo" }).click();
  await expect(page.locator(".contact")).toContainText("Oficina de Contratación");
});

test("says a purchase is gone when it is not in its sector's plan", async ({ page }) => {
  await openAt(page, "/compra/47/PAA-9999999");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("No encontramos esta compra planeada");
  const response = await page.goto("/compra/ab/PAA-9000001");
  expect(response?.status()).toBe(404);
});

test("gives a contact only for a purchase in the sector's plan", async ({ request }) => {
  expect((await request.get("/api/plan-contact/47/PAA.9000001")).status()).toBe(200);
  expect((await request.get("/api/plan-contact/76/PAA.9000001")).status()).toBe(404);
  expect((await request.get("/api/plan-contact/47/PAA.9999999")).status()).toBe(404);
});

test("opens from the planned purchases tab and goes back to the same search", async ({ page }) => {
  await openAt(page, "/buscar?c=471318&tab=planeadas");
  const buga = page.locator(".res").filter({ hasText: "Compra de insumos de aseo" });
  await buga.getByRole("link", { name: "Ver detalle" }).click();
  await expect(page).toHaveURL(/\/compra\/47\/PAA-9000001$/);
  await page.getByRole("link", { name: "Volver a los resultados" }).click();
  await expect(page).toHaveURL(/\/buscar\?c=471318&tab=planeadas$/);
});

test("makes emailing the entity the main action, in a bar at the bottom on phones", async ({ page }, testInfo) => {
  await openAt(page, BUGA);
  const bar = page.locator(".mbar");
  if (testInfo.project.name === "phone") {
    await expect(bar.getByRole("link", { name: "Escribir a la entidad" })).toHaveAttribute("href", /^mailto:contratacion@/);
    await expect(bar.getByRole("button", { name: "Copiar enlace" })).toBeVisible();
    await expect(page.locator(".head .cta")).toBeHidden();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  } else {
    await expect(bar).toBeHidden();
    await expect(page.locator(".head .cta").getByRole("link", { name: "Escribir a la entidad" })).toHaveAttribute(
      "href",
      /^mailto:contratacion@/,
    );
  }
});

test("names its main action in English under /en", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "phone", "The bar's short label is covered above.");
  await openAt(page, `/en${BUGA}`);
  await expect(page.locator(".head .cta").getByRole("link", { name: "Email the entity" })).toBeVisible();
});
