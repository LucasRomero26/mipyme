import { expect, type Page, test } from "@playwright/test";
import { SESSION_MARKER } from "../../src/lib/account/account";
import { FAKE_ACCOUNT_KEY, FAKE_OFFLINE_KEY } from "../../src/lib/account/fake-account";
import type { SearchProfile } from "../../src/lib/account/search-profile";
import { EMAIL, readAccountState, seedAccount } from "./fake-account";

test.use({ reducedMotion: "reduce" });

const PROFILE: SearchProfile = { category: "761115", region: "", amount: "", lowOnly: false, alerts: false };

const askToDelete = (page: Page) => page.getByRole("button", { name: "Borrar mi cuenta" });
const dialog = (page: Page) => page.getByRole("dialog", { name: "¿Borrar tu cuenta?" });

test("deleting the account asks first, then deletes it with its profile and signs out", async ({ page }) => {
  await seedAccount(page, { signedIn: true, profile: PROFILE });
  await page.goto("/perfil");
  await askToDelete(page).click();
  await expect(dialog(page)).toContainText("tu correo y tu perfil de búsqueda. No se puede deshacer.");
  await expect(dialog(page).getByRole("button", { name: "Cancelar" })).toBeFocused();
  await dialog(page).getByRole("button", { name: "Borrar para siempre" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Borramos tu cuenta");
  await expect(page.getByRole("link", { name: "Ingresar" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Mi cuenta" })).toHaveCount(0);
  expect(await readAccountState(page)).toMatchObject({ users: {}, profiles: {}, session: null });
  await page.getByRole("link", { name: "Buscar contratos" }).last().click();
  await expect(page).toHaveURL(/\/buscar$/);
});

test("changing one's mind keeps the account", async ({ page }) => {
  await seedAccount(page, { signedIn: true, profile: PROFILE });
  await page.goto("/perfil");
  await askToDelete(page).click();
  await dialog(page).getByRole("button", { name: "Cancelar" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(askToDelete(page)).toBeFocused();
  await askToDelete(page).click();
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  expect((await readAccountState(page)).profiles).toEqual({ [EMAIL]: PROFILE });
});

test("a failed deletion says so and can be tried again", async ({ page }) => {
  await seedAccount(page, { signedIn: true });
  await page.goto("/perfil");
  await askToDelete(page).click();
  await page.evaluate((key) => localStorage.setItem(key, "1"), FAKE_OFFLINE_KEY);
  const confirm = dialog(page).getByRole("button", { name: "Borrar para siempre" });
  await confirm.click();
  await expect(dialog(page).getByRole("alert")).toContainText("No pudimos borrar tu cuenta.");
  expect(Object.keys((await readAccountState(page)).users ?? {})).toEqual([EMAIL]);
  await page.evaluate((key) => localStorage.removeItem(key), FAKE_OFFLINE_KEY);
  await confirm.click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Borramos tu cuenta");
});

test("deletes the account in English", async ({ page }) => {
  await seedAccount(page, { signedIn: true });
  await page.goto("/en/perfil");
  await page.getByRole("button", { name: "Delete my account" }).click();
  const english = page.getByRole("dialog", { name: "Delete your account?" });
  await expect(english).toContainText("This can't be undone.");
  await english.getByRole("button", { name: "Delete for good" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("We deleted your account");
});

test("a session that ended elsewhere asks to sign in again", async ({ page }) => {
  await seedAccount(page, { signedIn: true });
  await page.goto("/perfil");
  await expect(askToDelete(page)).toBeVisible();
  await page.evaluate(
    ([key, marker]) => {
      localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!), session: null }));
      localStorage.removeItem(marker);
    },
    [FAKE_ACCOUNT_KEY, SESSION_MARKER] as const,
  );
  await askToDelete(page).click();
  await dialog(page).getByRole("button", { name: "Borrar para siempre" }).click();
  await expect(page).toHaveURL(/\/ingresar\?volver=%2Fperfil$/);
});

test("the confirmation fits a 320 px screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await seedAccount(page, { signedIn: true });
  await page.goto("/perfil");
  await askToDelete(page).click();
  const box = (await dialog(page).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});
