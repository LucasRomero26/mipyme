import { describe, expect, it } from "vitest";
import { type Category, decodeCategories, encodeCategories } from "./categories-file";
import { categoryName, indexCategories, suggestCategories } from "./categories";

const category = (code: string, es: string, en: string, synonyms: string[] = [], openCount = 1): Category => ({ code, es, en, synonyms, openCount });

const CATALOGUE = [
  category("441216", "Suministros de escritorio", "Desk supplies", ["papelería", "útiles de oficina", "stationery"], 4),
  category(
    "761115",
    "Servicios de limpieza y mantenimiento de edificios",
    "General building cleaning services",
    ["aseo", "janitorial"],
    2,
  ),
  category(
    "471318",
    "Soluciones de limpieza y desinfección",
    "Cleaning and disinfecting solutions",
    ["insumos de aseo"],
    5,
  ),
  category("432115", "Computadores", "Computers", ["portátiles", "laptops"], 1),
  category("151015", "Petróleo y destilados", "Petroleum and distillates", ["combustible", "fuel"], 1),
];
const index = indexCategories(CATALOGUE);
const codes = (text: string, limit?: number) => suggestCategories(index, text, limit).map((c) => c.code);

describe("suggestCategories", () => {
  it("ignores accents and capital letters on both sides", () => {
    expect(codes("PAPELERIA")).toEqual(["441216"]);
    expect(codes("petroleo")).toEqual(["151015"]);
  });

  it("finds a category from English words whatever the interface language", () => {
    expect(codes("fuel")).toEqual(["151015"]);
    expect(codes("desk")).toEqual(["441216"]);
  });

  it("matches the start of words, so suggestions appear while typing", () => {
    expect(codes("compu")).toEqual(["432115"]);
    expect(codes("comp")).toEqual(["432115"]);
  });

  it("tolerates a plural typed for a singular name", () => {
    expect(codes("combustibles")).toEqual(["151015"]);
    expect(codes("portatil")).toEqual(["432115"]);
  });

  it("needs every word to match", () => {
    expect(codes("limpieza edificios")).toEqual(["761115"]);
    expect(codes("limpieza computadores")).toEqual([]);
  });

  it("puts an exact synonym first, then the categories with more open processes", () => {
    expect(codes("aseo")).toEqual(["761115", "471318"]);
    expect(codes("limpieza")).toEqual(["471318", "761115"]);
  });

  it("suggests nothing for a single letter and stops at the limit", () => {
    expect(codes("a")).toEqual([]);
    expect(codes("l", 1)).toEqual([]);
    expect(codes("limpieza", 1)).toEqual(["471318"]);
  });
});

describe("categoryName", () => {
  it("names the category in the interface language", () => {
    expect(categoryName(CATALOGUE[3], "es")).toBe("Computadores");
    expect(categoryName(CATALOGUE[3], "en")).toBe("Computers");
  });
});

describe("categories file", () => {
  it("round-trips the catalogue", () => {
    expect(decodeCategories(encodeCategories(CATALOGUE))).toEqual(CATALOGUE);
    expect(
      decodeCategories(encodeCategories([category("101015", "Animales de granja", "Livestock")]))[0].synonyms,
    ).toEqual([]);
  });
});
