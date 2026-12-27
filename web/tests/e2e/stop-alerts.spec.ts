import { expect, type Page, test } from "@playwright/test";
import { FAKE_OFFLINE_KEY, FAKE_SIGNATURE } from "../../src/lib/account/fake-account";
import type { SearchProfile } from "../../src/lib/account/search-profile";
import { EMAIL, readAccountState, seedAccount } from "./fake-account";

test.use({ reducedMotion: "reduce" });

const PROFILE: SearchProfile = { category: "471318", region: "", amount: "", lowOnly: false, alerts: true };
const LINK = `/dejar-alertas?cuenta=user-1&firma=${FAKE_SIGNATURE}`;

const alertsOn = async (page: Page) => (await readAccountState(page)).profiles?.[EMAIL].alerts;
const title = (page: Page) => page.getByRole("heading", { level: 1 });

test("opening the link stops nothing; its button does, without signing in", async ({ page }) => {
  await seedAccount(page, { profile: PROFILE });
  await page.goto(LINK);
  await expect(title(page)).toHaveText("¿Dejar de recibir alertas?");
  expect(await alertsOn(page)).toBe(true);
  await page.getByRole("button", { name: "Dejar de recibir alertas" }).click();
  await expect(title(page)).toHaveText("Alertas apagadas");
  await expect(title(page)).toBeFocused();
  expect(await alertsOn(page)).toBe(false);
});

test("alerts can be switched back on from My profile", async ({ page }) => {
  await seedAccount(page, { profile: PROFILE, signedIn: true });
  await page.goto(LINK);
  await page.getByRole("button", { name: "Dejar de recibir alertas" }).click();
  await page.getByRole("link", { name: "Ir a Mi perfil" }).click();
  const alerts = page.getByRole("switch", { name: "Recibir alertas" });
  await expect(alerts).not.toBeChecked();
  await alerts.check();
  await page.getByRole("button", { name: "Guardar perfil" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Perfil guardado" })).toBeVisible();
  expect(await alertsOn(page)).toBe(true);
});

test("a tampered link changes nothing and says so", async ({ page }) => {
  await seedAccount(page, { profile: PROFILE });
  await page.goto("/dejar-alertas?cuenta=user-1&firma=other");
  await page.getByRole("button", { name: "Dejar de recibir alertas" }).click();
  await expect(title(page)).toHaveText("Este enlace no sirve");
  expect(await alertsOn(page)).toBe(true);
});

test("a link without its signature is told apart at once", async ({ page }) => {
  await page.goto("/dejar-alertas?cuenta=user-1");
  await expect(title(page)).toHaveText("Este enlace no sirve");
  await expect(page.getByRole("button", { name: "Dejar de recibir alertas" })).toHaveCount(0);
});

test("a failure says so and can be tried again", async ({ page }) => {
  await seedAccount(page, { profile: PROFILE });
  await page.goto(LINK);
  await page.evaluate((key) => localStorage.setItem(key, "1"), FAKE_OFFLINE_KEY);
  await page.getByRole("button", { name: "Dejar de recibir alertas" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("No pudimos apagar las alertas");
  await page.evaluate((key) => localStorage.removeItem(key), FAKE_OFFLINE_KEY);
  await page.getByRole("button", { name: "Dejar de recibir alertas" }).click();
  await expect(title(page)).toHaveText("Alertas apagadas");
});

test("the email client's address opens the page that asks, in the alert's language", async ({ page }) => {
  await seedAccount(page, { profile: PROFILE });
  await page.goto(`/api/alerts/stop?cuenta=user-1&firma=${FAKE_SIGNATURE}&idioma=en`);
  await expect(page).toHaveURL(new RegExp(`/en/dejar-alertas\\?cuenta=user-1&firma=${FAKE_SIGNATURE}$`));
  await expect(title(page)).toHaveText("Stop getting alerts?");
  await page.getByRole("button", { name: "Stop alerts" }).click();
  await expect(title(page)).toHaveText("Alerts are off");
});

test("the page fits a 320 px screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(LINK);
  await expect(title(page)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});
