import { describe, expect, it } from "vitest";
import {
  isEmailConfirmed,
  isSignInPath,
  newPasswordPath,
  readResetLink,
  readSignInRequest,
  returnPath,
  signInPath,
  verifiedLanding,
} from "./return-to";

describe("returnPath", () => {
  it("keeps a path on this site with its query", () => {
    expect(returnPath("/buscar?q=aseo&region=05", "es")).toBe("/buscar?q=aseo&region=05");
    expect(returnPath("/en/ciudadana", "en")).toBe("/en/ciudadana");
  });

  it("falls back to the search in the page's language for a missing or foreign target", () => {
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
      expect(returnPath(target, "es")).toBe("/buscar");
      expect(returnPath(target, "en")).toBe("/en/buscar");
    }
  });

  it("never sends the business back to the sign-in page itself", () => {
    expect(returnPath("/ingresar?modo=crear", "es")).toBe("/buscar");
    expect(returnPath("/en/ingresar", "en")).toBe("/en/buscar");
    expect(returnPath("/nueva-contrasena?token=abc", "es")).toBe("/buscar");
  });
});

describe("readSignInRequest", () => {
  it("reads back what signInPath wrote", () => {
    const params = new URL(signInPath("en", "/en/buscar?q=aseo", { mode: "sign-up", emailConfirmed: true }), "http://x");
    expect(readSignInRequest(params.searchParams, "en")).toEqual({
      returnTo: "/en/buscar?q=aseo",
      mode: "sign-up",
      emailConfirmed: true,
    });
    expect(readSignInRequest(new URLSearchParams(), "es")).toEqual({
      returnTo: "/buscar",
      mode: "sign-in",
      emailConfirmed: false,
    });
    const forgot = new URL(signInPath("es", "/perfil", { mode: "forgot" }), "http://x");
    expect(readSignInRequest(forgot.searchParams, "es").mode).toBe("forgot");
  });
});

describe("readResetLink", () => {
  it("reads the address newPasswordPath wrote and the token the backend added", () => {
    const fragment = "#correo=ana%2Bventas%40empresa.co&volver=%2Fen%2Fbuscar%3Fq%3Daseo";
    expect(newPasswordPath("en", "ana+ventas@empresa.co", "/en/buscar?q=aseo")).toBe(`/en/nueva-contrasena${fragment}`);
    expect(readResetLink(`https://x.co/en/nueva-contrasena?token=abc${fragment}`, "en")).toEqual({
      email: "ana+ventas@empresa.co",
      token: "abc",
      returnTo: "/en/buscar?q=aseo",
    });
  });

  it("never goes on to another site", () => {
    const link = "https://x.co/nueva-contrasena?token=abc#correo=ana%40empresa.co&volver=https%3A%2F%2Fevil.example";
    expect(readResetLink(link, "es").returnTo).toBe("/buscar");
  });

  it("refuses a link without its token or its address", () => {
    expect(readResetLink("https://x.co/nueva-contrasena#correo=ana%40empresa.co", "es")).toMatchObject({
      email: "ana@empresa.co",
      token: null,
    });
    expect(readResetLink("https://x.co/nueva-contrasena?token=abc", "es")).toMatchObject({ email: "", token: null });
  });
});

describe("isSignInPath", () => {
  it("covers the pages for getting in, in both languages, and nothing else", () => {
    for (const path of ["/ingresar", "/en/ingresar?modo=crear", "/nueva-contrasena", "/en/nueva-contrasena?token=a"])
      expect(isSignInPath(path), path).toBe(true);
    for (const path of ["/", "/buscar", "/ingresarios", "/nueva-contrasena-x"]) expect(isSignInPath(path), path).toBe(false);
  });
});

describe("signInPath", () => {
  it("links to the sign-in page of the page's language, remembering where to come back", () => {
    expect(signInPath("es", "/buscar?q=aseo")).toBe("/ingresar?volver=%2Fbuscar%3Fq%3Daseo");
    expect(signInPath("en", "/en/perfil", { mode: "sign-up" })).toBe("/en/ingresar?modo=crear&volver=%2Fen%2Fperfil");
  });

  it("says when the business has just confirmed its email", () => {
    expect(signInPath("es", "/perfil", { emailConfirmed: true })).toBe("/ingresar?correo=confirmado&volver=%2Fperfil");
    expect(isEmailConfirmed(new URL(verifiedLanding("es"), "http://x").searchParams)).toBe(true);
  });

  it("leaves out a return to the landing", () => {
    expect(signInPath("es", "/")).toBe("/ingresar");
  });
});
