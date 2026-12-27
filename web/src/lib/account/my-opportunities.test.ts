import { describe, expect, it } from "vitest";
import { asksForMyOpportunities, countNew, opportunitiesPath } from "./my-opportunities";

// 3:00 p.m. on 18 December in Bogotá.
const NOW = new Date("2026-12-18T20:00:00Z");
const published = (...days: (string | null)[]) => days.map((day) => ({ published: day }));

describe("my opportunities", () => {
  it("has one address per language, which the search recognises", () => {
    expect(opportunitiesPath("es")).toBe("/buscar?perfil=mio");
    expect(opportunitiesPath("en")).toBe("/en/buscar?perfil=mio");
    const asks = (search: string) => asksForMyOpportunities(new URLSearchParams(search));
    expect(asks("perfil=mio")).toBe(true);
    expect(asks("")).toBe(false);
    expect(asks("c=471318")).toBe(false);
  });

  it("counts as new what was published in the last 7 days, today included", () => {
    expect(countNew(published("2026-12-18", "2026-12-12", "2026-12-11"), NOW)).toBe(2);
    expect(countNew([], NOW)).toBe(0);
  });

  it("follows the day in Bogotá, not in UTC", () => {
    expect(countNew(published("2026-12-12"), new Date("2026-12-19T03:00:00Z"))).toBe(1);
    expect(countNew(published("2026-12-12"), new Date("2026-12-19T05:00:00Z"))).toBe(0);
  });

  it("leaves out a process whose publication day is unknown", () => {
    expect(countNew(published(null), NOW)).toBe(0);
  });
});
