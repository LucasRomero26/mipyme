import { describe, expect, it } from "vitest";
import type { Competition, Level } from "./entity-indicators-file";
import { decodeOpenProcesses, encodeOpenProcesses, type OpenProcess } from "./open-processes-file";
import { DEFAULT_QUERY, type ListedProcess, matchProcesses, parseQuery, queryToSearch, type Query, withCompetition } from "./results";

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
  };
}

const process = (overrides: Partial<ListedProcess> = {}): ListedProcess => ({ ...openProcess(), competition: null, ...overrides });

const query = (overrides: Partial<Query> = {}): Query => ({ ...DEFAULT_QUERY, ...overrides });
const ids = (list: ListedProcess[]) => list.map((p) => p.id);
const figures = (level: Level, singleBidder: number, contracts = 20): Competition => ({
  contracts,
  singleBidder,
  medianBidders: 2,
  level,
});

describe("matchProcesses", () => {
  it("matches every word of the search in the process name, ignoring accents and case", () => {
    const list = [process(), process({ id: "b", name: "Obra de pavimentación" })];
    expect(ids(matchProcesses(list, query({ q: "ASEO elementos" }), NOW))).toEqual(["CO1.REQ.1"]);
    expect(matchProcesses(list, query({ q: "aseo buga" }), NOW)).toEqual([]);
    expect(ids(matchProcesses(list, query({ q: "pavimentacion" }), NOW))).toEqual(["b"]);
  });

  it("filters by the chosen category's class and no longer by the typed words", () => {
    const list = [process(), process({ id: "b", category: "47131810" }), process({ id: "c", category: null })];
    expect(ids(matchProcesses(list, query({ category: "471317" }), NOW))).toEqual(["CO1.REQ.1"]);
    expect(ids(matchProcesses(list, query({ category: "471318", q: "aseo" }), NOW))).toEqual(["b"]);
  });

  it("keeps national entities in every region", () => {
    const national = process({ id: "n", entity: { code: "2", name: "INVIAS", department: "Bogotá D.C.", national: true } });
    const list = [process(), national, process({ id: "c", entity: { ...process().entity, department: "Cauca" } })];
    expect(ids(matchProcesses(list, query({ region: "Valle del Cauca" }), NOW))).toEqual(["CO1.REQ.1", "n"]);
  });

  it("filters by amount bucket and drops unknown values when a bucket is chosen", () => {
    const list = [process(), process({ id: "big", price: 900_000_000 }), process({ id: "unknown", price: null })];
    expect(ids(matchProcesses(list, query({ amount: "s" }), NOW))).toEqual(["CO1.REQ.1"]);
    expect(ids(matchProcesses(list, query({ amount: "l" }), NOW))).toEqual(["big"]);
    expect(matchProcesses(list, query(), NOW)).toHaveLength(3);
  });

  it("hides processes whose deadline passed since the last load", () => {
    const list = [process(), process({ id: "gone", deadline: "2026-12-18T14:00:00Z" })];
    expect(ids(matchProcesses(list, query(), NOW))).toEqual(["CO1.REQ.1"]);
  });

  it("sorts by closing soonest or by highest value", () => {
    const list = [
      process({ id: "late", deadline: "2026-12-30T14:00:00Z", price: 900_000_000 }),
      process({ id: "soon", deadline: "2026-12-19T14:00:00Z", price: 10_000_000 }),
      process({ id: "unknown", deadline: "2026-12-20T14:00:00Z", price: null }),
    ];
    expect(ids(matchProcesses(list, query(), NOW))).toEqual(["soon", "unknown", "late"]);
    expect(ids(matchProcesses(list, query({ sort: "value" }), NOW))).toEqual(["late", "soon", "unknown"]);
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
    expect(ids(matchProcesses(list, query({ lowOnly: true }), NOW))).toEqual(["low"]);
  });

  it("sorts by least competition: the highest single-bidder share first, too little data last", () => {
    const list = [unknown, high, few, some, low, lower];
    expect(ids(matchProcesses(list, query({ sort: "competition" }), NOW))).toEqual([
      "lower",
      "low",
      "some",
      "high",
      "few",
      "unknown",
    ]);
  });

  it("joins each process to its entity's figures by entity code", () => {
    const [joined, missing] = withCompetition(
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
});
