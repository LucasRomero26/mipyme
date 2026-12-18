import { describe, expect, it } from "vitest";
import type { TownIndicator } from "./entity-indicators-file";
import { MAINLAND, clampView, fitAspect, regionBounds, zoomAt } from "./map-view";
import type { ListedProcess } from "./results";
import { inTown, regionPlaces, townKey, townsOnMap } from "./results-map";

const process = (id: string, overrides: Partial<Omit<ListedProcess, "kind">> = {}): ListedProcess => ({
  kind: "open",
  id,
  reference: null,
  name: id,
  entity: { code: "1", name: "Alcaldía", department: "Valle del Cauca", national: false },
  city: "Buga",
  method: "minima_cuantia",
  category: null,
  price: null,
  deadline: "2026-12-22T14:00:00Z",
  url: null,
  published: null,
  duration: null,
  competition: null,
  ...overrides,
});

const town = (city: string, overrides: Partial<TownIndicator> = {}): TownIndicator => ({
  department: "Valle del Cauca",
  city,
  latitude: 3.9,
  longitude: -76.3,
  contracts: 20,
  singleBidder: 12,
  medianBidders: 1,
  level: "low",
  ...overrides,
});

const national = { code: "9", name: "Ministerio", department: "Bogotá D.C.", national: true };

describe("towns on the map", () => {
  it("groups results by town, largest first, coloured by the town's competition level", () => {
    const items = [process("a"), process("b", { city: "Tuluá" }), process("c")];
    const towns = townsOnMap(items, [town("Buga"), town("Tuluá", { level: "high", latitude: 4.08 })]);
    expect(towns.map((t) => [t.name, t.items.length, t.level, t.latitude])).toEqual([
      ["Buga", 2, "low", 3.9],
      ["Tuluá", 1, "high", 4.08],
    ]);
  });

  it("leaves national entities off the map, since their own town says nothing about where they buy", () => {
    expect(townsOnMap([process("a", { entity: national, city: "Bogotá" })], [town("Bogotá", { department: "Bogotá D.C." })])).toEqual([]);
    expect(townKey(process("a", { entity: national }))).toBeNull();
  });

  it("leaves off the map a town with no coordinates, while the list keeps its results", () => {
    const items = [process("a", { city: "Ciudad Perdida" })];
    expect(townsOnMap(items, [town("Ciudad Perdida", { latitude: null, longitude: null })])).toEqual([]);
    expect(inTown(items, "Valle del Cauca|Ciudad Perdida").map((p) => p.id)).toEqual(["a"]);
  });

  it("lists the placed towns of a region for the map to fit", () => {
    const towns = [town("Buga"), town("Ciudad Perdida", { latitude: null, longitude: null }), town("Cali", { department: "X" })];
    expect(regionPlaces(towns, "Valle del Cauca")).toEqual([{ latitude: 3.9, longitude: -76.3 }]);
    expect(regionPlaces(towns, "")).toEqual([]);
  });

  it("filters the list to one town", () => {
    const items = [process("a"), process("b", { city: "Tuluá" }), process("c", { entity: national })];
    expect(inTown(items, "Valle del Cauca|Buga").map((p) => p.id)).toEqual(["a"]);
  });
});

describe("map view", () => {
  const size = { width: 400, height: 400 };

  it("widens a view to the shape of the map box", () => {
    expect(fitAspect([0, 0, 2, 1], size)).toEqual([0, -0.5, 2, 1.5]);
  });

  it("never zooms closer than about 50 km across nor further out than the whole country", () => {
    const close = clampView([-76, 4, -75.9, 4.1], size);
    expect(close[2] - close[0]).toBeCloseTo(0.45);
    const far = clampView([-120, -40, -20, 60], size);
    expect(far[2] - far[0]).toBeCloseTo((MAINLAND[3] - MAINLAND[1]) * 1.15);
  });

  it("fits a region around its towns with a margin, and the whole country without one", () => {
    expect(regionBounds([{ latitude: 4, longitude: -76 }])).toEqual([-77.9, 2.1, -74.1, 5.9]);
    expect(regionBounds([])).toEqual(MAINLAND);
  });

  it("can show the San Andrés islands, west of the mainland overview", () => {
    const islands = regionBounds([{ latitude: 12.58, longitude: -81.7 }, { latitude: 13.35, longitude: -81.37 }]);
    const view = clampView(fitAspect(islands, size), size);
    expect(view[0]).toBeLessThan(-81.7);
    expect(view[3]).toBeGreaterThan(13.35);
  });

  it("keeps the point under the pointer still while zooming", () => {
    const view = fitAspect([-78, 2, -74, 6], size);
    const zoomed = zoomAt(view, size, 100, 300, 0.5);
    const at = (v: readonly number[]) => [v[0] + (100 / 400) * (v[2] - v[0]), v[3] - (300 / 400) * (v[3] - v[1])];
    expect(at(zoomed)[0]).toBeCloseTo(at(view)[0]);
    expect(at(zoomed)[1]).toBeCloseTo(at(view)[1]);
  });
});
