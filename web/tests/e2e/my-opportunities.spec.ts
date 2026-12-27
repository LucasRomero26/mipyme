import { expect, type Page, test } from "@playwright/test";
import { FAKE_OFFLINE_KEY } from "../../src/lib/account/fake-account";
import type { SearchProfile } from "../../src/lib/account/search-profile";
import { EMAIL, PASSWORD, readAccountState, seedAccount } from "./fake-account";

test.use({ reducedMotion: "reduce" });

// Both of its open processes in the fixtures were published on 12 December.
const PROFILE: SearchProfile = { category: "761115", region: "", amount: "", lowOnly: false, alerts: false };
const OWN_SEARCH = /\/buscar\?c=761115$/;
const NOON_18_DEC = new Date("2026-12-18T17:00:00Z");

test.beforeEach(({ page }) => page.clock.setFixedTime(NOON_18_DEC));

const greeting = (page: Page) => page.getByRole("region", { name: /Tus oportunidades de hoy|Your opportunities today/ });
const invite = (page: Page) => page.getByRole("region", { name: /Guarda lo que buscas|Save what you look for/ });
const cards = (page: Page) => page.locator(".res");

test("the account menu opens the search with the profile applied and says what is new", async ({ page }) => {
  await seedAccount(page, { signedIn: true, profile: PROFILE });
  await page.goto("/ciudadana");
  await page.getByRole("button", { name: "Mi cuenta" }).click();
  await page.getByRole("link", { name: "Ver mis oportunidades" }).click();
  await expect(page).toHaveURL(OWN_SEARCH);
  await expect(greeting(page)).toContainText("2 contratos nuevos de tu perfil en los últimos 7 días.");
  await expect(greeting(page).getByRole("listitem")).toHaveText([/Servicios de limpieza/, "Todo el país"]);
  await expect(cards(page)).toHaveCount(2);
  await greeting(page).getByRole("link", { name: "Editar perfil" }).click();
  await expect(page).toHaveURL(/\/perfil$/);
});

test("exploring other filters keeps the saved profile, one click away", async ({ page }) => {
  await seedAccount(page, { signedIn: true, profile: PROFILE });
  await page.goto("/buscar?c=761115");
  await expect(greeting(page)).toBeVisible();
  await page.getByRole("button", { name: "Solo poca competencia" }).click();
  await expect(page).toHaveURL(/competencia=poca/);
  await expect(greeting(page)).toHaveCount(0);
  expect((await readAccountState(page)).profiles).toEqual({ [EMAIL]: PROFILE });
  await page.getByRole("button", { name: "Mi cuenta" }).click();
  await page.getByRole("link", { name: "Ver mis oportunidades" }).click();
  await expect(page).toHaveURL(OWN_SEARCH);
  await expect(greeting(page)).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver mis oportunidades" })).toBeHidden();
});

test("says when nothing is new, without hiding what is still open", async ({ page }) => {
  await seedAccount(page, { signedIn: true, profile: { category: "471318", region: "", amount: "s", lowOnly: false, alerts: false } });
  await page.goto("/buscar?perfil=mio");
  await expect(greeting(page)).toContainText("Sin contratos nuevos en los últimos 7 días.");
  await expect(greeting(page).getByRole("listitem")).toHaveCount(3);
  await expect(cards(page)).toHaveCount(2);
});

test("signing in from the home page opens my opportunities", async ({ page }) => {
  await seedAccount(page, { profile: PROFILE });
  await page.goto("/en/ingresar");
  await page.getByLabel("Email", { exact: true }).fill(EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.locator("form").getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/en\/buscar\?c=761115$/);
  await expect(greeting(page)).toContainText("2 new contracts for your profile in the last 7 days.");
});

test("a business without a profile can keep its search as one, and then see its opportunities", async ({ page }) => {
  await seedAccount(page, { signedIn: true });
  await page.goto("/buscar?c=761115&r=Antioquia&competencia=poca&orden=valor");
  await invite(page).getByRole("link", { name: "Guardar esta búsqueda" }).click();
  await expect(page).toHaveURL(/\/perfil\?c=761115&r=Antioquia&competencia=poca$/);
  await expect(page.getByText("Trajimos tu búsqueda.")).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Rubro", exact: true })).toHaveValue(/Servicios de limpieza/);
  await expect(page.getByRole("switch", { name: "Solo poca competencia" })).toBeChecked();
  await page.getByRole("switch", { name: "Solo poca competencia" }).uncheck();
  await expect(page.getByRole("main").getByRole("link", { name: "Ver mis oportunidades" })).toHaveCount(0);
  await page.getByRole("button", { name: "Guardar perfil" }).click();
  await page.getByRole("main").getByRole("link", { name: "Ver mis oportunidades" }).click();
  await expect(page).toHaveURL(/\/buscar\?c=761115&r=Antioquia$/);
  await expect(greeting(page)).toBeVisible();
  await expect(invite(page)).toHaveCount(0);
});

