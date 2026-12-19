import { describe, expect, it } from "vitest";
import type { Competition, Level } from "./entity-indicators-file";
import { decodeOpenProcesses, encodeOpenProcesses, type OpenProcess } from "./open-processes-file";
import { DEFAULT_QUERY, type ListedPlannedPurchase, type ListedProcess, matchResults, parseQuery, queryToSearch, type Query, processesWithCompetition } from "./results";

const NOW = new Date("2026-12-18T15:00:00Z");

function openProcess(): OpenProcess {
  return {
    id: "CO1.REQ.1",
    reference: "MC-001",
    name: "Suministro de elementos de aseo",
    entity: { code: "1", name: "Alcaldía de Buga", department: "Valle del Cauca", national: false },
    city: "Buga",
    method: "minima_cuantia",
    category: "47131700",
    price: 45_000_000,
    deadline: "2026-12-22T14:00:00Z",
    url: null,
    published: "2026-12-15",
    duration: [3, "month"],
  };
}

const process = (overrides: Partial<Omit<ListedProcess, "kind">> = {}): ListedProcess => ({
  ...openProcess(),
  kind: "open",
  competition: null,
  ...overrides,
});

const plannedPurchase = (overrides: Partial<Omit<ListedPlannedPurchase, "kind">> = {}): ListedPlannedPurchase => ({
  id: "PAA.1",
  name: "Compra de insumos de aseo",
  entity: { code: "1", name: "Alcaldía de Buga", department: "Valle del Cauca", national: false },
  city: "Buga",
  method: "minima_cuantia",
  categories: ["72101500", "47131700"],
  price: 30_000_000,
  month: "2027-02",
  kind: "planned",
  competition: null,
  ...overrides,
});

const query = (overrides: Partial<Query> = {}): Query => ({ ...DEFAULT_QUERY, ...overrides });
const ids = (list: { id: string }[]) => list.map((p) => p.id);
const figures = (level: Level, singleBidder: number, contracts = 20): Competition => ({
  contracts,
  singleBidder,
  medianBidders: 2,
  level,
});

describe("matchResults", () => {
  it("matches every word of the search in the process name, ignoring accents and case", () => {
    const list = [process(), process({ id: "b", name: "Obra de pavimentación" })];
    expect(ids(matchResults(list, query({ q: "ASEO elementos" }), NOW))).toEqual(["CO1.REQ.1"]);
    expect(matchResults(list, query({ q: "aseo buga" }), NOW)).toEqual([]);
    expect(ids(matchResults(list, query({ q: "pavimentacion" }), NOW))).toEqual(["b"]);
  });

  it("also finds a process by its reference, which some entities use instead of a name", () => {
    const list = [process({ reference: "SA-SI-INDEPORTES-007-2026" }), process({ id: "b", reference: "MC-9" })];
    expect(ids(matchResults(list, query({ q: "indeportes-007" }), NOW))).toEqual(["CO1.REQ.1"]);
  });

  it("filters by the chosen category's class and no longer by the typed words", () => {
    const list = [process(), process({ id: "b", category: "47131810" }), process({ id: "c", category: null })];
    expect(ids(matchResults(list, query({ category: "471317" }), NOW))).toEqual(["CO1.REQ.1"]);
    expect(ids(matchResults(list, query({ category: "471318", q: "aseo" }), NOW))).toEqual(["b"]);
  });

  it("keeps national entities in every region", () => {
    const national = process({ id: "n", entity: { code: "2", name: "INVIAS", department: "Bogotá D.C.", national: true } });
    const list = [process(), national, process({ id: "c", entity: { ...process().entity, department: "Cauca" } })];
    expect(ids(matchResults(list, query({ region: "Valle del Cauca" }), NOW))).toEqual(["CO1.REQ.1", "n"]);
  });

  it("filters by amount bucket and drops unknown values when a bucket is chosen", () => {
    const list = [process(), process({ id: "big", price: 900_000_000 }), process({ id: "unknown", price: null })];
    expect(ids(matchResults(list, query({ amount: "s" }), NOW))).toEqual(["CO1.REQ.1"]);
    expect(ids(matchResults(list, query({ amount: "l" }), NOW))).toEqual(["big"]);
    expect(matchResults(list, query(), NOW)).toHaveLength(3);
  });

  it("hides processes whose deadline passed since the last load", () => {
    const list = [process(), process({ id: "gone", deadline: "2026-12-18T14:00:00Z" })];
    expect(ids(matchResults(list, query(), NOW))).toEqual(["CO1.REQ.1"]);
  });

  it("sorts by closing soonest or by highest value", () => {
    const list = [
      process({ id: "late", deadline: "2026-12-30T14:00:00Z", price: 900_000_000 }),
      process({ id: "soon", deadline: "2026-12-19T14:00:00Z", price: 10_000_000 }),
      process({ id: "unknown", deadline: "2026-12-20T14:00:00Z", price: null }),
    ];
    expect(ids(matchResults(list, query(), NOW))).toEqual(["soon", "unknown", "late"]);
    expect(ids(matchResults(list, query({ sort: "value" }), NOW))).toEqual(["late", "soon", "unknown"]);
  });
});

