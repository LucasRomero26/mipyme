import { describe, expect, it } from "vitest";
import { localePath, switchLanguagePath } from "./routes";

describe("localePath", () => {
  it("keeps Spanish at the root and prefixes English with /en", () => {
    expect(localePath("es", "/")).toBe("/");
    expect(localePath("es", "/buscar")).toBe("/buscar");
    expect(localePath("en", "/")).toBe("/en");
    expect(localePath("en", "/buscar")).toBe("/en/buscar");
  });
});

describe("switchLanguagePath", () => {
  it("maps the same page between languages", () => {
    expect(switchLanguagePath("/", "en")).toBe("/en");
    expect(switchLanguagePath("/buscar", "en")).toBe("/en/buscar");
    expect(switchLanguagePath("/en", "es")).toBe("/");
    expect(switchLanguagePath("/en/buscar", "es")).toBe("/buscar");
  });

  it("leaves a page already in the target language unchanged", () => {
    expect(switchLanguagePath("/en/buscar", "en")).toBe("/en/buscar");
    expect(switchLanguagePath("/buscar", "es")).toBe("/buscar");
  });

  it("does not mistake paths that only start with the letters en", () => {
    expect(switchLanguagePath("/entidades", "en")).toBe("/en/entidades");
    expect(switchLanguagePath("/entidades", "es")).toBe("/entidades");
  });
});
