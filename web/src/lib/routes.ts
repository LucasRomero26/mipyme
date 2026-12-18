import type { Lang } from "@/i18n/lang";

const EN_PREFIX = /^\/en(?=\/|$)/;

export function localePath(lang: Lang, path: string): string {
  if (lang === "es") return path;
  return path === "/" ? "/en" : `/en${path}`;
}

export function switchLanguagePath(pathname: string, to: Lang): string {
  const spanishPath = pathname.replace(EN_PREFIX, "") || "/";
  return localePath(to, spanishPath);
}

// Process ids look like CO1.REQ.123; dots in a path read as file extensions to some caches, so the path uses dashes.
export function processSlug(id: string): string {
  return id.replaceAll(".", "-");
}

export function processPath(lang: Lang, id: string): string {
  return localePath(lang, `/proceso/${encodeURIComponent(processSlug(id))}`);
}

// A planned purchase lives in its sector's file, so its path names the sector it was found in.
export function plannedPath(lang: Lang, sector: string, id: string): string {
  return localePath(lang, `/compra/${sector}/${encodeURIComponent(processSlug(id))}`);
}
