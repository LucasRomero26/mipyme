import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";

// The build reads tests/fixtures/data (DATA_FIXTURES). The whole market: 460 contracts, 20 % with a single bidder,
// mostly Bogotá's. Valle del Cauca: 47 contracts at 43 %, in Buga (26 at 62 %) and Cali (21). Nariño has only 3.
// Sector 72 has 169 contracts; sector 72 with mínima cuantía only Nariño's 3; nothing at all by subasta in sector 72.
test.use({ reducedMotion: "reduce" });

const NOON_18_DEC = new Date("2026-12-18T15:00:00Z");

async function openAt(page: Page, path: string, now = NOON_18_DEC) {
  await page.clock.setFixedTime(now);
  await page.goto(path);
}

const stats = (page: Page) => page.locator(".stats");
const stat = (page: Page, n: number) => stats(page).locator("> div").nth(n);
const department = (page: Page, name: string) => page.getByRole("button", { name: new RegExp(`^${name}:`) });

test("shows the whole country's figures and a map of departments coloured by single-bidder share", async ({ page }) => {
  await openAt(page, "/ciudadana");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "¿Dónde compite casi nadie por los contratos públicos?",
  );
  await expect(stat(page, 0)).toContainText(/20\s?%/);
  await expect(stat(page, 0)).toContainText("En todo el país");
  await expect(stat(page, 1)).toContainText("3");
  await expect(stat(page, 2)).toContainText("460");
  await expect(page.locator(".fresh")).toContainText("Actualizado el 13 de dic");
  await expect(page.getByRole("heading", { name: "Por departamento" })).toBeVisible();
  await expect(department(page, "Valle del Cauca")).toHaveAccessibleName(/43\s?% con una sola empresa · 47 contratos/);
  await expect(department(page, "Valle del Cauca")).toHaveCSS("fill", "rgb(242, 205, 133)");
  await expect(department(page, "Nariño")).toHaveAccessibleName("Nariño: Datos insuficientes · 3 contratos");
  await expect(department(page, "Nariño")).toHaveAttribute("style", /url\("?#/);
  await expect(page.locator(".legend")).toContainText("Menos de 5 contratos");
});

test("opens a department from the map, compares it with the country and goes back", async ({ page }) => {
  await openAt(page, "/ciudadana");
  await department(page, "Valle del Cauca").focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/ciudadana\?d=Valle\+del\+Cauca$/);
  await expect(page.getByRole("heading", { name: "Municipios de Valle del Cauca" })).toBeVisible();
  await expect(stat(page, 0)).toContainText(/43\s?%/);
  await expect(stat(page, 0)).toContainText(/23 puntos más que el país \(20\s?%\)/);
  await expect(stat(page, 2)).toContainText("47");
  await expect(page.getByRole("button", { name: /^Buga:/ })).toHaveAccessibleName(
    /62\s?% con una sola empresa · 26 contratos/,
  );
  await expect(page.getByRole("button", { name: /^Cali:/ })).toBeVisible();
  await expect(page.locator(".legend")).toContainText("Más contratos");

  await page.getByRole("button", { name: "Todo el país" }).click();
  await expect(page).toHaveURL(/\/ciudadana$/);
  await expect(page.getByRole("heading", { name: "Por departamento" })).toBeVisible();

  await department(page, "Antioquia").dispatchEvent("click");
  await expect(page.getByRole("heading", { name: "Municipios de Antioquia" })).toBeVisible();
  await page.getByRole("button", { name: /^Medellín:/ }).focus();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/ciudadana$/);
});

test("zooms into a department opened from the URL even when its figures arrive after the map", async ({ page }) => {
  await page.route("**/api/citizen/**", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.fallback();
  });
  await openAt(page, "/ciudadana?d=Valle+del+Cauca");
  await expect(page.getByRole("button", { name: /^Buga:/ })).toBeVisible();
  await expect(page.locator(".map-box path.dept.sel")).toHaveCount(1);
  await expect
    .poll(async () => Number((await page.locator(".map-box > svg").getAttribute("viewBox"))?.split(" ")[2]))
    .toBeLessThan(5);
});

