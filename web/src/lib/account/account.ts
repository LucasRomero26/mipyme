import type { Lang } from "@/i18n/lang";
import { localePath } from "@/lib/routes";
import type { SearchProfile } from "./search-profile";

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;

export type AccountUser = { id: string; email: string };

export type AccountError =
  | "invalid-credentials"
  | "email-not-verified"
  | "password-too-short"
  | "link-expired"
  | "network"
  | "rate-limited"
  | "unknown";

type Failure = { ok: false; error: AccountError };
export type Result = { ok: true } | Failure;
// null until the account saves its first profile.
export type ProfileResult = { ok: true; profile: SearchProfile | null } | Failure;

type Credentials = { email: string; password: string };

// The only way the screens reach sign-in. Paths are this site's own (returnTo is where an emailed link lands).
export interface Account {
  currentUser(): Promise<AccountUser | null>;
  signUp(input: Credentials & { returnTo: string }): Promise<Result>;
  signIn(input: Credentials): Promise<Result>;
  signOut(): Promise<void>;
  resendVerification(input: { email: string; returnTo: string }): Promise<Result>;
  // Answers the same whether or not the address has an account. The emailed link opens returnTo with a token.
  requestPasswordReset(input: { email: string; returnTo: string }): Promise<Result>;
  resetPassword(input: { token: string; password: string }): Promise<Result>;
  // The signed-in account's own search profile, saved with the page's language.
  readProfile(): Promise<ProfileResult>;
  saveProfile(profile: SearchProfile): Promise<Result>;
}

// The backend client keeps a signed-in session in local storage under this prefix; the fake marks one there too.
export const AUTH_STORAGE_KEY = "mipyme-auth";
export const SESSION_MARKER = `${AUTH_STORAGE_KEY}:session`;
export const EMAILED_CODE_PARAM = "amplifygen3_code";
// What an emailed link's landing carries: the SDK forwards from there, with the code's session or the link's error.
const EMAILED_LINK_PARAMS = [EMAILED_CODE_PARAM, "amplifygen3_mode", "amplifygen3_return", "amplifygen3_resume"];

// Whether to ask the backend at all: only a browser that kept a session, or a page opened from an emailed link,
// can be signed in. Everyone else is signed out without loading the SDK, so anonymous visits never reach the
// backend (ADR 0008).
export function mayBeSignedIn(): boolean {
  try {
    if (localStorage.getItem(SESSION_MARKER) !== null) return true;
  } catch {
    // Storage can be blocked; such a browser keeps no session.
  }
  const query = new URLSearchParams(location.search);
  return EMAILED_LINK_PARAMS.some((name) => query.has(name));
}

const loaded = new Map<Lang, Promise<Account>>();

// The fixture build (DATA_FIXTURES) gets the in-memory account, so end-to-end tests never reach a backend. Either
// implementation loads on first use, keeping the sign-in SDK out of pages nobody signs in from.
export function getAccount(lang: Lang): Promise<Account> {
  let account = loaded.get(lang);
  if (!account) {
    account =
      process.env.ACCOUNT_MODULE === "fake"
        ? import("./fake-account").then((m) => m.createBrowserFakeAccount())
        : import("./backend-account").then((m) => m.createBackendAccount(lang));
    loaded.set(lang, account);
  }
  return account;
}

// Signing out never strands the business on a broken page: if the backend can't be reached, the browser forgets the
// session anyway.
export async function signOut(lang: Lang): Promise<void> {
  try {
    await (await getAccount(lang)).signOut();
  } catch {
    try {
      localStorage.removeItem(SESSION_MARKER);
    } catch {
      // Blocked storage held no session to forget.
    }
  }
  location.assign(localePath(lang, "/"));
}
