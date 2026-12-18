export const LANGS = ["es", "en"] as const;
export type Lang = (typeof LANGS)[number];

export const LANG_STORAGE_KEY = "mipyme-lang";

export const intlLocale = (lang: Lang) => (lang === "es" ? "es-CO" : "en-US");
