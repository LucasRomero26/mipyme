import { describe, expect, it } from "vitest";
import { formatCop, formatInt, formatPercent, formatTime, formatTrillions, formatMonth } from "./format";

const plain = (s: string) => s.replace(/\s/g, " ");

describe("formatCop", () => {
  it("shows millions in Spanish", () => {
    expect(plain(formatCop(143_900_000, "es"))).toBe("$144 M");
    expect(plain(formatCop(67_300_000, "es"))).toBe("$67,3 M");
  });

  it("shows billones (10^12) in Spanish", () => {
    expect(plain(formatCop(3_200_000_000_000, "es"))).toBe("$3,2 billones");
  });

  it("uses compact notation in English", () => {
    expect(plain(formatCop(143_900_000, "en"))).toBe("COP 143.9M");
  });
});

describe("formatTrillions", () => {
  it("keeps one decimal in both languages", () => {
    expect(formatTrillions(41.7, "es")).toBe("$41,7 billones");
    expect(formatTrillions(41.7, "en")).toBe("COP 41.7T");
  });
});

describe("formatPercent and formatInt", () => {
  it("follow each language's conventions", () => {
    expect(plain(formatPercent(0.39, "es"))).toBe("39%");
    expect(formatPercent(0.39, "en")).toBe("39%");
    expect(formatInt(1284, "es")).toBe("1.284");
    expect(formatInt(1284, "en")).toBe("1,284");
  });
});

describe("formatTime", () => {
  it("shows Bogotá time whatever the visitor's time zone", () => {
    const fiveAmBogota = new Date("2026-12-18T10:00:00Z");
    expect(plain(formatTime(fiveAmBogota, "es"))).toBe("5:00 a. m.");
    expect(plain(formatTime(fiveAmBogota, "en"))).toBe("5:00 AM");
  });
});

describe("formatMonth", () => {
  it("names a planned purchase's month in each language", () => {
    expect(formatMonth("2027-02", "es")).toBe("febrero de 2027");
    expect(formatMonth("2027-02", "en")).toBe("February 2027");
  });
});
