import type { Lang } from "@/i18n/lang";
import { localePath } from "@/lib/routes";
import { accountDeletedPath } from "./return-to";
import type { SearchProfile } from "./search-profile";
import type { StopLink } from "./stop-alerts";

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;

export type AccountUser = { id: string; email: string };

export type AccountError =
  | "invalid-credentials"
  | "email-not-verified"
  | "password-too-short"
  | "link-expired"
  | "signed-out"
  | "invalid-link"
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
  // null when signed out; rejects when the backend could not be asked.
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
  // Deletes the signed-in account and its profile for good.
  deleteAccount(): Promise<Result>;
  // Turns off the alerts of the account an alert's link names, signed in or not.
  stopAlerts(link: StopLink): Promise<Result>;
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

// Kept until the next full page load, which signing in or out always makes, so going back and forth between the
// search and the details reads the database once (ADR 0008).
let known: SearchProfile | null | undefined;

// The profile already read or saved on this page load; undefined when there was none to know about yet.
export const knownProfile = (): SearchProfile | null | undefined => known;

// Neither call rejects: not reaching the backend is one more failure to show.
export async function readProfile(lang: Lang): Promise<ProfileResult> {
  try {
    const result = await (await getAccount(lang)).readProfile();
    if (result.ok) known = result.profile;
    return result;
  } catch {
    return { ok: false, error: "network" };
  }
}

export async function saveProfile(lang: Lang, profile: SearchProfile): Promise<Result> {
  try {
    const result = await (await getAccount(lang)).saveProfile(profile);
    if (result.ok) known = profile;
    return result;
  } catch {
    return { ok: false, error: "network" };
  }
}

export async function stopAlerts(lang: Lang, link: StopLink): Promise<Result> {
  try {
    return await (await getAccount(lang)).stopAlerts(link);
  } catch {
    return { ok: false, error: "network" };
  }
}

// Signing out never strands the business on a broken page: if the backend can't be reached, the browser forgets the
// session anyway.
export async function signOut(lang: Lang): Promise<void> {
  try {
    await (await getAccount(lang)).signOut();
  } catch {
    forgetSession();
  }
  location.assign(localePath(lang, "/"));
}

function forgetSession() {
  try {
    localStorage.removeItem(SESSION_MARKER);
  } catch {
    // Blocked storage held no session to forget.
  }
}

// On success the browser forgets the session and leaves for the page that says the account is gone.
export async function deleteAccount(lang: Lang): Promise<Result> {
  try {
    const result = await (await getAccount(lang)).deleteAccount();
    if (!result.ok) return result;
  } catch {
    return { ok: false, error: "network" };
  }
  forgetSession();
  location.replace(accountDeletedPath(lang));
  return { ok: true };
}
