import { expect, type Page, test } from "@playwright/test";

// The build reads tests/fixtures/data (DATA_FIXTURES). Open at noon on 18 December, by town: Buga 5 (low competition),
// Medellín 5, Popayán 4, Tuluá 4 (no awards yet), Bogotá 2, plus 3 from a national entity that stay off the map.
test.use({ reducedMotion: "reduce" });

const NOON_18_DEC = new Date("2026-12-18T15:00:00Z");

async function openAt(page: Page, path: string) {
  await page.clock.setFixedTime(NOON_18_DEC);
  await page.goto(path);
  await expect(page.locator(".res").first()).toBeVisible();
}

const bubble = (page: Page, town: string) => page.getByRole("button", { name: new RegExp(`^${town},`) });
const cards = (page: Page) => page.locator(".res");

test.describe("on a wide screen", () => {
  test.beforeEach(({ isMobile }) => test.skip(isMobile, "the map sits beside the list only on wide screens"));

  test("shows one bubble per town, named with its results and competition level", async ({ page }) => {
    await openAt(page, "/buscar");
    await expect(page.locator(".map-head")).toContainText("5 municipios");
    await expect(bubble(page, "Buga")).toHaveAccessibleName("Buga, 5 abiertos, Poca competencia");
    await expect(bubble(page, "Tuluá")).toHaveAccessibleName("Tuluá, 4 abiertos, Datos insuficientes");
    await expect(page.locator(".bub")).toHaveCount(5);
  });

  test("a town chosen with the keyboard opens its card and filters the list; Escape undoes both", async ({ page }) => {
    await openAt(page, "/buscar");
    await bubble(page, "Buga").focus();
    await page.keyboard.press("Enter");

    const townCard = page.getByRole("dialog", { name: "Buga" });
    await expect(townCard).toBeFocused();
    await expect(townCard).toContainText("5 abiertos");
    await expect(townCard.locator("li")).toHaveCount(2);
    await expect(cards(page)).toHaveCount(5);
    await expect(page.getByRole("button", { name: "Quitar filtro de Buga" })).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(townCard).toBeHidden();
    await expect(bubble(page, "Buga")).toBeFocused();
    await expect(cards(page)).toHaveCount(10);
  });

  test("the town chip clears the filter and hands focus to the first result", async ({ page }) => {
    await openAt(page, "/buscar");
    await bubble(page, "Popayán").click();
    await expect(cards(page)).toHaveCount(4);
    await page.getByRole("button", { name: "Quitar filtro de Popayán" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(cards(page)).toHaveCount(10);
    await expect(cards(page).first()).toBeFocused();
  });

  test("a screen reader's activation, a click on the bubble itself, chooses the town", async ({ page }) => {
    await openAt(page, "/buscar");
    await bubble(page, "Medellín").dispatchEvent("click");
    await expect(page.getByRole("dialog", { name: "Medellín" })).toBeVisible();
  });

  test("closing the card hands focus back to its bubble", async ({ page }) => {
    await openAt(page, "/buscar");
    await bubble(page, "Medellín").click();
    await page.getByRole("dialog", { name: "Medellín" }).getByRole("button", { name: "Cerrar" }).click();
    await expect(bubble(page, "Medellín")).toBeFocused();
  });

  test("Escape in the category field leaves the chosen town alone", async ({ page }) => {
    await openAt(page, "/buscar");
    await bubble(page, "Medellín").click();
    await page.locator("input[role=combobox]").focus();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Medellín" })).toBeVisible();
  });

  test("names Bogotá once, though Divipola calls the town as its district", async ({ page }) => {
    await openAt(page, "/buscar?r=Bogot%C3%A1+D.C.");
    await expect(cards(page).filter({ hasText: "Bogotá D.C., Bogotá D.C." })).toHaveCount(0);
    await expect(cards(page).filter({ hasText: "Bogotá D.C." }).first()).toBeVisible();
  });

  test("hovering a result highlights its town, and hovering a town highlights its results", async ({ page }) => {
    await openAt(page, "/buscar");
    const buga = cards(page).filter({ hasText: "Buga, Valle del Cauca" });
    await buga.first().hover();
    await expect(bubble(page, "Buga")).toHaveClass(/\bhl\b/);
    // The other results from Buga stay as they are: only the hovered card reacts.
    await expect(buga.nth(1)).not.toHaveClass(/\bhl\b/);
    await bubble(page, "Medellín").hover();
    await expect(cards(page).filter({ hasText: "Medellín, Antioquia" }).first()).toHaveClass(/\bhl\b/);
  });

  test("highlights the chosen department and keeps national entities off the map", async ({ page }) => {
    await openAt(page, "/buscar?r=Valle+del+Cauca");
    await expect(page.locator(".dept.on")).toHaveCount(1);
    await expect(page.locator(".bub")).toHaveCount(2);
    await expect(page.locator(".map-legend")).toContainText("Las entidades nacionales no aparecen en el mapa.");
  });

  test("the zoom buttons change the view and the fit button brings the region back", async ({ page }) => {
    await openAt(page, "/buscar");
    const map = page.locator(".map-box > svg");
    await expect(page.locator(".dept").first()).toBeAttached();
    const start = await map.getAttribute("viewBox");
    await page.getByRole("button", { name: "Acercar" }).click();
    await expect(map).not.toHaveAttribute("viewBox", start!);
    await page.getByRole("button", { name: "Ver toda la región" }).click();
    await expect(map).toHaveAttribute("viewBox", start!);
  });

  test("the English map", async ({ page }) => {
    await openAt(page, "/en/buscar");
    await expect(page.locator(".map-head")).toContainText("Where they are");
    await expect(bubble(page, "Buga")).toHaveAccessibleName("Buga, 5 open, Low competition");
  });
});

test.describe("on a phone", () => {
  test.beforeEach(({ isMobile }) => test.skip(!isMobile, "the list comes first only on phones"));

  test("shows the list first and switches to the map and back", async ({ page }) => {
    await openAt(page, "/buscar");
    await expect(page.locator(".map-card")).toBeHidden();
    await page.getByRole("button", { name: "Ver mapa" }).click();
    await expect(page.locator(".map-card")).toBeVisible();
    await expect(page.locator(".list-col")).toBeHidden();

    // Seen from the whole country, Buga and Tuluá touch; Medellín stands alone.
    await bubble(page, "Medellín").click();
    await expect(page.getByRole("dialog", { name: "Medellín" })).toHaveClass(/\bsheet\b/);
    await page.getByRole("button", { name: "Ver los 5 en la lista" }).click();
    await expect(page.locator(".list-col")).toBeVisible();
    await expect(cards(page)).toHaveCount(5);
    await expect(page.getByRole("button", { name: "Ver mapa" })).toBeVisible();
  });

  test("the floating toggle never covers the footer", async ({ page }) => {
    await openAt(page, "/buscar");
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const toggle = await page.getByRole("button", { name: "Ver mapa" }).boundingBox();
    const footer = await page.locator("footer").boundingBox();
    expect(toggle!.y + toggle!.height).toBeLessThanOrEqual(footer!.y);
  });

  test("no horizontal overflow at 320 px with the map open", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await openAt(page, "/buscar");
    await page.getByRole("button", { name: "Ver mapa" }).click();
    await bubble(page, "Medellín").click();
    await expect(page.getByRole("dialog", { name: "Medellín" })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  });
});
