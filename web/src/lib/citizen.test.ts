import { describe, expect, it } from "vitest";
import { type CitizenCountRecord, decodeCitizen, encodeCitizen, type Histogram } from "./citizen-file";
import {
  citizenSearch,
  compareWithCountry,
  figuresOf,
  parseCitizenQuery,
  shareBin,
  tallies,
} from "./citizen";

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

const data = decodeCitizen(
  encodeCitizen(
    "2026-12-14T06:00:00Z",
    [{ code: "47", es: "Equipos de limpieza", en: "Cleaning equipment" }],
    [
      { code: "1", name: "Alcaldía de Buga", national: false },
      { code: "2", name: "Alcaldía de Tuluá", national: false },
      { code: "3", name: "Alcaldía de Bogotá", national: false },
      { code: "9", name: "Ministerio", national: true },
      { code: "99", name: "Unused", national: false },
    ],
    [
      count({ bidders: [3, 1, 1, 0, 0] }),
      count({ year: 2024, method: "licitacion_publica", bidders: [1, 0, 0, 0, 1] }),
      count({ entity: "2", city: "Tuluá", latitude: 4.1, longitude: -76.2, bidders: [1, 1, 0, 1, 0] }),
      count({ entity: "3", department: "Bogotá D.C.", city: "Bogotá D.C.", latitude: 4.6, longitude: -74.1, bidders: [0, 2, 2, 0, 0] }),
      count({ entity: "9", department: null, city: null, latitude: null, longitude: null, bidders: [4, 0, 0, 0, 0] }),
    ],
  ),
);

const histogram = (...values: number[]): Histogram => {
  const h: Histogram = [0, 0, 0, 0, 0];
  for (const v of values) h[Math.min(v, 5) - 1]++;
  return h;
};

describe("encodeCitizen and decodeCitizen", () => {
  it("keeps only the entities the counts use and shares each town", () => {
    expect(data.entities.map((e) => e.code)).toEqual(["1", "2", "3", "9"]);
    expect(data.towns.map((t) => t.city)).toEqual(["Buga", "Tuluá", "Bogotá D.C."]);
    expect(data.counts[0]).toEqual({ entity: 0, town: 0, year: 2025, method: "minima_cuantia", bidders: [3, 1, 1, 0, 0] });
    expect(data.counts[4].town).toBeNull();
  });
});

describe("figuresOf", () => {
  it("gives the contracts, the single-bidder share and the median bidders", () => {
    expect(figuresOf(histogram(1, 1, 3, 4, 6))).toEqual({ contracts: 5, singleBidder: 2, share: 0.4, median: 3, enough: true });
  });

  it("averages the two middle values of an even count, as the median does", () => {
    expect(figuresOf(histogram(1, 1, 2, 2, 3, 4)).median).toBe(2);
    expect(figuresOf(histogram(1, 1, 1, 2, 2, 2)).median).toBe(1.5);
  });

  it("counts bidders above five as five", () => {
    expect(figuresOf(histogram(5, 6, 9, 12, 1)).median).toBe(5);
  });

  it("calls fewer than 5 contracts insufficient and gives no share or median", () => {
    expect(figuresOf(histogram(1, 1, 1, 1))).toEqual({ contracts: 4, singleBidder: 4, share: null, median: null, enough: false });
    expect(figuresOf(histogram()).contracts).toBe(0);
  });
});

describe("tallies", () => {
  it("sums towns, departments and the country, keeping national entities only in the country", () => {
    const all = tallies(data, "");
    expect(all.country).toEqual([9, 4, 3, 1, 1]);
    expect(all.departments.get("Valle del Cauca")).toEqual([5, 2, 1, 1, 1]);
    expect(all.departments.get("Bogotá D.C.")).toEqual([0, 2, 2, 0, 0]);
    expect(all.towns.get(0)).toEqual([4, 1, 1, 0, 1]);
    expect(all.towns.get(1)).toEqual([1, 1, 0, 1, 0]);
  });

  it("counts a local process whose town is unknown for its department", () => {
    const withoutTown = decodeCitizen(
      encodeCitizen(null, [], [{ code: "1", name: "Alcaldía", national: false }], [
        count({ entity: "1", city: null, latitude: null, longitude: null, bidders: [1, 2, 0, 0, 0] }),
      ]),
    );
    const sums = tallies(withoutTown, "");
    expect(sums.departments.get("Valle del Cauca")).toEqual([1, 2, 0, 0, 0]);
    expect(withoutTown.towns[0].city).toBeNull();
  });

  it("keeps only the chosen method", () => {
    const tender = tallies(data, "licitacion_publica");
    expect(tender.country).toEqual([1, 0, 0, 0, 1]);
    expect(tender.towns.has(1)).toBe(false);
  });
});

describe("shareBin", () => {
  it("bands the share at 30, 45, 60 and 75 %", () => {
    expect([0, 0.299, 0.3, 0.44, 0.45, 0.6, 0.75, 1].map(shareBin)).toEqual([0, 0, 1, 1, 2, 3, 4, 4]);
  });
});

describe("compareWithCountry", () => {
  it("gives the difference in whole percentage points", () => {
    expect(compareWithCountry(0.474, 0.42)).toBe(5);
    expect(compareWithCountry(0.3, 0.42)).toBe(-12);
    expect(compareWithCountry(0.422, 0.42)).toBe(0);
  });
});

describe("parseCitizenQuery and citizenSearch", () => {
  it("reads the department, sector, method and ranking tab from the URL and writes them back", () => {
    const query = parseCitizenQuery(new URLSearchParams("d=Valle+del+Cauca&s=47&m=minima_cuantia&tab=entidades"));
    expect(query).toEqual({ department: "Valle del Cauca", sector: "47", method: "minima_cuantia", tab: "entities" });
    expect(citizenSearch(query)).toBe("?d=Valle+del+Cauca&s=47&m=minima_cuantia&tab=entidades");
  });

  it("ignores values it doesn't know and writes nothing for the whole market", () => {
    const query = parseCitizenQuery(new URLSearchParams("d=Atlantis&s=4&m=directa&tab=otra"));
    expect(query).toEqual({ department: "", sector: "", method: "", tab: "towns" });
    expect(citizenSearch(query)).toBe("");
  });
});
