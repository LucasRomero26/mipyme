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
