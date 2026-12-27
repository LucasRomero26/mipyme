import { expect, type Page, test } from "@playwright/test";
import { FAKE_OFFLINE_KEY } from "../../src/lib/account/fake-account";
import type { SearchProfile } from "../../src/lib/account/search-profile";
import { EMAIL, PASSWORD, readAccountState, seedAccount } from "./fake-account";

test.use({ reducedMotion: "reduce" });

const PROFILE: SearchProfile = { category: "471318", region: "Valle del Cauca", amount: "s", lowOnly: true, alerts: false };

const category = (page: Page, label = "Rubro") => page.getByRole("combobox", { name: label, exact: true });
const save = (page: Page) => page.getByRole("button", { name: "Guardar perfil" });
const saved = (page: Page) => page.getByRole("status").filter({ hasText: "Perfil guardado" });

async function setOffline(page: Page, offline: boolean) {
  await page.evaluate(
    ([key, on]) => (on ? localStorage.setItem(key, on) : localStorage.removeItem(key)),
    [FAKE_OFFLINE_KEY, offline ? "1" : ""] as const,
  );
}

test("saves the category, region, amount and low competition, and shows them on the next visit", async ({ page }) => {
  await seedAccount(page, { signedIn: true });
  await page.goto("/perfil");
  await category(page).fill("jabón");
  await page.getByRole("option", { name: /Soluciones de limpieza/ }).click();
  await page.getByLabel("Región").selectOption("Valle del Cauca");
  await page.getByLabel("Monto").selectOption("s");
  await page.getByRole("switch", { name: "Solo poca competencia" }).check();
  await save(page).click();
  await expect(saved(page)).toBeVisible();
  expect((await readAccountState(page)).profiles).toEqual({ [EMAIL]: PROFILE });

  await page.reload();
  await expect(category(page)).toHaveValue(/Soluciones de limpieza/);
  await expect(page.getByLabel("Región")).toHaveValue("Valle del Cauca");
  await expect(page.getByLabel("Monto")).toHaveValue("s");
  await expect(page.getByRole("switch", { name: "Solo poca competencia" })).toBeChecked();

  await page.getByLabel("Región").selectOption("");
  await expect(saved(page)).toHaveCount(0);
  await save(page).click();
  await expect(saved(page)).toBeVisible();
  expect((await readAccountState(page)).profiles).toEqual({ [EMAIL]: { ...PROFILE, region: "" } });
});

test("switches the daily alerts on and off, labelled as free during the launch", async ({ page }) => {
  await seedAccount(page, { signedIn: true, profile: PROFILE });
  await page.goto("/perfil");
  const alerts = page.getByRole("switch", { name: "Recibir alertas" });
  await expect(alerts).not.toBeChecked();
  await expect(page.getByText("Pro · gratis durante el lanzamiento")).toBeVisible();
  await expect(page.getByText(`A ${EMAIL}, hacia las 6:00 a. m.`)).toBeVisible();
  await alerts.check();
  await save(page).click();
  await expect(saved(page)).toBeVisible();
  expect((await readAccountState(page)).profiles).toEqual({ [EMAIL]: { ...PROFILE, alerts: true } });

  await page.reload();
  await expect(alerts).toBeChecked();
  await alerts.uncheck();
  await save(page).click();
  await expect(saved(page)).toBeVisible();
  expect((await readAccountState(page)).profiles).toEqual({ [EMAIL]: PROFILE });
});

test("asks for a category from the list before saving", async ({ page }) => {
  await seedAccount(page, { signedIn: true });
  await page.goto("/perfil");
  await category(page).fill("algo que nadie compra");
  await save(page).click();
  await expect(page.getByText("Falta el rubro")).toBeVisible();
  await expect(category(page)).toBeFocused();
  await expect(category(page)).toHaveAttribute("aria-invalid", "true");
  await expect(category(page)).toHaveValue("algo que nadie compra");
  expect((await readAccountState(page)).profiles).toEqual({});
});

test("a failed save says so, keeps what was entered and can be tried again", async ({ page }) => {
  await seedAccount(page, { signedIn: true, profile: PROFILE });
  await page.goto("/perfil");
  await page.getByLabel("Región").selectOption("Antioquia");
  await setOffline(page, true);
  await save(page).click();
  const alert = page.getByRole("main").getByRole("alert");
  await expect(alert).toContainText("No pudimos guardar tu perfil");
  await expect(saved(page)).toHaveCount(0);
  await expect(page.getByLabel("Región")).toHaveValue("Antioquia");
  await setOffline(page, false);
  await alert.getByRole("button", { name: "Intentar de nuevo" }).click();
  await expect(saved(page)).toBeVisible();
  await expect(alert).toHaveCount(0);
  await expect(save(page)).toBeFocused();
  expect((await readAccountState(page)).profiles).toEqual({ [EMAIL]: { ...PROFILE, region: "Antioquia" } });
});

test("a profile that can't be loaded offers a retry instead of an empty form", async ({ page }) => {
  await seedAccount(page, { signedIn: true, profile: PROFILE });
  await page.goto("/privacidad");
  await setOffline(page, true);
  await page.goto("/perfil");
  const alert = page.getByRole("main").getByRole("alert");
  await expect(alert).toContainText("No pudimos cargar tu perfil");
  await expect(save(page)).toHaveCount(0);
  await setOffline(page, false);
  await alert.getByRole("button", { name: "Intentar de nuevo" }).click();
  await expect(page.getByLabel("Región")).toHaveValue("Valle del Cauca");
});

test("without the list of categories the profile offers a retry, since nothing could be saved", async ({ page }) => {
  await seedAccount(page, { signedIn: true });
  await page.route("**/api/categories", (route) => route.abort());
  await page.goto("/perfil");
  const alert = page.getByRole("main").getByRole("alert");
  await expect(alert).toContainText("No pudimos cargar tu perfil");
  await page.unroute("**/api/categories");
  await alert.getByRole("button", { name: "Intentar de nuevo" }).click();
  await expect(category(page)).toBeVisible();
});

test("a signed-out visitor signs in first and comes back to the profile", async ({ page }) => {
  await seedAccount(page, { profile: PROFILE });
  await page.goto("/en/perfil");
  await expect(page).toHaveURL(/\/en\/ingresar\?volver=%2Fen%2Fperfil$/);
  await page.getByLabel("Email", { exact: true }).fill(EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.locator("form").getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/en\/perfil$/);
  await expect(page.getByLabel("Region")).toHaveValue("Valle del Cauca");
});

test("saves the profile in English", async ({ page }) => {
  await seedAccount(page, { signedIn: true });
  await page.goto("/en/perfil");
  await category(page, "Category").fill("laptops");
  await page.getByRole("option", { name: /Computers/ }).click();
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Profile saved" })).toBeVisible();
  await page.reload();
  await expect(category(page, "Category")).toHaveValue("Computers");
});

test("the profile fits a 320 px screen, suggestions open", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await seedAccount(page, { signedIn: true, profile: PROFILE });
  await page.goto("/perfil");
  await category(page).fill("computadores");
  await expect(page.getByRole("option").first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});