test("shows a tooltip with the figures of the department under the pointer", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "phone", "Phones have no hover.");
  await openAt(page, "/ciudadana");
  await department(page, "Valle del Cauca").dispatchEvent("pointermove", {
    clientX: 400,
    clientY: 900,
  });
  await expect(page.locator(".tip")).toContainText("Valle del Cauca");
  await expect(page.locator(".tip")).toContainText(/43\s?% con una sola empresa · 47 contratos/);

  await department(page, "Valle del Cauca").dispatchEvent("click");
  await page.getByRole("button", { name: /^Buga:/ }).dispatchEvent("pointermove", { clientX: 500, clientY: 900 });
  await expect(page.locator(".tip")).toContainText(/Buga62\s?% con una sola empresa · 26 contratos/);
});

test("filters by sector and method from the URL and keeps the filters in it", async ({ page }) => {
  await openAt(page, "/ciudadana?s=72");
  await expect(stat(page, 2)).toContainText("169");
  await expect(page.getByRole("combobox", { name: "Sector" })).toHaveValue("72");
  await page.getByRole("combobox", { name: "Modalidad" }).selectOption("minima_cuantia");
  await expect(page).toHaveURL(/\?s=72&m=minima_cuantia$/);
  await expect(stat(page, 0)).toContainText("Datos insuficientes");
  await expect(stat(page, 0)).toContainText("Menos de 5 contratos");
  await expect(stat(page, 1)).toContainText("Datos insuficientes");
  await expect(stat(page, 2)).toContainText("3");
  await page.getByRole("combobox", { name: "Departamento" }).selectOption("Valle del Cauca");
  await expect(page).toHaveURL(/\?d=Valle\+del\+Cauca&s=72&m=minima_cuantia$/);
  await expect(page.getByText("Ningún municipio de Valle del Cauca tiene contratos con estos filtros.")).toBeVisible();
});

test("loads another sector's figures when the sector changes", async ({ page }) => {
  await openAt(page, "/ciudadana?d=Valle+del+Cauca");
  await expect(stat(page, 2)).toContainText("47");
  await page.getByRole("combobox", { name: "Sector" }).selectOption({ label: "Equipos y Suministros para Limpieza" });
  await expect(page).toHaveURL(/\?d=Valle\+del\+Cauca&s=47$/);
  await expect(stat(page, 0)).toContainText(/49\s?%/);
  await expect(stat(page, 2)).toContainText("37");
  await page.goBack();
  await expect(stat(page, 2)).toContainText("47");
});

test("says when no contract matches the filters and clears them", async ({ page }) => {
  await openAt(page, "/ciudadana?s=72&m=subasta_inversa");
  await expect(page.locator(".map-card").getByText("No hay contratos con estos filtros")).toBeVisible();
  await page.locator(".map-card").getByRole("button", { name: "Quitar filtros" }).click();
  await expect(page).toHaveURL(/\/ciudadana$/);
  await expect(stat(page, 2)).toContainText("460");
});

test("offers to retry when the figures can't be loaded", async ({ page }) => {
  let fail = true;
  await page.route("**/api/citizen/**", (route) => (fail ? route.fulfill({ status: 500 }) : route.fallback()));
  await openAt(page, "/ciudadana");
  await expect(page.locator(".map-card").getByText("No pudimos cargar los datos")).toBeVisible();
  fail = false;
  await page.locator(".map-card").getByRole("button", { name: "Intentar de nuevo" }).click();
  await expect(stat(page, 2)).toContainText("460");
});

