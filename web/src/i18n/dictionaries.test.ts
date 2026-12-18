import { describe, expect, it } from "vitest";
import { dictionaries } from "./dictionaries";

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("dictionaries", () => {
  const keys = Object.keys(dictionaries.es) as (keyof typeof dictionaries.es)[];

  it("have no empty text in either language", () => {
    for (const lang of ["es", "en"] as const) {
      for (const key of keys) expect(dictionaries[lang][key].trim(), `${lang}.${key}`).not.toBe("");
    }
  });

  it("use the same placeholders in both languages", () => {
    for (const key of keys) {
      expect(placeholders(dictionaries.en[key]), key).toEqual(placeholders(dictionaries.es[key]));
    }
  });
});
