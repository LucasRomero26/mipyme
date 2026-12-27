import { describe, expect, it } from "vitest";
import {
  accountDeletedPath,
  isAccountDeleted,
  isSignInPath,
  newPasswordPath,
  profileSignInPath,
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

  it("falls back to my opportunities in the page's language for a missing or foreign target", () => {
    const foreign = [
      null,
      "",
      "https://evil.example/",
      "//evil.example/x",
      "/\\evil.example",
      "/.//evil.example/x",
      "/a/..//evil.example",
      "/\t/evil.example",
      "/\n/evil.example",
      "javascript:alert(1)",
      "buscar",
    ];
    for (const target of foreign) {
      expect(returnPath(target, "es")).toBe("/buscar?perfil=mio");
      expect(returnPath(target, "en")).toBe("/en/buscar?perfil=mio");
    }
  });

  it("opens my opportunities when the business signs in from the search without a query", () => {
    expect(returnPath("/buscar", "es")).toBe("/buscar?perfil=mio");
    expect(returnPath("/en/buscar", "en")).toBe("/en/buscar?perfil=mio");
  });

  it("never sends the business back to the sign-in page itself", () => {
    expect(returnPath("/ingresar?modo=crear", "es")).toBe("/buscar?perfil=mio");
    expect(returnPath("/en/ingresar", "en")).toBe("/en/buscar?perfil=mio");
    expect(returnPath("/nueva-contrasena?token=abc", "es")).toBe("/buscar?perfil=mio");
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
      returnTo: "/buscar?perfil=mio",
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
    expect(readResetLink(link, "es").returnTo).toBe("/buscar?perfil=mio");
  });

  it("refuses a link without its token or its address", () => {
    expect(readResetLink("https://x.co/nueva-contrasena#correo=ana%40empresa.co", "es")).toMatchObject({
      email: "ana@empresa.co",
      token: null,
    });
    expect(readResetLink("https://x.co/nueva-contrasena?token=abc", "es")).toMatchObject({ email: "", token: null });
  });
});

describe("accountDeletedPath", () => {
  it("is recognised by the profile page and never kept for the next sign-in", () => {
    const path = accountDeletedPath("en");
    expect(path).toBe("/en/perfil?cuenta=borrada");
    expect(isAccountDeleted(new URL(path, "http://x").searchParams)).toBe(true);
    expect(returnPath(path, "en")).toBe("/en/perfil");
  });
});

describe("a link that stops alerts", () => {
  it("leads to the profile after signing in, and its signature stays out of the address", () => {
    const from = "/en/dejar-alertas?cuenta=user-1&firma=abc";
    expect(returnPath(from, "en")).toBe("/en/perfil");
    expect(signInPath("en", from)).toBe("/en/ingresar?volver=%2Fen%2Fperfil");
  });
});

describe("isSignInPath", () => {
  it("covers the pages for getting in, in both languages, and nothing else", () => {
    for (const path of ["/ingresar", "/en/ingresar?modo=crear", "/nueva-contrasena", "/en/nueva-contrasena?token=a"])
      expect(isSignInPath(path), path).toBe(true);
    for (const path of ["/", "/buscar", "/ingresarios", "/nueva-contrasena-x"]) expect(isSignInPath(path), path).toBe(false);
  });
});

describe("verifiedLanding", () => {
  it("opens the profile with the search the business signed up from", () => {
    expect(verifiedLanding("es", "/buscar?c=471318&r=Antioquia&orden=valor")).toBe(
      "/perfil?correo=confirmado&c=471318&r=Antioquia",
    );
    expect(verifiedLanding("en", "/en/perfil?q=aseo")).toBe("/en/perfil?correo=confirmado&q=aseo");
  });

  it("opens an empty profile after signing up from anywhere else", () => {
    for (const from of ["/buscar?perfil=mio", "/ciudadana?r=Antioquia"])
      expect(verifiedLanding("es", from)).toBe("/perfil?correo=confirmado");
  });
});

describe("profileSignInPath", () => {
  it("comes back to the profile with its search, saying once that the email is confirmed", () => {
    const params = new URLSearchParams("correo=confirmado&c=471318&r=Antioquia");
    expect(profileSignInPath("es", params)).toBe(
      "/ingresar?correo=confirmado&volver=%2Fperfil%3Fc%3D471318%26r%3DAntioquia",
    );
    expect(profileSignInPath("en", new URLSearchParams())).toBe("/en/ingresar?volver=%2Fen%2Fperfil");
  });
});

describe("signInPath", () => {
  it("links to the sign-in page of the page's language, remembering where to come back", () => {
    expect(signInPath("es", "/buscar?q=aseo")).toBe("/ingresar?volver=%2Fbuscar%3Fq%3Daseo");
    expect(signInPath("en", "/en/perfil", { mode: "sign-up" })).toBe("/en/ingresar?modo=crear&volver=%2Fen%2Fperfil");
  });

  it("says when the business has just confirmed its email", () => {
    expect(signInPath("es", "/perfil", { emailConfirmed: true })).toBe("/ingresar?correo=confirmado&volver=%2Fperfil");
  });

  it("leaves out a return to the landing", () => {
    expect(signInPath("es", "/")).toBe("/ingresar");
  });
});
