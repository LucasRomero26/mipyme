import {
  type Account,
  type AccountUser,
  EMAILED_CODE_PARAM,
  MIN_PASSWORD_LENGTH,
  type ProfileResult,
  type Result,
  SESSION_MARKER,
} from "./account";
import type { SearchProfile } from "./search-profile";

export const FAKE_ACCOUNT_KEY = "mipyme.fake-account";
// While a test keeps this key set, reading the session or the profile, and saving it, fail as they do offline.
export const FAKE_OFFLINE_KEY = "mipyme.fake-offline";

// The only signature the fake takes for a link that stops alerts.
export const FAKE_SIGNATURE = "signed";

type FakeUser = { id: string; password: string; verified: boolean };
type FakeEmail = { to: string; kind: "verify" | "reset"; link: string };
type FakeCode = { email: string; returnTo: string };
type FakeReset = { email: string; expired?: boolean };

export type FakeState = {
  users: Record<string, FakeUser>;
  session: string | null;
  outbox: FakeEmail[];
  codes: Record<string, FakeCode>;
  resets: Record<string, FakeReset>;
  profiles: Record<string, SearchProfile>;
};

type Storage = Pick<globalThis.Storage, "getItem" | "setItem" | "removeItem">;
type Options = { storage: Storage; url: URL; navigate: (path: string) => void };

export function readFakeState(storage: Storage): FakeState {
  const saved = storage.getItem(FAKE_ACCOUNT_KEY);
  if (saved) return JSON.parse(saved) as FakeState;
  return { users: {}, session: null, outbox: [], codes: {}, resets: {}, profiles: {} };
}

// Stands in for the backend in end-to-end tests. It keeps its state in the page's storage, so a test's browser
// context starts empty and full page loads keep the session; tests read the emails it "sent" from that state.
// Like the real backend, a verification link lands on the site's root and goes on to the page it named, with the email
// confirmed but nobody signed in.
const normalize = (email: string) => email.trim().toLowerCase();

export function createFakeAccount({ storage, url, navigate }: Options): Account {
  const state = readFakeState(storage);
  const save = () => {
    storage.setItem(FAKE_ACCOUNT_KEY, JSON.stringify(state));
    if (state.session) storage.setItem(SESSION_MARKER, "fake");
    else storage.removeItem(SESSION_MARKER);
  };

  function sendVerification(email: string, returnTo: string) {
    const code = crypto.randomUUID();
    state.codes[code] = { email, returnTo };
    state.outbox.push({ to: email, kind: "verify", link: `/?amplifygen3_mode=token&${EMAILED_CODE_PARAM}=${code}` });
  }

  function redeemLink() {
    const code = url.searchParams.get(EMAILED_CODE_PARAM);
    if (!code) return;
    const pending = state.codes[code];
    if (!pending) return;
    delete state.codes[code];
    state.users[pending.email].verified = true;
    save();
    navigate(pending.returnTo);
  }

  redeemLink();

  return {
    async currentUser(): Promise<AccountUser | null> {
      if (storage.getItem(FAKE_OFFLINE_KEY)) throw new Error("offline");
      const email = state.session;
      return email ? { id: state.users[email].id, email } : null;
    },

    async signUp({ email, password, returnTo }): Promise<Result> {
      if (password.length < MIN_PASSWORD_LENGTH) return { ok: false, error: "password-too-short" };
      const key = normalize(email);
      if (!state.users[key]) {
        state.users[key] = { id: crypto.randomUUID(), password, verified: false };
        sendVerification(key, returnTo);
        save();
      }
      return { ok: true };
    },

    async signIn({ email, password }): Promise<Result> {
      const key = normalize(email);
      const user = state.users[key];
      if (!user || user.password !== password) return { ok: false, error: "invalid-credentials" };
      if (!user.verified) {
        sendVerification(key, "/");
        save();
        return { ok: false, error: "email-not-verified" };
      }
      state.session = key;
      save();
      return { ok: true };
    },

    async signOut() {
      state.session = null;
      save();
    },

    async resendVerification({ email, returnTo }): Promise<Result> {
      const key = normalize(email);
      if (state.users[key] && !state.users[key].verified) {
        sendVerification(key, returnTo);
        save();
      }
      return { ok: true };
    },

    // The real backend checks the token before it opens the page, and keeps a dead link on an error page of its own;
    // here the link opens the page directly, so only a token that dies with the page open behaves the same.
    async requestPasswordReset({ email, returnTo }): Promise<Result> {
      const key = normalize(email);
      if (state.users[key]) {
        const token = crypto.randomUUID();
        state.resets[token] = { email: key };
        const link = new URL(returnTo, url);
        link.searchParams.set("token", token);
        state.outbox.push({ to: key, kind: "reset", link: link.pathname + link.search + link.hash });
        save();
      }
      return { ok: true };
    },

    async resetPassword({ token, password }): Promise<Result> {
      if (password.length < MIN_PASSWORD_LENGTH) return { ok: false, error: "password-too-short" };
      const reset = state.resets[token];
      if (!reset || reset.expired) return { ok: false, error: "link-expired" };
      delete state.resets[token];
      state.users[reset.email].password = password;
      if (state.session === reset.email) state.session = null;
      save();
      return { ok: true };
    },

    async readProfile(): Promise<ProfileResult> {
      if (storage.getItem(FAKE_OFFLINE_KEY)) return { ok: false, error: "network" };
      if (!state.session) return { ok: false, error: "unknown" };
      return { ok: true, profile: state.profiles[state.session] ?? null };
    },

    async saveProfile(profile): Promise<Result> {
      if (storage.getItem(FAKE_OFFLINE_KEY)) return { ok: false, error: "network" };
      if (!state.session) return { ok: false, error: "unknown" };
      state.profiles[state.session] = profile;
      save();
      return { ok: true };
    },

    async deleteAccount(): Promise<Result> {
      if (storage.getItem(FAKE_OFFLINE_KEY)) return { ok: false, error: "network" };
      // Read again, since the session may have ended in another tab.
      state.session = readFakeState(storage).session;
      if (!state.session) return { ok: false, error: "signed-out" };
      delete state.users[state.session];
      delete state.profiles[state.session];
      state.session = null;
      save();
      return { ok: true };
    },

    async stopAlerts({ account, signature }): Promise<Result> {
      if (storage.getItem(FAKE_OFFLINE_KEY)) return { ok: false, error: "network" };
      if (signature !== FAKE_SIGNATURE) return { ok: false, error: "invalid-link" };
      const email = Object.keys(state.users).find((key) => state.users[key].id === account);
      if (email && state.profiles[email]) state.profiles[email].alerts = false;
      save();
      return { ok: true };
    },
  };
}

export function createBrowserFakeAccount(): Account {
  return createFakeAccount({
    storage: localStorage,
    url: new URL(location.href),
    navigate: (path) => location.replace(path),
  });
}
