import { expect, type Page, test } from "@playwright/test";
import { SESSION_MARKER } from "../../src/lib/account/account";
import { FAKE_ACCOUNT_KEY as STATE_KEY } from "../../src/lib/account/fake-account";

// The fixture build signs in against the in-memory account (lib/account/fake-account.ts), which keeps its state in
// local storage: tests seed accounts there and read the emails it "sent" from it.
test.use({ reducedMotion: "reduce" });

const EMAIL = "ana@empresa.co";
const PASSWORD = "secreta-123";

type Seed = { verified?: boolean; signedIn?: boolean };

// Seeds once per test: the init script runs on every page load but leaves state the pages have written alone.
async function seedAccount(page: Page, { verified = true, signedIn = false }: Seed = {}) {
  const state = {
    users: { [EMAIL]: { id: "user-1", password: PASSWORD, verified } },
    session: signedIn ? EMAIL : null,
    outbox: [],
    codes: {},
    resets: {},
  };
  await page.addInitScript(
    ([key, marker, value, session]) => {
      if (localStorage.getItem(key) !== null) return;
      localStorage.setItem(key, value);
      if (session) localStorage.setItem(marker, "fake");
    },
    [STATE_KEY, SESSION_MARKER, JSON.stringify(state), signedIn ? "1" : ""] as const,
  );
}

async function outbox(page: Page): Promise<{ to: string; kind: string; link: string }[]> {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "{}").outbox ?? [], STATE_KEY);
}

async function expireLinks(page: Page) {
  await page.evaluate((key) => {
    const state = JSON.parse(localStorage.getItem(key)!);
    const links = [...Object.values(state.codes), ...Object.values(state.resets)] as { expired?: boolean }[];
    for (const link of links) link.expired = true;
    localStorage.setItem(key, JSON.stringify(state));
  }, STATE_KEY);
}

const header = (page: Page) => page.locator("header.top");
const signInLink = (page: Page) => header(page).getByRole("link", { name: "Ingresar" });
const accountMenu = (page: Page) => header(page).getByRole("button", { name: "Mi cuenta" });

async function fillSignUp(page: Page, email = EMAIL, password = PASSWORD) {
  await page.getByLabel("Correo", { exact: true }).fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
}

