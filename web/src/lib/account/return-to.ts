import type { Lang } from "@/i18n/lang";
import { parseQuery } from "@/lib/results";
import { localePath } from "@/lib/routes";
import { opportunitiesPath } from "./my-opportunities";
import { filterSearch } from "./search-profile";

const SIGN_IN = /^(\/en)?\/(ingresar|nueva-contrasena)(?=[/?#]|$)/;
const STOP_ALERTS = /^(\/en)?\/dejar-alertas(?=[/?#]|$)/;
const BARE_SEARCH = /^(\/en)?\/buscar$/;
const HOLDS_A_SEARCH = /^(\/en)?\/(buscar|perfil)$/;
const PROBE_ORIGIN = "https://this-site.invalid";

// The pages for getting in: signing in and setting a new password. Signing in never returns to one of them.
export function isSignInPath(path: string): boolean {
  return SIGN_IN.test(path);
}

// Where to go after signing in: a path on this site, never the sign-in page, else my opportunities. The target is resolved
// the way a browser would, since URL parsing drops tabs and newlines and so turns "/\t/host" into another origin.
export function returnPath(target: string | null, lang: Lang): string {
  const fallback = opportunitiesPath(lang);
  if (!target?.startsWith("/")) return fallback;
  let url: URL;
  try {
    url = new URL(target, PROBE_ORIGIN);
  } catch {
    return fallback;
  }
  const path = url.pathname + url.search + url.hash;
  // Resolving "/.//host" leaves "//host", which a browser would then open as another site.
  if (url.origin !== PROBE_ORIGIN || path.startsWith("//")) return fallback;
  if (isSignInPath(path) || BARE_SEARCH.test(path)) return fallback;
  // Whoever signs in next has not deleted their account.
  if (isAccountDeleted(url.searchParams)) return profilePath(lang);
  // Alerts are switched back on in the profile, and the signed link to stop them has done its work.
  if (STOP_ALERTS.test(path)) return profilePath(lang);
  return path;
}

export type SignInMode = "sign-in" | "sign-up" | "forgot";

const EMAIL_PARAM = "correo";
const EMAIL_CONFIRMED = "confirmado";

const MODE_PARAM: Record<SignInMode, string | null> = { "sign-in": null, "sign-up": "crear", forgot: "olvide" };

type SignInOptions = { mode?: SignInMode; emailConfirmed?: boolean };

export function signInPath(lang: Lang, from: string, { mode = "sign-in", emailConfirmed }: SignInOptions = {}): string {
  const params = new URLSearchParams();
  const modeParam = MODE_PARAM[mode];
  if (modeParam) params.set("modo", modeParam);
  if (emailConfirmed) params.set(EMAIL_PARAM, EMAIL_CONFIRMED);
  // Signing in from the home page opens the search rather than the home page again.
  if (from !== "/" && from !== "/en") params.set("volver", STOP_ALERTS.test(from) ? profilePath(lang) : from);
  const query = params.toString();
  return localePath(lang, "/ingresar") + (query ? `?${query}` : "");
}

export type SignInRequest = { returnTo: string; mode: SignInMode; emailConfirmed: boolean };

function modeOf(param: string | null): SignInMode {
  if (param === MODE_PARAM["sign-up"]) return "sign-up";
  return param === MODE_PARAM.forgot ? "forgot" : "sign-in";
}

// Reads what signInPath wrote, for the sign-in page.
export function readSignInRequest(params: URLSearchParams, lang: Lang): SignInRequest {
  return {
    returnTo: returnPath(params.get("volver"), lang),
    mode: modeOf(params.get("modo")),
    emailConfirmed: isEmailConfirmed(params),
  };
}

// My profile, its form filled with a search's filters until a profile is saved.
export function profilePath(lang: Lang, search = ""): string {
  return localePath(lang, "/perfil") + search;
}

const ACCOUNT_PARAM = "cuenta";
const ACCOUNT_DELETED = "borrada";

// Where deleting the account ends: the profile page, saying so.
export function accountDeletedPath(lang: Lang): string {
  return profilePath(lang, `?${new URLSearchParams({ [ACCOUNT_PARAM]: ACCOUNT_DELETED })}`);
}

export function isAccountDeleted(params: URLSearchParams): boolean {
  return params.get(ACCOUNT_PARAM) === ACCOUNT_DELETED;
}

// Where a verification link lands: the profile, filled with the search the business signed up from, if any. The
// backend confirms the address without signing the business in, so the profile sends it on to sign in and says the
// email is confirmed.
export function verifiedLanding(lang: Lang, returnTo: string): string {
  const from = new URL(returnTo, PROBE_ORIGIN);
  const params = new URLSearchParams({ [EMAIL_PARAM]: EMAIL_CONFIRMED });
  if (HOLDS_A_SEARCH.test(from.pathname)) {
    for (const [name, value] of new URLSearchParams(filterSearch(parseQuery(from.searchParams)))) params.set(name, value);
  }
  return profilePath(lang, `?${params}`);
}

// Where a signed-out visit to the profile goes, to come back with the same filters.
export function profileSignInPath(lang: Lang, params: URLSearchParams): string {
  const from = profilePath(lang, filterSearch(parseQuery(params)));
  return signInPath(lang, from, { emailConfirmed: isEmailConfirmed(params) });
}

function isEmailConfirmed(params: URLSearchParams): boolean {
  return params.get(EMAIL_PARAM) === EMAIL_CONFIRMED;
}

// Where a password-reset email's link opens. The address travels in the fragment, which browsers never send to a
// server, so the page can sign the business in after the change on whatever device opens the link, and go on to
// returnTo.
export function newPasswordPath(lang: Lang, email: string, returnTo: string): string {
  return `${localePath(lang, "/nueva-contrasena")}#${new URLSearchParams({ correo: email, volver: returnTo })}`;
}

export type ResetLink = { email: string; token: string | null; returnTo: string };

// Reads what newPasswordPath wrote and the token the backend added. A link without its address can't sign the
// business in, so it counts as one without a token.
export function readResetLink(href: string, lang: Lang): ResetLink {
  const url = new URL(href);
  const fragment = new URLSearchParams(url.hash.slice(1));
  const email = fragment.get("correo") ?? "";
  return {
    email,
    token: email ? url.searchParams.get("token") : null,
    returnTo: returnPath(fragment.get("volver"), lang),
  };
}