test("my opportunities without a profile opens the whole search and offers to create one", async ({ page }) => {
  await seedAccount(page, { signedIn: true });
  await page.goto("/buscar?perfil=mio");
  await expect(page).toHaveURL(/\/buscar$/);
  await expect(invite(page).getByRole("link", { name: "Crear mi perfil" })).toHaveAttribute("href", "/perfil");
  await expect(cards(page).first()).toBeVisible();
});

test("signing up from a search fills the profile with it", async ({ page }) => {
  await page.goto("/buscar?c=761115&r=Antioquia");
  await page.getByRole("link", { name: "Ingresar" }).click();
  await page.getByRole("button", { name: "Crear cuenta" }).first().click();
  await page.getByLabel("Correo", { exact: true }).fill(EMAIL);
  await page.getByLabel("Contraseña", { exact: true }).fill(PASSWORD);
  await page.getByRole("checkbox").check();
  await page.locator("form").getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByRole("heading", { name: "Revisa tu correo" })).toBeVisible();
  const { outbox = [] } = await readAccountState(page);
  await page.goto(outbox.at(-1)!.link);
  await expect(page.getByText("Tu correo quedó confirmado")).toBeVisible();
  await page.getByLabel("Correo", { exact: true }).fill(EMAIL);
  await page.getByLabel("Contraseña", { exact: true }).fill(PASSWORD);
  await page.locator("form").getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(/\/perfil\?c=761115&r=Antioquia$/);
  await expect(page.getByRole("combobox", { name: "Rubro", exact: true })).toHaveValue(/Servicios de limpieza/);
  await expect(page.getByLabel("Región")).toHaveValue("Antioquia");
});

test("a signed-out visitor who asks for their opportunities signs in first", async ({ page }) => {
  await seedAccount(page, { profile: PROFILE });
  await page.goto("/buscar?perfil=mio");
  await expect(page).toHaveURL(/\/ingresar\?volver=%2Fbuscar%3Fperfil%3Dmio$/);
});

test("a profile that can't be read leaves the search working and offers a retry", async ({ page }) => {
  await seedAccount(page, { signedIn: true, profile: PROFILE });
  await page.goto("/privacidad");
  await page.evaluate((key) => localStorage.setItem(key, "1"), FAKE_OFFLINE_KEY);
  await page.goto("/buscar?perfil=mio");
  const alert = page.getByRole("main").getByRole("alert");
  await expect(alert).toContainText("No pudimos cargar tu perfil");
  await expect(cards(page).first()).toBeVisible();
  await page.evaluate((key) => localStorage.removeItem(key), FAKE_OFFLINE_KEY);
  await alert.getByRole("button", { name: "Intentar de nuevo" }).click();
  await expect(page).toHaveURL(OWN_SEARCH);
  await expect(greeting(page)).toBeVisible();
});

test("a session that can't be checked is not taken for signed out", async ({ page }) => {
  await seedAccount(page, { signedIn: true, profile: PROFILE });
  await page.goto("/en/privacidad");
  await page.evaluate((key) => localStorage.setItem(key, "1"), FAKE_OFFLINE_KEY);
  for (const path of ["/en/buscar?perfil=mio", "/en/perfil"]) {
    await page.goto(path);
    await expect(page.getByRole("main").getByRole("alert")).toContainText("We couldn't load your profile.");
  }
  await expect(page).toHaveURL(/\/en\/perfil$/);
});

test("in English, the invitation carries the search to the profile", async ({ page }) => {
  await seedAccount(page, { signedIn: true });
  await page.goto("/en/buscar?c=761115&a=m");
  await invite(page).getByRole("link", { name: "Save this search" }).click();
  await expect(page.getByText("We brought your search.")).toBeVisible();
  await expect(page.getByLabel("Amount")).toHaveValue("m");
  await page.getByRole("button", { name: "Save profile" }).click();
  await page.getByRole("main").getByRole("link", { name: "See my opportunities" }).click();
  await expect(page).toHaveURL(/\/en\/buscar\?c=761115&a=m$/);
  await expect(greeting(page)).toBeVisible();
});

test("a category that is not in the list never reaches the profile", async ({ page }) => {
  await seedAccount(page, { signedIn: true });
  await page.goto("/perfil?c=999999&r=Antioquia");
  await expect(page.getByLabel("Región")).toHaveValue("Antioquia");
  await page.getByRole("button", { name: "Guardar perfil" }).click();
  await expect(page.getByText("Falta el rubro")).toBeVisible();
});

test("a signed-out search shows neither greeting nor invitation", async ({ page }) => {
  await page.goto("/buscar?c=761115");
  await expect(cards(page)).toHaveCount(2);
  await expect(greeting(page)).toHaveCount(0);
  await expect(invite(page)).toHaveCount(0);
});

test("the greeting fits a 320 px screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await seedAccount(page, { signedIn: true, profile: { ...PROFILE, region: "Valle del Cauca", amount: "m", lowOnly: true } });
  await page.goto("/buscar?perfil=mio");
  await expect(greeting(page)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});
