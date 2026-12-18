import { expect, test } from "@playwright/test";

// The build reads tests/fixtures/data (DATA_FIXTURES): a daily load at 5:00 a.m. Bogotá on 18 December 2026.
test.use({ reducedMotion: "reduce" });

test("shows the live figures of the last load", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-18T15:00:00Z"));
  await page.goto("/");
  const live = page.locator(".live");
  await expect(live).toContainText("262");
  await expect(live).toContainText("$7,1 billones");
  await expect(live).toContainText("Hoy, 5:00 a. m.");
  await expect(page.getByRole("status")).toHaveCount(0);
});

test("features a real open process in the hero card", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-18T15:00:00Z"));
  await page.goto("/");
  const deal = page.locator(".deal");
  await expect(deal).toContainText("Mantenimiento de la infraestructura física de la sede educativa rural");
  await expect(deal).toContainText("MUNICIPIO DE EJEMPLO");
  await expect(deal).toContainText("$115 M");
  await expect(deal).toContainText("Cierra en 3 días");
});

test("says yesterday the next day, in English too", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-19T15:00:00Z"));
  await page.goto("/en");
  await expect(page.locator(".live")).toContainText("Yesterday, 5:00 AM");
  await expect(page.locator(".live")).toContainText("COP 7.1T");
});

test("warns when the daily data is more than two days old", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-21T15:00:00Z"));
  await page.goto("/");
  await expect(page.getByRole("status")).toContainText("Estos datos tienen más de 2 días");
});

test("falls back to the illustrative card once the featured process has closed", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-21T15:00:00Z"));
  await page.goto("/");
  const deal = page.locator(".deal");
  await expect(deal).not.toContainText("MUNICIPIO DE EJEMPLO");
  await expect(deal).toContainText("Cierra en 12 días");
});

test("warns about old data in English too", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-21T15:00:00Z"));
  await page.goto("/en");
  await expect(page.getByRole("status")).toContainText("This data is more than 2 days old");
});