describe("competition", () => {
  const low = process({ id: "low", competition: figures("low", 12) });
  const lower = process({ id: "lower", competition: figures("low", 18) });
  const some = process({ id: "some", competition: figures("some", 6) });
  const high = process({ id: "high", competition: figures("high", 2) });
  const few = process({ id: "few", competition: figures("insufficient", 3, 3) });
  const unknown = process({ id: "unknown" });

  it("keeps only low-competition entities when asked", () => {
    const list = [some, low, few, unknown, high];
    expect(ids(matchResults(list, query({ lowOnly: true }), NOW))).toEqual(["low"]);
  });

  it("sorts by least competition: the highest single-bidder share first, too little data last", () => {
    const list = [unknown, high, few, some, low, lower];
    expect(ids(matchResults(list, query({ sort: "competition" }), NOW))).toEqual([
      "lower",
      "low",
      "some",
      "high",
      "few",
      "unknown",
    ]);
  });

  it("joins each process to its entity's figures by entity code", () => {
    const [joined, missing] = processesWithCompetition(
      [process(), process({ id: "b", entity: { ...process().entity, code: "2" } })],
      new Map([["1", figures("low", 12)]]),
    );
    expect(joined.competition?.level).toBe("low");
    expect(missing.competition).toBeNull();
  });
});

describe("the query in the URL", () => {
  it("reads the landing finder's parameters and ignores unknown values", () => {
    expect(parseQuery(new URLSearchParams("q=aseo&r=Valle+del+Cauca&a=x&orden=y"))).toEqual(query({ q: "aseo", region: "Valle del Cauca" }));
    expect(parseQuery(new URLSearchParams("r=Atlantis"))).toEqual(query());
  });

  it("reads a chosen category, which takes the place of the typed words", () => {
    expect(parseQuery(new URLSearchParams("q=aseo&c=761115"))).toEqual(query({ category: "761115" }));
    expect(parseQuery(new URLSearchParams("q=aseo&c=7611"))).toEqual(query({ q: "aseo" }));
    expect(queryToSearch(query({ q: "aseo", category: "761115", region: "Cauca" }))).toBe("?c=761115&r=Cauca");
  });

  it("reads and writes the low-competition switch and the competition sort", () => {
    const parsed = parseQuery(new URLSearchParams("competencia=poca&orden=competencia"));
    expect(parsed).toEqual(query({ lowOnly: true, sort: "competition" }));
    expect(queryToSearch(parsed)).toBe("?competencia=poca&orden=competencia");
    expect(parseQuery(new URLSearchParams("competencia=mucha")).lowOnly).toBe(false);
  });

  it("writes only what differs from the defaults", () => {
    expect(queryToSearch(query())).toBe("");
    expect(queryToSearch(query({ q: "aseo", amount: "m", sort: "value" }))).toBe("?q=aseo&a=m&orden=valor");
  });
});

describe("the open processes file", () => {
  it("round-trips processes through compact rows and drops rows whose entity is missing", () => {
    const { entity, ...rest } = openProcess();
    const file = encodeOpenProcesses("2026-12-18T10:00:00Z", [entity], [
      { ...rest, entityCode: entity.code },
      { ...rest, id: "orphan", entityCode: "missing" },
    ]);
    expect(decodeOpenProcesses(file)).toEqual([openProcess()]);
  });

  it("leaves out entities no open process names, such as those with only planned purchases", () => {
    const { entity, ...rest } = openProcess();
    const plannedOnly = { ...entity, code: "planned-only" };
    const file = encodeOpenProcesses(null, [entity, plannedOnly], [{ ...rest, entityCode: entity.code }]);
    expect(file.entities.map(([code]) => code)).toEqual([entity.code]);
  });
  it("leaves the publication day and duration unknown when the load has not given them yet", () => {
    const { entity, published, duration, ...rest } = openProcess();
    expect([published, duration]).not.toEqual([null, null]);
    const [decoded] = decodeOpenProcesses(encodeOpenProcesses(null, [entity], [{ ...rest, entityCode: entity.code }]));
    expect([decoded.published, decoded.duration]).toEqual([null, null]);
  });
});

describe("planned purchases", () => {
  it("keeps the tab in the URL", () => {
    const planned = query({ category: "471317", tab: "planned" });
    expect(queryToSearch(planned)).toBe("?c=471317&tab=planeadas");
    expect(parseQuery(new URLSearchParams("c=471317&tab=planeadas"))).toEqual(planned);
  });

  it("matches a category listed in any of an item's codes", () => {
    expect(ids(matchResults([plannedPurchase()], query({ category: "471317" }), NOW))).toEqual(["PAA.1"]);
    expect(ids(matchResults([plannedPurchase()], query({ category: "471318" }), NOW))).toEqual([]);
  });

  it("orders by the month each purchase is expected to open", () => {
    const items = [plannedPurchase({ id: "march", month: "2027-03" }), plannedPurchase({ id: "december", month: "2026-12" })];
    expect(ids(matchResults(items, query(), NOW))).toEqual(["december", "march"]);
  });

  it("hides months already past in Bogotá", () => {
    const items = [plannedPurchase({ id: "november", month: "2026-11" }), plannedPurchase({ id: "december", month: "2026-12" })];
    expect(ids(matchResults(items, query(), NOW))).toEqual(["december"]);
    // 3:00 a.m. UTC on 1 December is still 30 November in Bogotá.
    expect(ids(matchResults(items, query(), new Date("2026-12-01T03:00:00Z")))).toEqual(["november", "december"]);
  });

  it("filters planned purchases by region and amount like open processes", () => {
    const items = [plannedPurchase({ id: "small" }), plannedPurchase({ id: "large", price: 900_000_000 }), plannedPurchase({ id: "unknown", price: null })];
    expect(ids(matchResults(items, query({ amount: "s", region: "Valle del Cauca" }), NOW))).toEqual(["small"]);
  });
});
