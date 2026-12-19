import { describe, expect, it } from "vitest";
import { figuresOf } from "./citizen";
import { type CitizenCountRecord, decodeCitizen, encodeCitizen, type Histogram } from "./citizen-file";
import { isPatternToReview, rankingCsv, rankingRows, searchRows, sortRows } from "./citizen-ranking";

const count = (over: Partial<CitizenCountRecord>): CitizenCountRecord => ({
  entity: "1",
  department: "Valle del Cauca",
  city: "Buga",
  latitude: 3.9,
  longitude: -76.3,
  year: 2025,
  method: "minima_cuantia",
  bidders: [0, 0, 0, 0, 0],
  ...over,
});

const tulua = { city: "Tuluá", latitude: 4.1, longitude: -76.2 };
const data = decodeCitizen(
  encodeCitizen(
    "2026-12-14T06:00:00Z",
    [],
    [
      { code: "1", name: "Alcaldía de Buga", national: false },
      { code: "2", name: "=HYPERLINK(1)", national: false },
      { code: "3", name: null, national: false },
      { code: "9", name: "Ministerio", national: true },
    ],
    [
      count({ bidders: [4, 1, 0, 0, 0] }),
      count({ year: 2024, method: "licitacion_publica", bidders: [3, 1, 0, 0, 1] }),
      count({ entity: "2", ...tulua, bidders: [1, 2, 2, 0, 0] }),
      count({
        entity: "3",
        department: "Cauca",
        city: null,
        latitude: null,
        longitude: null,
        bidders: [0, 0, 0, 0, 3],
      }),
      count({ entity: "9", department: null, city: null, latitude: null, longitude: null, bidders: [2, 0, 0, 0, 6] }),
    ],
  ),
);

const names = (rows: { name: string }[]) => rows.map((row) => row.name);

describe("rankingRows", () => {
  it("adds up each town, by year and by procurement method, leaving out departments without a town", () => {
    const rows = rankingRows(data, "towns", "", "");
    expect(names(rows).sort()).toEqual(["Buga", "Tuluá"]);
    const buga = rows.find((row) => row.name === "Buga")!;
    expect(buga).toMatchObject({ kind: "town", department: "Valle del Cauca", town: null, national: false });
    expect(buga.figures).toMatchObject({ contracts: 10, share: 0.7 });
    expect(buga.years.get(2024)?.contracts).toBe(5);
    expect(buga.methods.get("licitacion_publica")?.share).toBe(0.6);
  });

  it("counts only the chosen procurement method", () => {
    const buga = rankingRows(data, "towns", "", "licitacion_publica").find((row) => row.name === "Buga")!;
    expect(buga.figures.contracts).toBe(5);
    expect([...buga.methods.keys()]).toEqual(["licitacion_publica"]);
  });

  it("lists entities with their town, marks national ones and keeps them out of a department", () => {
    const country = rankingRows(data, "entities", "", "");
    expect(names(country).sort()).toEqual(["3", "=HYPERLINK(1)", "Alcaldía de Buga", "Ministerio"]);
    expect(country.find((row) => row.name === "Ministerio")).toMatchObject({ national: true, town: null });
    expect(country.find((row) => row.name === "Ministerio")!.figures.contracts).toBe(8);
    expect(country.find((row) => row.name === "Alcaldía de Buga")).toMatchObject({
      town: "Buga",
      department: "Valle del Cauca",
    });
    // An entity without a known town keeps its department; one without a name shows its code.
    expect(country.find((row) => row.name === "3")).toMatchObject({ town: null, department: "Cauca" });

    expect(names(rankingRows(data, "entities", "Valle del Cauca", ""))).not.toContain("Ministerio");
  });
});

describe("searchRows", () => {
  it("finds rows by name, town or department, without accents or case", () => {
    const rows = rankingRows(data, "entities", "", "");
    expect(names(searchRows(rows, "  ALCALDIA "))).toEqual(["Alcaldía de Buga"]);
    expect(names(searchRows(rows, "tulua"))).toEqual(["=HYPERLINK(1)"]);
    expect(searchRows(rows, "")).toHaveLength(rows.length);
  });
});

describe("sortRows", () => {
  const row = (name: string, histogram: Histogram) => ({
    ...rankingRows(data, "towns", "", "")[0],
    name,
    figures: figuresOf(histogram),
  });
  const rows = [
    row("Few, all single", [3, 0, 0, 0, 0]),
    row("Half", [5, 5, 0, 0, 0]),
    row("Half, more", [10, 10, 0, 0, 0]),
    row("Most", [9, 1, 0, 0, 0]),
    row("Ana", [0, 6, 0, 0, 0]),
  ];

  it("puts the highest single-bidder share first and rows with insufficient data last, whatever their share", () => {
    expect(names(sortRows(rows, "share", "es"))).toEqual(["Most", "Half, more", "Half", "Ana", "Few, all single"]);
  });

  it("sorts by contracts, or by name in the language's order", () => {
    expect(names(sortRows(rows, "contracts", "es"))).toEqual(["Half, more", "Half", "Most", "Ana", "Few, all single"]);
    expect(names(sortRows(rows, "name", "es"))).toEqual(["Ana", "Few, all single", "Half", "Half, more", "Most"]);
  });
});

describe("isPatternToReview", () => {
  it("needs a single-bidder share of 50 % or more over at least 10 contracts", () => {
    expect(isPatternToReview(figuresOf([5, 5, 0, 0, 0]))).toBe(true);
    expect(isPatternToReview(figuresOf([5, 6, 0, 0, 0]))).toBe(false);
    expect(isPatternToReview(figuresOf([9, 0, 0, 0, 0]))).toBe(false);
    expect(isPatternToReview(figuresOf([3, 0, 0, 0, 0]))).toBe(false);
  });
});

describe("rankingCsv", () => {
  const text = {
    head: "name,type",
    town: "town",
    entity: "entity",
    nationalEntity: "national entity",
    yes: "yes",
    no: "no",
  };

  it("writes every row with aggregates only, quoted, after a byte order mark", () => {
    const csv = rankingCsv(sortRows(rankingRows(data, "entities", "", ""), "name", "en"), text);
    expect(csv.startsWith("\uFEFFname,type\r\n")).toBe(true);
    expect(csv.split("\r\n").slice(1)).toEqual([
      `"'=HYPERLINK(1)","entity","Tuluá","Valle del Cauca","0.200","2","5","yes"`,
      `"3","entity","","Cauca","","","3","no"`,
      `"Alcaldía de Buga","entity","Buga","Valle del Cauca","0.700","1","10","yes"`,
      `"Ministerio","national entity","","","0.250","5+","8","yes"`,
    ]);
  });
});
