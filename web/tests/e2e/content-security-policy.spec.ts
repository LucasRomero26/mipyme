import { expect, test } from "@playwright/test";

const PAGES = ["/", "/buscar", "/ciudadana", "/ingresar", "/privacidad"].flatMap((path) => [path, `/en${path}`]);

for (const path of PAGES) {
  test(`${path} works within its content security policy`, async ({ page }) => {
    const blocked: string[] = [];
    page.on("console", (message) => {
      if (message.text().includes("Content Security Policy")) blocked.push(message.text());
    });
    const response = await page.goto(path);
    expect(response!.headers()["content-security-policy"]).toContain("default-src 'self'");
    await expect(page.locator("h1").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(blocked).toEqual([]);
  });
}

test("the browser refuses a script from another site", async ({ page }) => {
  await page.route("https://other.example/**", (route) =>
    route.fulfill({ contentType: "text/javascript", body: "window.injected = true" }),
  );
  await page.goto("/privacidad");
  const outcome = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const script = document.createElement("script");
        script.src = "https://other.example/x.js";
        script.onload = () => resolve("ran");
        script.onerror = () => resolve("refused");
        document.head.append(script);
      }),
  );
  expect(outcome).toBe("refused");
});
