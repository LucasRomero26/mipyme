import { describe, expect, it } from "vitest";
import { contentSecurityPolicy } from "./content-security-policy";

const directives = (policy: string) =>
  Object.fromEntries(policy.split("; ").map((directive) => [directive.split(" ")[0], directive.split(" ").slice(1)]));

describe("contentSecurityPolicy", () => {
  it("lets the browser call only the site itself and the backend's origin", () => {
    const policy = contentSecurityPolicy({ backendUrl: "https://backend.example/some/path", development: false });
    expect(directives(policy)["connect-src"]).toEqual(["'self'", "https://backend.example"]);
  });

  it("lets the browser call only the site itself when there is no backend", () => {
    const policy = contentSecurityPolicy({ backendUrl: "", development: false });
    expect(directives(policy)["connect-src"]).toEqual(["'self'"]);
  });

  it("allows eval only in development, where React needs it", () => {
    const scripts = (development: boolean) =>
      directives(contentSecurityPolicy({ backendUrl: "", development }))["script-src"];
    expect(scripts(false)).not.toContain("'unsafe-eval'");
    expect(scripts(true)).toContain("'unsafe-eval'");
  });
});
