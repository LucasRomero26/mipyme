import { describe, expect, it } from "vitest";
import { dayRelation, daysLeft, isStale } from "./freshness";

const at = (iso: string) => new Date(iso);

describe("dayRelation", () => {
  it("compares calendar days in Bogotá, not in UTC", () => {
    // 5:00 a.m. Bogotá on the 18th; at 11:30 p.m. Bogotá the same day it is already the 19th in UTC.
    expect(dayRelation(at("2026-12-18T10:00:00Z"), at("2026-12-19T04:30:00Z"))).toBe("today");
    expect(dayRelation(at("2026-12-18T10:00:00Z"), at("2026-12-19T05:30:00Z"))).toBe("yesterday");
    expect(dayRelation(at("2026-12-18T10:00:00Z"), at("2026-12-20T15:00:00Z"))).toBe("earlier");
  });
});

describe("isStale", () => {
  it("flags daily data older than two days", () => {
    expect(isStale(at("2026-12-18T10:00:00Z"), at("2026-12-20T09:59:00Z"))).toBe(false);
    expect(isStale(at("2026-12-18T10:00:00Z"), at("2026-12-20T10:01:00Z"))).toBe(true);
  });
});

describe("daysLeft", () => {
  it("counts Bogotá calendar days until the deadline", () => {
    const now = at("2026-12-18T10:00:00Z");
    expect(daysLeft(at("2026-12-18T22:00:00Z"), now)).toBe(0);
    expect(daysLeft(at("2026-12-21T13:00:00Z"), now)).toBe(3);
  });
});
