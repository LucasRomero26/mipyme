import {
  type Account,
  type AccountUser,
  EMAILED_CODE_PARAM,
  MIN_PASSWORD_LENGTH,
  type Result,
  SESSION_MARKER,
} from "./account";

export const FAKE_ACCOUNT_KEY = "mipyme.fake-account";

type FakeUser = { id: string; password: string; verified: boolean };
type FakeEmail = { to: string; kind: "verify" | "reset"; link: string };
type FakeCode = { email: string; returnTo: string; expired?: boolean };
type FakeReset = { email: string; expired?: boolean };

export type FakeState = {
  users: Record<string, FakeUser>;
  session: string | null;
  outbox: FakeEmail[];
  codes: Record<string, FakeCode>;
  resets: Record<string, FakeReset>;
};

type Storage = Pick<globalThis.Storage, "getItem" | "setItem" | "removeItem">;
type Options = { storage: Storage; url: URL; navigate: (path: string) => void };

export function readFakeState(storage: Storage): FakeState {
  const saved = storage.getItem(FAKE_ACCOUNT_KEY);
  return saved ? (JSON.parse(saved) as FakeState) : { users: {}, session: null, outbox: [], codes: {}, resets: {} };
}

// Stands in for the backend in end-to-end tests. It keeps its state in the page's storage, so a test's browser
// context starts empty and full page loads keep the session; tests read the emails it "sent" from that state.
// Like the real backend, an emailed link lands on the site's root and goes on to the page it named, signed in or,
// when the link expired, with the error.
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
    if (pending.expired) {
      save();
      const target = new URL(pending.returnTo, url);
      target.searchParams.set("error", "TOKEN_EXPIRED");
      navigate(target.pathname + target.search);
      return;
    }
    state.users[pending.email].verified = true;
    state.session = pending.email;
    save();
    navigate(pending.returnTo);
  }

  redeemLink();

  return {
    async currentUser(): Promise<AccountUser | null> {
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
  };
}

export function createBrowserFakeAccount(): Account {
  return createFakeAccount({
    storage: localStorage,
    url: new URL(location.href),
    navigate: (path) => location.replace(path),
  });
}
