import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { callerId } from "./caller";

const BACKEND = "https://backend.example";
type Claims = { issuer?: string; audience?: string; expires?: string };

let sign: (claims?: Claims) => Promise<string>;
let signWithAnotherKey: typeof sign;

async function signer() {
  const { publicKey, privateKey } = await generateKeyPair("ES256");
  const token = ({ issuer = BACKEND, audience = BACKEND, expires = "15m" }: Claims = {}) =>
    new SignJWT({}).setProtectedHeader({ alg: "ES256", kid: "k1" }).setSubject("user-1").setIssuedAt()
      .setIssuer(issuer).setAudience(audience).setExpirationTime(expires).sign(privateKey);
  return { token, jwk: { ...(await exportJWK(publicKey)), alg: "ES256", kid: "k1" } };
}

beforeAll(async () => {
  const own = await signer();
  sign = own.token;
  signWithAnotherKey = (await signer()).token;
  vi.stubGlobal("fetch", async (url: string | URL) => {
    if (String(url) !== `${BACKEND}/auth/jwks`) throw new Error(`unexpected request: ${url}`);
    return Response.json({ keys: [own.jwk] });
  });
});

const caller = (authorization?: string) =>
  callerId(new Request("https://app.example/api/account", { headers: authorization ? { authorization } : {} }), BACKEND);

describe("callerId", () => {
  it("is the account the backend signed the token for", async () => {
    expect(await caller(`Bearer ${await sign()}`)).toBe("user-1");
  });

  it("is nobody without a token", async () => {
    expect(await caller()).toBeNull();
    expect(await caller("Bearer ")).toBeNull();
    expect(await caller("Basic dXNlcjpwYXNz")).toBeNull();
    expect(await caller("Bearer not-a-token")).toBeNull();
  });

  it("is nobody when the token is expired, forged or meant for another backend", async () => {
    expect(await caller(`Bearer ${await sign({ expires: "-1m" })}`)).toBeNull();
    expect(await caller(`Bearer ${await signWithAnotherKey()}`)).toBeNull();
    expect(await caller(`Bearer ${await sign({ issuer: "https://other.example" })}`)).toBeNull();
    expect(await caller(`Bearer ${await sign({ audience: "https://other.example" })}`)).toBeNull();
  });
});
