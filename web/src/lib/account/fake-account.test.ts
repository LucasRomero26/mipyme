import { beforeEach, describe, expect, it } from "vitest";
import { SESSION_MARKER } from "./account";
import { createFakeAccount, FAKE_ACCOUNT_KEY, FAKE_OFFLINE_KEY, readFakeState } from "./fake-account";

class MemoryStorage {
  private items = new Map<string, string>();
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.items.set(key, value);
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
}

const ORIGIN = "http://127.0.0.1:3100";
let storage: MemoryStorage;
let visited: string[];

function account(url = `${ORIGIN}/`) {
  return createFakeAccount({ storage, url: new URL(url), navigate: (path) => visited.push(path) });
}

beforeEach(() => {
  storage = new MemoryStorage();
  visited = [];
});

describe("fake account", () => {
  it("signs a business up unverified and emails a link back to the page it named", async () => {
    expect(await account().signUp({ email: "ana@empresa.co", password: "secreta123", returnTo: "/perfil" })).toEqual({
      ok: true,
    });
    expect(await account().currentUser()).toBeNull();
    const [email] = readFakeState(storage).outbox;
    expect(email).toMatchObject({ to: "ana@empresa.co", kind: "verify" });
    expect(email.link).toMatch(/^\/\?amplifygen3_mode=token&amplifygen3_code=/);
  });

  it("refuses to sign in before the email is verified, and emails the link again", async () => {
    await account().signUp({ email: "ana@empresa.co", password: "secreta123", returnTo: "/perfil" });
    expect(await account().signIn({ email: "ana@empresa.co", password: "secreta123" })).toEqual({
      ok: false,
      error: "email-not-verified",
    });
    expect(readFakeState(storage).outbox).toHaveLength(2);
  });

  it("verifies through the emailed link and opens the page it named, signed out", async () => {
    await account().signUp({ email: "Ana@Empresa.co", password: "secreta123", returnTo: "/en/perfil" });
    const { link } = readFakeState(storage).outbox[0];
    expect(await account(`${ORIGIN}${link}`).currentUser()).toBeNull();
    expect(visited).toEqual(["/en/perfil"]);
    expect(await account().signIn({ email: "ana@empresa.co", password: "secreta123" })).toEqual({ ok: true });
    expect(await account().currentUser()).toMatchObject({ email: "ana@empresa.co" });
  });

  it("answers a wrong password and an unknown address alike", async () => {
    await account().signUp({ email: "ana@empresa.co", password: "secreta123", returnTo: "/perfil" });
    const wrong = { ok: false, error: "invalid-credentials" };
    expect(await account().signIn({ email: "ana@empresa.co", password: "otra-cosa" })).toEqual(wrong);
    expect(await account().signIn({ email: "nadie@empresa.co", password: "secreta123" })).toEqual(wrong);
  });

  it("answers a second sign-up for the same address as the first, without a second account", async () => {
    await account().signUp({ email: "ana@empresa.co", password: "secreta123", returnTo: "/perfil" });
    expect(await account().signUp({ email: "ana@empresa.co", password: "distinta99", returnTo: "/perfil" })).toEqual({
      ok: true,
    });
    expect(Object.keys(readFakeState(storage).users)).toEqual(["ana@empresa.co"]);
  });

  it("refuses a short password", async () => {
    expect(await account().signUp({ email: "ana@empresa.co", password: "corta", returnTo: "/perfil" })).toEqual({
      ok: false,
      error: "password-too-short",
    });
  });

  it("marks a signed-in session where the header looks for one, and clears it on sign-out", async () => {
    await account().signUp({ email: "ana@empresa.co", password: "secreta123", returnTo: "/perfil" });
    expect(storage.getItem(SESSION_MARKER)).toBeNull();
    const { link } = readFakeState(storage).outbox[0];
    account(`${ORIGIN}${link}`);
    await account().signIn({ email: "ana@empresa.co", password: "secreta123" });
    expect(storage.getItem(SESSION_MARKER)).not.toBeNull();
    await account().signOut();
    expect(storage.getItem(SESSION_MARKER)).toBeNull();
  });

  it("signs out", async () => {
    storage.setItem(
      FAKE_ACCOUNT_KEY,
      JSON.stringify({
        users: { "ana@empresa.co": { id: "u1", password: "secreta123", verified: true } },
        session: null,
        outbox: [],
        codes: {},
      }),
    );
    await account().signIn({ email: "ana@empresa.co", password: "secreta123" });
    expect(await account().currentUser()).toEqual({ id: "u1", email: "ana@empresa.co" });
    await account().signOut();
    expect(await account().currentUser()).toBeNull();
  });

  describe("password reset", () => {
    const landing = "/nueva-contrasena#correo=ana%40empresa.co";
    const tokenOf = (link: string) => new URL(link, ORIGIN).searchParams.get("token")!;

    beforeEach(() => {
      storage.setItem(
        FAKE_ACCOUNT_KEY,
        JSON.stringify({
          users: { "ana@empresa.co": { id: "u1", password: "secreta123", verified: true } },
          session: null,
          outbox: [],
          codes: {},
          resets: {},
          profiles: {},
        }),
      );
    });

    it("emails a link that opens the page it named with a token", async () => {
      expect(await account().requestPasswordReset({ email: "Ana@Empresa.co", returnTo: landing })).toEqual({ ok: true });
      const [email] = readFakeState(storage).outbox;
      expect(email).toMatchObject({ to: "ana@empresa.co", kind: "reset" });
      expect(email.link).toMatch(/^\/nueva-contrasena\?token=[^#]+#correo=ana%40empresa\.co$/);
    });

    it("answers alike for an unknown address, and emails nobody", async () => {
      expect(await account().requestPasswordReset({ email: "nadie@empresa.co", returnTo: landing })).toEqual({
        ok: true,
      });
      expect(readFakeState(storage).outbox).toHaveLength(0);
    });

    it("changes the password once per link", async () => {
      await account().requestPasswordReset({ email: "ana@empresa.co", returnTo: landing });
      const token = tokenOf(readFakeState(storage).outbox[0].link);
      expect(await account().resetPassword({ token, password: "corta" })).toEqual({
        ok: false,
        error: "password-too-short",
      });
      expect(await account().resetPassword({ token, password: "nueva-clave" })).toEqual({ ok: true });
      expect(await account().signIn({ email: "ana@empresa.co", password: "secreta123" })).toMatchObject({ ok: false });
      expect(await account().signIn({ email: "ana@empresa.co", password: "nueva-clave" })).toEqual({ ok: true });
      expect(await account().resetPassword({ token, password: "otra-clave" })).toEqual({
        ok: false,
        error: "link-expired",
      });
    });

    it("refuses an expired link", async () => {
      await account().requestPasswordReset({ email: "ana@empresa.co", returnTo: landing });
      const state = readFakeState(storage);
      const token = tokenOf(state.outbox[0].link);
      state.resets[token].expired = true;
      storage.setItem(FAKE_ACCOUNT_KEY, JSON.stringify(state));
      expect(await account().resetPassword({ token, password: "nueva-clave" })).toEqual({
        ok: false,
        error: "link-expired",
      });
    });
  });

  describe("search profile", () => {
    const profile = { category: "471318", region: "Antioquia", amount: "s", lowOnly: true, alerts: false } as const;

    async function signInAs(email: string) {
      await account().signUp({ email, password: "secreta123", returnTo: "/perfil" });
      const { link } = readFakeState(storage).outbox.at(-1)!;
      account(`${ORIGIN}${link}`);
      await account().signIn({ email, password: "secreta123" });
    }

    it("starts empty and keeps the last one saved", async () => {
      await signInAs("ana@empresa.co");
      expect(await account().readProfile()).toEqual({ ok: true, profile: null });
      expect(await account().saveProfile(profile)).toEqual({ ok: true });
      expect(await account().saveProfile({ ...profile, region: "" })).toEqual({ ok: true });
      expect(await account().readProfile()).toEqual({ ok: true, profile: { ...profile, region: "" } });
    });

    it("belongs to its account alone", async () => {
      await signInAs("ana@empresa.co");
      await account().saveProfile(profile);
      await signInAs("beto@empresa.co");
      expect(await account().readProfile()).toEqual({ ok: true, profile: null });
    });

    it("can't be reached signed out or without a connection", async () => {
      expect(await account().saveProfile(profile)).toEqual({ ok: false, error: "unknown" });
      await signInAs("ana@empresa.co");
      storage.setItem(FAKE_OFFLINE_KEY, "1");
      await expect(account().currentUser()).rejects.toThrow();
      expect(await account().readProfile()).toEqual({ ok: false, error: "network" });
      expect(await account().saveProfile(profile)).toEqual({ ok: false, error: "network" });
    });
  });

  it("forgets a deleted account and its profile, so its email can sign up again", async () => {
    const credentials = { email: "ana@empresa.co", password: "secreta123" };
    await account().signUp({ ...credentials, returnTo: "/perfil" });
    account(`${ORIGIN}${readFakeState(storage).outbox.at(-1)!.link}`);
    await account().signIn(credentials);
    await account().saveProfile({ category: "471318", region: "", amount: "", lowOnly: false, alerts: false });
    expect(await account().deleteAccount()).toEqual({ ok: true });
    expect(await account().currentUser()).toBeNull();
    expect(readFakeState(storage)).toMatchObject({ users: {}, profiles: {}, session: null });
    expect(await account().signIn(credentials)).toEqual({ ok: false, error: "invalid-credentials" });
  });

  it("emails a new verification link on request", async () => {
    await account().signUp({ email: "ana@empresa.co", password: "secreta123", returnTo: "/perfil" });
    expect(await account().resendVerification({ email: "ana@empresa.co", returnTo: "/perfil" })).toEqual({ ok: true });
    expect(readFakeState(storage).outbox).toHaveLength(2);
  });
});
