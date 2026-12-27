import type { Lang } from "@/i18n/lang";
import { localePath } from "@/lib/routes";

const SIGN_IN = /^(\/en)?\/(ingresar|nueva-contrasena)(?=[/?#]|$)/;
const PROBE_ORIGIN = "https://this-site.invalid";

// The pages for getting in: signing in and setting a new password. Signing in never returns to one of them.
export function isSignInPath(path: string): boolean {
  return SIGN_IN.test(path);
}

// Where to go after signing in: a path on this site, never the sign-in page, else the search. The target is resolved
// the way a browser would, since URL parsing drops tabs and newlines and so turns "/\t/host" into another origin.
export function returnPath(target: string | null, lang: Lang): string {
  const fallback = localePath(lang, "/buscar");
  if (!target?.startsWith("/")) return fallback;
  let url: URL;
  try {
    url = new URL(target, PROBE_ORIGIN);
  } catch {
    return fallback;
  }
  const path = url.pathname + url.search + url.hash;
  if (url.origin !== PROBE_ORIGIN || isSignInPath(path)) return fallback;
  return path;
}

export type SignInMode = "sign-in" | "sign-up" | "forgot";

const MODE_PARAM: Record<SignInMode, string | null> = { "sign-in": null, "sign-up": "crear", forgot: "olvide" };

type SignInOptions = { mode?: SignInMode; linkExpired?: boolean };

export function signInPath(lang: Lang, from: string, { mode = "sign-in", linkExpired }: SignInOptions = {}): string {
  const params = new URLSearchParams();
  const modeParam = MODE_PARAM[mode];
  if (modeParam) params.set("modo", modeParam);
  if (linkExpired) params.set("enlace", "vencido");
  // Signing in from the home page opens the search rather than the home page again.
  if (from !== "/" && from !== "/en") params.set("volver", from);
  const query = params.toString();
  return localePath(lang, "/ingresar") + (query ? `?${query}` : "");
}

export type SignInRequest = { returnTo: string; mode: SignInMode; linkExpired: boolean };

function modeOf(param: string | null): SignInMode {
  if (param === MODE_PARAM["sign-up"]) return "sign-up";
  return param === MODE_PARAM.forgot ? "forgot" : "sign-in";
}

// Reads what signInPath wrote, for the sign-in page.
export function readSignInRequest(params: URLSearchParams, lang: Lang): SignInRequest {
  return {
    returnTo: returnPath(params.get("volver"), lang),
    mode: modeOf(params.get("modo")),
    linkExpired: params.get("enlace") === "vencido",
  };
}

// A verification link always lands on the profile: the business saves its search there right away, and the profile
// explains a link that expired.
export const verifiedLanding = (lang: Lang): string => localePath(lang, "/perfil");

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
