import { expect, test } from "@playwright/test";

const PAGES = ["buscar", "ciudadana", "dejar-alertas", "ingresar", "nueva-contrasena", "perfil", "privacidad"];

test("browsers check for a newer version of a prerendered page on every visit", async ({ request }) => {
  for (const path of PAGES.flatMap((page) => [`/${page}`, `/en/${page}`])) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    expect(response.headers()["cache-control"], path).toBe("public, max-age=0, s-maxage=3600, must-revalidate");
  }
});

test("the landing keeps the long edge cache that spares the database", async ({ request }) => {
  for (const path of ["/", "/en"]) {
    expect((await request.get(path)).headers()["cache-control"], path).toContain("s-maxage=604800");
  }
});
