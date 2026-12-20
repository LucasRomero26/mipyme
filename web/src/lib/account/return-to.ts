import type { Lang } from "@/i18n/lang";
import { localePath } from "@/lib/routes";

const SIGN_IN = /^(\/en)?\/ingresar(?=[/?#]|$)/;
const PROBE_ORIGIN = "https://this-site.invalid";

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

type SignInOptions = { mode?: "sign-up"; linkExpired?: boolean };

export function signInPath(lang: Lang, from: string, { mode, linkExpired }: SignInOptions = {}): string {
  const params = new URLSearchParams();
  if (mode === "sign-up") params.set("modo", "crear");
  if (linkExpired) params.set("enlace", "vencido");
  // Signing in from the home page opens the search rather than the home page again.
  if (from !== "/" && from !== "/en") params.set("volver", from);
  const query = params.toString();
  return localePath(lang, "/ingresar") + (query ? `?${query}` : "");
}

export type SignInRequest = { returnTo: string; signUp: boolean; linkExpired: boolean };

// Reads what signInPath wrote, for the sign-in page.
export function readSignInRequest(params: URLSearchParams, lang: Lang): SignInRequest {
  return {
    returnTo: returnPath(params.get("volver"), lang),
    signUp: params.get("modo") === "crear",
    linkExpired: params.get("enlace") === "vencido",
  };
}