test("warns when the competition figures are out of date", async ({ page }) => {
  await openAt(page, "/ciudadana", new Date("2026-12-30T15:00:00Z"));
  await expect(page.getByText("Las cifras de competencia tienen más de 9 días sin actualizarse.")).toBeVisible();
});

test("explains how every figure is calculated, with the source and the single-bidder note", async ({ page }) => {
  await openAt(page, "/ciudadana#como-leer");
  const how = page.locator("#como-leer");
  await expect(how.getByRole("heading", { name: "Cómo leer estas cifras" })).toBeVisible();
  await expect(how.getByRole("link", { name: /Ver los datos en datos\.gov\.co/ })).toHaveAttribute(
    "href",
    "https://www.datos.gov.co/d/p6dx-8zbt",
  );
  await expect(how).toContainText("Un solo oferente no prueba una irregularidad.");
  await expect(page.locator("main")).not.toContainText(/corrupci|fraude|irregularidades detectadas/i);
});

test("is in English under /en", async ({ page }) => {
  await openAt(page, "/en/ciudadana?d=Valle+del+Cauca");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Where does almost no one compete for public contracts?",
  );
  await expect(stat(page, 0)).toContainText("43%");
  await expect(stat(page, 0)).toContainText("23 points above the country (20%)");
  await expect(page.getByRole("heading", { name: "Towns in Valle del Cauca" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Buga:/ })).toHaveAccessibleName(
    "Buga: 62% with only one bidder · 26 contracts",
  );
  await expect(page.getByRole("link", { name: "Find contracts" })).toBeVisible();
});

