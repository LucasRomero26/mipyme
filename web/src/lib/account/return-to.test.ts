import { describe, expect, it } from "vitest";
import { readSignInRequest, returnPath, signInPath } from "./return-to";

describe("returnPath", () => {
  it("keeps a path on this site with its query", () => {
    expect(returnPath("/buscar?q=aseo&region=05", "es")).toBe("/buscar?q=aseo&region=05");
    expect(returnPath("/en/ciudadana", "en")).toBe("/en/ciudadana");
  });

  it("falls back to the profile in the page's language for a missing or foreign target", () => {
    const foreign = [
      null,
      "",
      "https://evil.example/",
      "//evil.example/x",
      "/\\evil.example",
      "/\t/evil.example",
      "/\n/evil.example",
      "javascript:alert(1)",
      "buscar",
    ];
    for (const target of foreign) {
      expect(returnPath(target, "es")).toBe("/perfil");
      expect(returnPath(target, "en")).toBe("/en/perfil");
    }
  });

  it("never sends the business back to the sign-in page itself", () => {
    expect(returnPath("/ingresar?modo=crear", "es")).toBe("/perfil");
    expect(returnPath("/en/ingresar", "en")).toBe("/en/perfil");
  });
});

describe("readSignInRequest", () => {
  it("reads back what signInPath wrote", () => {
    const params = new URL(signInPath("en", "/en/buscar?q=aseo", { mode: "sign-up", linkExpired: true }), "http://x");
    expect(readSignInRequest(params.searchParams, "en")).toEqual({
      returnTo: "/en/buscar?q=aseo",
      signUp: true,
      linkExpired: true,
    });
    expect(readSignInRequest(new URLSearchParams(), "es")).toEqual({
      returnTo: "/perfil",
      signUp: false,
      linkExpired: false,
    });
  });
});

describe("signInPath", () => {
  it("links to the sign-in page of the page's language, remembering where to come back", () => {
    expect(signInPath("es", "/buscar?q=aseo")).toBe("/ingresar?volver=%2Fbuscar%3Fq%3Daseo");
    expect(signInPath("en", "/en/perfil", { mode: "sign-up" })).toBe("/en/ingresar?modo=crear&volver=%2Fen%2Fperfil");
  });

  it("says when an emailed link expired", () => {
    expect(signInPath("es", "/perfil", { linkExpired: true })).toBe("/ingresar?enlace=vencido&volver=%2Fperfil");
  });

  it("leaves out a return to the landing", () => {
    expect(signInPath("es", "/")).toBe("/ingresar");
  });
});