test("anonymous visitors get a sign-in button that remembers the page they were on", async ({ page }) => {
  await page.goto("/buscar?q=aseo");
  await expect(signInLink(page)).toBeVisible();
  await signInLink(page).click();
  await expect(page).toHaveURL(/\/ingresar\?volver=%2Fbuscar%3Fq%3Daseo$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ingresa a tu cuenta");
  await expect(header(page).getByRole("link", { name: "Ingresar" })).toHaveCount(0);
});

test("signs up with consent, asks to check the email and comes back signed in from the link", async ({ page }) => {
  await page.goto("/ingresar");
  await page.getByRole("button", { name: "Crear cuenta" }).first().click();
  await expect(page).toHaveURL(/modo=crear/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Guarda tu búsqueda");
  await expect(page.getByText("Solo guardamos tu correo y tu búsqueda.")).toBeVisible();

  const submit = page.locator("form").getByRole("button", { name: "Crear cuenta" });
  await fillSignUp(page, EMAIL, "corta");
  await page.getByLabel("Correo", { exact: true }).focus();
  await expect(page.getByText("La contraseña debe tener al menos 8 caracteres.")).toBeVisible();
  await expect(submit).toHaveAttribute("aria-disabled", "true");

  await page.getByLabel("Contraseña", { exact: true }).fill(PASSWORD);
  await expect(page.getByText("Usa al menos 8 caracteres.")).toBeVisible();
  await expect(page.locator("form").getByRole("link", { name: "política de privacidad" })).toHaveAttribute(
    "href",
    "/privacidad",
  );
  await submit.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Guarda tu búsqueda");
  expect(await outbox(page)).toHaveLength(0);
  await page.getByRole("checkbox").check();
  await expect(submit).not.toHaveAttribute("aria-disabled");
  await submit.click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Revisa tu correo");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await expect(page.locator(".auth-card .lead")).toHaveText("Te enviamos un enlace para confirmar tu cuenta a esta dirección:");
  await expect(page.locator(".auth-card .sent-to")).toHaveText(EMAIL);
  await expect(page.locator(".auth-card .small")).toContainText("El enlace vence en una hora.");

  const [email] = await outbox(page);
  expect(email).toMatchObject({ to: EMAIL, kind: "verify" });
  await page.goto(email.link);
  await expect(page).toHaveURL(/\/perfil$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mi perfil");
  await expect(page.locator(".lead")).toContainText(`Ingresaste como ${EMAIL}.`);
  await expect(accountMenu(page)).toBeVisible();
});

test("a short password is refused before anything is sent", async ({ page }) => {
  await page.goto("/ingresar?modo=crear");
  await fillSignUp(page, EMAIL, "corta");
  await page.getByRole("checkbox").check();
  await page.locator("form").getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByText("La contraseña debe tener al menos 8 caracteres.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Guarda tu búsqueda");
  expect(await outbox(page)).toHaveLength(0);
});

test("an expired verification link explains itself on the sign-in card", async ({ page }) => {
  await page.goto("/ingresar?modo=crear");
  await fillSignUp(page);
  await page.getByRole("checkbox").check();
  await page.locator("form").getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Revisa tu correo");
  const [email] = await outbox(page);
  await expireLinks(page);
  await page.goto(email.link);
  await expect(page).toHaveURL(/\/ingresar\?enlace=vencido&volver=%2Fperfil$/);
  await expect(page.getByRole("status").filter({ hasText: "venció o ya se usó" })).toBeVisible();
  await expect(signInLink(page)).toHaveCount(0);
});

test("the check-your-email screen lets the business ask for the link again once a minute", async ({ page }) => {
  await page.clock.install();
  await page.goto("/ingresar?modo=crear");
  await fillSignUp(page);
  await page.getByRole("checkbox").check();
  await page.locator("form").getByRole("button", { name: "Crear cuenta" }).click();
  const resend = page.getByRole("button", { name: /Enviar de nuevo/ });
  await expect(resend).toBeDisabled();
  await expect(resend).toHaveText(/Enviar de nuevo en \d+ s/);
  await page.clock.runFor(61_000);
  await expect(resend).toHaveText("Enviar de nuevo");
  await resend.click();
  await expect(page.getByRole("status")).toHaveText("Listo, te lo enviamos de nuevo.");
  expect(await outbox(page)).toHaveLength(2);
  await page.getByRole("button", { name: "Usar otro correo" }).click();
  await expect(page.getByLabel("Correo", { exact: true })).toHaveValue(EMAIL);
});

test("a wrong password and an unknown address get the same message", async ({ page }) => {
  await seedAccount(page);
  await page.goto("/ingresar");
  for (const [email, password] of [
    [EMAIL, "no-es-esta"],
    ["nadie@empresa.co", PASSWORD],
  ]) {
    await fillSignUp(page, email, password);
    await page.locator("form").getByRole("button", { name: "Ingresar" }).click();
    await expect(page.locator("form").getByRole("alert")).toHaveText("El correo o la contraseña no coinciden.");
  }
});

test("an unverified business that signs in is asked to check its email", async ({ page }) => {
  await seedAccount(page, { verified: false });
  await page.goto("/ingresar");
  await fillSignUp(page);
  await page.locator("form").getByRole("button", { name: "Ingresar" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Revisa tu correo");
  await expect(page.locator(".auth-card .lead")).toContainText("Tu correo aún no está confirmado.");
  expect(await outbox(page)).toHaveLength(1);
});

test("signing in goes back to the page the business came from and shows the account menu", async ({ page }) => {
  await seedAccount(page);
  await page.goto("/ingresar?volver=%2Fbuscar%3Fq%3Daseo");
  await fillSignUp(page);
  await page.locator("form").getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(/\/buscar\?q=aseo$/);
  await accountMenu(page).click();
  await expect(accountMenu(page)).toHaveAttribute("aria-expanded", "true");
  const menu = page.locator(".account-menu");
  await expect(menu).toContainText(EMAIL);
  await expect(menu.getByRole("link", { name: "Mi perfil" })).toHaveAttribute("href", "/perfil");
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(accountMenu(page)).toHaveAttribute("aria-expanded", "false");
});

test("signing in from the home page opens the search", async ({ page }) => {
  await seedAccount(page);
  await page.goto("/");
  await signInLink(page).click();
  await fillSignUp(page);
  await page.locator("form").getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(/\/buscar$/);
  await expect(accountMenu(page)).toBeVisible();
});

test("a signed-in business sent to the sign-in page goes straight back", async ({ page }) => {
  await seedAccount(page, { signedIn: true });
  await page.goto("/ingresar?volver=%2Fciudadana");
  await expect(page).toHaveURL(/\/ciudadana$/);
});

test("signs out from the account menu", async ({ page }) => {
  await seedAccount(page, { signedIn: true });
  await page.goto("/ciudadana");
  await accountMenu(page).click();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(signInLink(page)).toBeVisible();
  await page.goto("/perfil");
  await expect(page).toHaveURL(/\/ingresar\?volver=%2Fperfil$/);
});

test("signs out from the profile page", async ({ page }) => {
  await seedAccount(page, { signedIn: true });
  await page.goto("/perfil");
  await page.getByRole("main").getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(signInLink(page)).toBeVisible();
});

test("signs up, verifies and signs out in English, landing on the profile whatever page it started from", async ({
  page,
}) => {
  await page.goto("/en/ingresar?modo=crear&volver=%2Fen%2Fbuscar");
  await page.getByLabel("Email", { exact: true }).fill(EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("checkbox").check();
  await page.locator("form").getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Check your email");
  await expect(page.locator(".auth-card .lead")).toHaveText("We sent a link to confirm your account to this address:");
  await expect(page.locator(".auth-card .sent-to")).toHaveText(EMAIL);
  const [email] = await outbox(page);
  await page.goto(email.link);
  await expect(page).toHaveURL(/\/en\/perfil$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("My profile");
  const menuButton = page.locator("header.top").getByRole("button", { name: "My account" });
  await menuButton.click();
  await expect(page.locator(".account-menu").getByRole("link", { name: "My profile" })).toHaveAttribute(
    "href",
    "/en/perfil",
  );
  await page.locator(".account-menu").getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/en$/);
  await page.goto("/en/ingresar");
  await page.getByLabel("Email", { exact: true }).fill(EMAIL);
  await page.getByLabel("Password", { exact: true }).fill("not-this-one");
  await page.locator("form").getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("form").getByRole("alert")).toHaveText("The email or the password is wrong.");
});

async function requestReset(page: Page, email = EMAIL) {
  await page.goto("/ingresar");
  await page.getByRole("button", { name: "Olvidé mi contraseña" }).click();
  await expect(page).toHaveURL(/\/ingresar\?modo=olvide$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Recupera tu contraseña");
  await page.getByLabel("Correo", { exact: true }).fill(email);
  await page.getByRole("button", { name: "Enviarme el enlace" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Revisa tu correo");
}

test("resets a forgotten password from the emailed link and comes back signed in", async ({ page }) => {
  await seedAccount(page);
  await requestReset(page);
  const [email] = await outbox(page);
  expect(email).toMatchObject({ to: EMAIL, kind: "reset" });

  await page.goto(email.link);
  await expect(page).toHaveURL(/\/nueva-contrasena\?token=/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Crea una contraseña nueva");
  await expect(signInLink(page)).toHaveCount(0);
  await expect(page.getByLabel("Correo", { exact: true })).toHaveValue(EMAIL);
  const password = page.getByLabel("Contraseña nueva", { exact: true });
  const save = page.getByRole("button", { name: "Guardar e ingresar" });
  await password.fill("corta");
  await save.click();
  await expect(page.getByText("La contraseña debe tener al menos 8 caracteres.")).toBeVisible();
  await password.fill("otra-clave-9");
  await save.click();
  await expect(page).toHaveURL(/\/buscar$/);
  await accountMenu(page).click();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.goto("/ingresar");
  await fillSignUp(page, EMAIL, PASSWORD);
  await page.locator("form").getByRole("button", { name: "Ingresar" }).click();
  await expect(page.locator("form").getByRole("alert")).toHaveText("El correo o la contraseña no coinciden.");
});

test("asking for a reset answers the same for an address without an account", async ({ page }) => {
  await seedAccount(page);
  for (const address of [EMAIL, "nadie@empresa.co"]) {
    await requestReset(page, address);
    await expect(page.locator(".auth-card .lead")).toHaveText(
      "Si esta dirección tiene una cuenta, te enviamos un enlace para crear una contraseña nueva:",
    );
    await expect(page.locator(".auth-card .sent-to")).toHaveText(address);
  }
  expect(await outbox(page)).toHaveLength(1);
});

test("a reset link that expired or came incomplete explains itself and offers a new one", async ({ page }) => {
  await seedAccount(page);
  await requestReset(page);
  const [email] = await outbox(page);
  await page.goto(email.link);
  await page.getByLabel("Contraseña nueva", { exact: true }).fill("otra-clave-9");
  await expireLinks(page);
  await page.getByRole("button", { name: "Guardar e ingresar" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Este enlace ya no sirve");
  await expect(page.locator(".auth-card .lead")).toContainText("venció o ya se usó");
  await expect(page.getByLabel("Correo", { exact: true })).toHaveValue(EMAIL);
  await page.getByRole("button", { name: "Enviarme el enlace" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Revisa tu correo");
  expect(await outbox(page)).toHaveLength(2);

  await page.goto("/nueva-contrasena");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Este enlace ya no sirve");
  await page.getByRole("button", { name: "Volver a ingresar" }).click();
  await expect(page).toHaveURL(/\/ingresar\?volver=%2Fbuscar$/);
});

test("a business that never confirmed its email is asked to after setting a new password", async ({ page }) => {
  await seedAccount(page, { verified: false });
  await requestReset(page);
  const [email] = await outbox(page);
  await page.goto(email.link);
  await page.getByLabel("Contraseña nueva", { exact: true }).fill("otra-clave-9");
  await page.getByRole("button", { name: "Guardar e ingresar" }).click();
  await expect(page.locator(".auth-card .lead")).toContainText("Tu correo aún no está confirmado.");
});

test("resets a forgotten password in English, after an expired link, and goes back to the page it came from", async ({ page }) => {
  await seedAccount(page);
  await page.goto("/en/ingresar?modo=olvide&volver=%2Fen%2Fciudadana");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Reset your password");
  await page.getByLabel("Email", { exact: true }).fill(EMAIL);
  await page.getByRole("button", { name: "Send me the link" }).click();
  await expect(page.locator(".auth-card .lead")).toHaveText(
    "If this address has an account, we sent it a link to set a new password:",
  );
  const [expired] = await outbox(page);
  await page.goto(expired.link);
  await page.getByLabel("New password", { exact: true }).fill("another-pass-9");
  await expireLinks(page);
  await page.getByRole("button", { name: "Save and sign in" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This link no longer works");
  await page.getByRole("button", { name: "Send me the link" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Check your email");

  const [, email] = await outbox(page);
  await page.goto(email.link);
  await expect(page).toHaveURL(/\/en\/nueva-contrasena\?token=/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Set a new password");
  await page.getByLabel("New password", { exact: true }).fill("another-pass-9");
  await page.getByRole("button", { name: "Save and sign in" }).click();
  await expect(page).toHaveURL(/\/en\/ciudadana$/);
});

test("the account screens speak English under /en", async ({ page }) => {
  await seedAccount(page, { verified: false });
  await page.goto("/en/buscar");
  await page.locator("header.top").getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/en\/ingresar\?volver=%2Fen%2Fbuscar$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in to your account");
  await page.getByLabel("Email", { exact: true }).fill(EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.locator("form").getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Check your email");
  await expect(page.locator(".auth-card .lead")).toContainText("Your email isn't confirmed yet.");
  await page.getByRole("button", { name: "Use another email" }).click();
  await page.getByRole("button", { name: "Create account" }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Save your search");
  await expect(page.locator("form").getByRole("link", { name: "privacy policy" })).toHaveAttribute(
    "href",
    "/en/privacidad",
  );
});

test("the privacy policy says what is kept and how to reach the project, in both languages", async ({ page }) => {
  await page.goto("/ciudadana");
  await page.getByRole("contentinfo").getByRole("link", { name: "Política de privacidad" }).click();
  await expect(page).toHaveURL(/\/privacidad$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Política de privacidad");
  await expect(page.getByRole("main")).toContainText("Ley 1581 de 2012");
  await expect(page.getByRole("link", { name: "contacto@mipymes.tech" })).toHaveAttribute(
    "href",
    "mailto:contacto@mipymes.tech",
  );
  await page.goto("/en/privacidad");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Privacy policy");
  await expect(page.getByRole("heading", { name: "Your rights" })).toBeVisible();
});

test("the account screens fit a 320 px screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  for (const path of ["/buscar", "/ingresar?modo=crear", "/privacidad", "/en/ingresar", "/ingresar?modo=olvide", "/nueva-contrasena?token=x#correo=ana%40empresa.co"]) {
    await page.goto(path);
    await expect(page.locator("main")).toBeVisible();
    expect(await overflow(), path).toBeLessThanOrEqual(0);
  }
  await seedAccount(page, { signedIn: true });
  for (const path of ["/perfil", "/ciudadana"]) {
    await page.goto(path);
    await expect(accountMenu(page)).toBeVisible();
    expect(await overflow(), path).toBeLessThanOrEqual(0);
  }
  await accountMenu(page).click();
  const box = await page.locator(".account-menu").boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(320);
});