test("marks its section in the header and fits phones without overflow", async ({ page }, testInfo) => {
  await openAt(page, "/ciudadana");
  if (testInfo.project.name !== "phone") {
    await expect(page.getByRole("navigation").getByRole("link", { name: "Competencia por zona" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  }
  await page.setViewportSize({ width: 320, height: 800 });
  await expect(stat(page, 2)).toContainText("460");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test.describe("in English", () => {
  test("filters by sector and procurement type and opens a department from the map", async ({ page }) => {
    await openAt(page, "/en/ciudadana");
    await expect(stat(page, 0)).toContainText("Across the country");
    await expect(department(page, "Nariño")).toHaveAccessibleName("Nariño: Not enough data · 3 contracts");
    await page.getByRole("combobox", { name: "Sector" }).selectOption({ label: "Cleaning equipment and supplies" });
    await expect(page).toHaveURL(/\/en\/ciudadana\?s=47$/);
    await expect(stat(page, 2)).toContainText("291");
    await page.getByRole("combobox", { name: "Sector" }).selectOption("");
    await page.getByRole("combobox", { name: "Procurement type" }).selectOption("minima_cuantia");
    await expect(stat(page, 2)).toContainText("144");

    await department(page, "Valle del Cauca").dispatchEvent("click");
    await expect(page.getByRole("heading", { name: "Towns in Valle del Cauca" })).toBeVisible();
    await expect(stat(page, 0)).toContainText("10 points above the country (39%)");
    await page.getByRole("button", { name: "Whole country" }).click();
    await expect(page).toHaveURL(/\/en\/ciudadana\?m=minima_cuantia$/);
    await expect(page.getByRole("heading", { name: "By department" })).toBeVisible();
  });

  test("shows not enough data, the empty filters and the out-of-date warning", async ({ page }) => {
    await openAt(page, "/en/ciudadana?d=Nari%C3%B1o", new Date("2026-12-30T15:00:00Z"));
    await expect(stat(page, 0)).toContainText("Not enough data");
    await expect(stat(page, 0)).toContainText("Fewer than 5 contracts");
    await expect(page.getByText("The competition figures haven't been updated for more than 9 days.")).toBeVisible();
    await page.getByRole("combobox", { name: "Sector" }).selectOption("72");
    await page.getByRole("combobox", { name: "Procurement type" }).selectOption("subasta_inversa");
    await expect(page.locator(".map-card").getByText("No contracts with these filters")).toBeVisible();
    await page.locator(".map-card").getByRole("button", { name: "Clear filters" }).click();
    await expect(page).toHaveURL(/\/en\/ciudadana\?d=Nari%C3%B1o$/);
  });

  test("offers to retry when the figures can't be loaded", async ({ page }) => {
    let fail = true;
    await page.route("**/api/citizen/**", (route) => (fail ? route.fulfill({ status: 500 }) : route.fallback()));
    await openAt(page, "/en/ciudadana");
    await expect(page.locator(".map-card").getByText("We couldn't load the data")).toBeVisible();
    fail = false;
    await page.locator(".map-card").getByRole("button", { name: "Try again" }).click();
    await expect(stat(page, 2)).toContainText("460");
  });
});

test.describe("ranking", () => {
  const rows = (page: Page) => page.locator(".rank-card .row");
  const names = (page: Page) => page.locator(".rank-card .row .r-name b");
  const rowNamed = (page: Page, name: string) =>
    page.locator(".rank-card .row").filter({ has: page.locator(".r-name b").getByText(name, { exact: true }) });
  const downloadCsv = async (page: Page, button: string) => {
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: button }).click(),
    ]);
    return { name: download.suggestedFilename(), lines: readFileSync((await download.path())!, "utf8").split("\r\n") };
  };

  test("sorts towns by single-bidder share with insufficient data last, by contracts or by name", async ({ page }) => {
    await openAt(page, "/ciudadana");
    await expect(names(page)).toHaveText(["Buga", "Medellín", "Cali", "Bogotá D.C.", "Popayán", "Pasto"]);
    await expect(rowNamed(page, "Pasto")).toContainText("Datos insuficientes");
    const sort = page.getByRole("combobox", { name: "Ordenar" });
    await sort.selectOption("contracts");
    await expect(names(page).first()).toHaveText("Bogotá D.C.");
    await sort.selectOption("name");
    await expect(names(page)).toHaveText(["Bogotá D.C.", "Buga", "Cali", "Medellín", "Pasto", "Popayán"]);
  });

  test("searches by name without accents and says when nothing matches", async ({ page }) => {
    await openAt(page, "/ciudadana");
    const find = page.getByRole("searchbox", { name: "Buscar por nombre" });
    await find.fill("medellin");
    await expect(names(page)).toHaveText(["Medellín"]);
    await find.fill("valle");
    await expect(names(page)).toHaveText(["Buga", "Cali"]);
    await find.fill("zzz");
    await expect(page.getByText("Nada coincide con «zzz»")).toBeVisible();
    await page.getByRole("button", { name: "Borrar búsqueda" }).click();
    await expect(rows(page)).toHaveCount(6);
  });

  test("expands a row into the comparison, the yearly and per-method shares and the pattern to review", async ({
    page,
  }) => {
    await openAt(page, "/ciudadana");
    const buga = rowNamed(page, "Buga");
    await buga.locator(".row-h").click();
    await expect(buga.locator(".row-h")).toHaveAttribute("aria-expanded", "true");
    const detail = buga.locator(".row-d");
    await expect(detail).toContainText(/42 puntos más que el país \(20\s?%\)/);
    await expect(detail.locator(".flag")).toContainText("Es un patrón para revisar");
    await expect(detail.locator("li").filter({ hasText: "2024" })).toContainText(/67\s?%/);
    await expect(detail.locator("li").filter({ hasText: "Mínima cuantía" })).toContainText(/68\s?%/);
    await expect(detail.getByRole("link", { name: "Ver contratos abiertos en Valle del Cauca" })).toHaveAttribute(
      "href",
      "/buscar?r=Valle+del+Cauca",
    );

    const medellin = rowNamed(page, "Medellín");
    await medellin.locator(".row-h").click();
    await expect(buga.locator(".row-h")).toHaveAttribute("aria-expanded", "false");
    await expect(medellin.locator(".row-d")).toContainText(/15 puntos más que el país/);
    await expect(medellin.locator(".flag")).toHaveCount(0);

    await rowNamed(page, "Pasto").locator(".row-h").click();
    await expect(rowNamed(page, "Pasto").locator(".row-d")).toContainText(
      "Con menos de 5 contratos no calculamos el porcentaje",
    );
  });

  test("leaves out the per-method breakdown when a procurement method is chosen", async ({ page }) => {
    await openAt(page, "/ciudadana?m=minima_cuantia");
    await rowNamed(page, "Buga").locator(".row-h").click();
    await expect(rowNamed(page, "Buga").locator(".row-d")).toContainText("Por año");
    await expect(rowNamed(page, "Buga").locator(".row-d")).not.toContainText("Por modalidad");
  });

  test("lists entities, marking national ones and keeping them out of a department", async ({ page }) => {
    await openAt(page, "/ciudadana");
    await page.getByRole("tab", { name: "Entidades" }).click();
    await expect(page).toHaveURL(/\/ciudadana\?tab=entidades$/);
    await expect(rowNamed(page, "AGENCIA NACIONAL DE EJEMPLO")).toContainText("Nacional");
    await expect(rowNamed(page, "AGENCIA NACIONAL DE EJEMPLO").getByRole("link")).toHaveCount(0);

    await page.getByRole("combobox", { name: "Departamento" }).selectOption("Valle del Cauca");
    await expect(names(page)).toHaveText(["MUNICIPIO DE EJEMPLO", "DISTRITO DE EJEMPLO", "INSTITUTO DE EJEMPLO"]);
    await expect(rowNamed(page, "MUNICIPIO DE EJEMPLO")).toContainText("Buga, Valle del Cauca");
    await expect(page.locator(".rank-card .note")).toContainText("Las entidades nacionales compran para todo el país");
  });

  test("shows twelve more rows at a time without moving the page", async ({ page }) => {
    await openAt(page, "/ciudadana?s=43");
    await expect(rows(page)).toHaveCount(12);
    await expect(page.getByText("Mostrando 12 de 16")).toBeVisible();
    const more = page.getByRole("button", { name: "Mostrar más" });
    await more.scrollIntoViewIfNeeded();
    const last = rows(page).nth(11);
    const before = await last.boundingBox();
    await more.click();
    await expect(rows(page)).toHaveCount(16);
    expect((await last.boundingBox())?.y).toBeCloseTo(before!.y, 0);
    await expect(rows(page).nth(12).locator(".row-h")).toBeFocused();
    await expect(page.getByText("Mostrando 16 de 16")).toBeVisible();
    await expect(more).toHaveCount(0);
  });

  test("flags a pattern only from 10 contracts and puts insufficient data last even with a higher share", async ({
    page,
  }) => {
    await openAt(page, "/ciudadana?s=43");
    await rowNamed(page, "Guarne").locator(".row-h").click();
    await expect(rowNamed(page, "Guarne").locator(".row-d")).toContainText(/67\s?%/);
    await expect(rowNamed(page, "Guarne").locator(".flag")).toHaveCount(0);
    await rowNamed(page, "Rionegro").locator(".row-h").click();
    await expect(rowNamed(page, "Rionegro").locator(".flag")).toBeVisible();

    // The CSV holds the whole table in its order, not only the rows shown.
    const { lines } = await downloadCsv(page, "Descargar tabla (CSV)");
    expect(lines).toHaveLength(17);
    expect(lines[1]).toMatch(/^"Envigado"/);
    expect(lines.at(-1)).toMatch(/^"La Ceja",.*,"","","3","no"$/);
  });

  test("keeps the table's own retry when the figures can't be loaded", async ({ page }) => {
    let fail = true;
    await page.route("**/api/citizen/**", (route) => (fail ? route.fulfill({ status: 500 }) : route.fallback()));
    await openAt(page, "/ciudadana");
    await expect(page.locator(".rank-card").getByText("No pudimos cargar los datos")).toBeVisible();
    fail = false;
    await page.locator(".rank-card").getByRole("button", { name: "Intentar de nuevo" }).click();
    await expect(rows(page)).toHaveCount(6);
  });

  test("downloads the current table as CSV with aggregates only", async ({ page }) => {
    await openAt(page, "/ciudadana?d=Valle+del+Cauca");
    const { name, lines } = await downloadCsv(page, "Descargar tabla (CSV)");
    expect(name).toBe("competencia-valle-del-cauca-municipios.csv");
    expect(lines).toEqual([
      "\uFEFFnombre,tipo,municipio,departamento,proporcion_una_sola_empresa,mediana_empresas,contratos,datos_suficientes",
      '"Buga","municipio","Buga","Valle del Cauca","0.615","1","26","si"',
      '"Cali","municipio","Cali","Valle del Cauca","0.190","2","21","si"',
    ]);
  });

  test("opens a town's row when its bubble is tapped", async ({ page }) => {
    await openAt(page, "/ciudadana?d=Valle+del+Cauca&tab=entidades");
    await page.getByRole("button", { name: /^Cali:/ }).dispatchEvent("click");
    await expect(page).toHaveURL(/\/ciudadana\?d=Valle\+del\+Cauca$/);
    await expect(page.getByRole("tab", { name: "Municipios" })).toHaveAttribute("aria-selected", "true");
    await expect(rowNamed(page, "Cali").locator(".row-h")).toHaveAttribute("aria-expanded", "true");
    await expect(rowNamed(page, "Cali").locator(".row-h")).toBeFocused();
  });

  test("is in English under /en", async ({ page }) => {
    await openAt(page, "/en/ciudadana");
    await rowNamed(page, "Buga").locator(".row-h").click();
    await expect(rowNamed(page, "Buga").locator(".row-d")).toContainText("42 points above the country (20%)");
    await expect(rowNamed(page, "Buga").locator(".flag")).toContainText("It's a pattern to review");
    await page.getByRole("tab", { name: "Agencies" }).click();
    await expect(rowNamed(page, "AGENCIA NACIONAL DE EJEMPLO")).toContainText("National");
    const { name, lines } = await downloadCsv(page, "Download table (CSV)");
    expect(name).toBe("competition-colombia-agencies.csv");
    expect(lines[0]).toBe("\uFEFFname,type,town,department,share_one_bidder,median_bidders,contracts,enough_data");
    expect(lines).toContain('"AGENCIA NACIONAL DE EJEMPLO","national agency","","","0.429","2","70","yes"');
  });

  test("searches, sorts and shows more in English", async ({ page }) => {
    await openAt(page, "/en/ciudadana?s=43");
    await expect(page.getByText("Showing 12 of 16")).toBeVisible();
    await page.getByRole("button", { name: "Show more" }).click();
    await expect(rows(page)).toHaveCount(16);
    await page.getByRole("combobox", { name: "Sort by" }).selectOption("name");
    await expect(names(page).first()).toHaveText("Barbosa");
    const find = page.getByRole("searchbox", { name: "Search by name" });
    await find.fill("jardin");
    await expect(names(page)).toHaveText(["Jardín"]);
    await expect(rowNamed(page, "Jardín")).toContainText("6 contracts");
    await find.fill("zzz");
    await expect(page.getByRole("status").filter({ hasText: "Nothing matches" })).toBeVisible();
  });

  test("opens a town's row from its bubble in English", async ({ page }) => {
    await openAt(page, "/en/ciudadana?d=Valle+del+Cauca");
    await page.getByRole("button", { name: /^Buga:/ }).dispatchEvent("click");
    await expect(rowNamed(page, "Buga").locator(".row-h")).toHaveAttribute("aria-expanded", "true");
  });
});
