import type { Metadata } from "next";
import { type MessageKey, translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { localePath } from "./routes";
import { siteUrl } from "./site-url";

// Canonical and language alternates need absolute URLs, so they are left out until SITE_URL is known.
type PageText = { title: MessageKey; description: MessageKey };

export function pageMetadata(
  lang: Lang,
  path: string,
  text: PageText = { title: "metaTitle", description: "metaDescription" },
): Metadata {
  const t = translator(lang);
  const base = siteUrl();
  return {
    metadataBase: base,
    title: t(text.title),
    description: t(text.description),
    alternates: base && {
      canonical: localePath(lang, path),
      languages: { es: localePath("es", path), en: localePath("en", path) },
    },
  };
}
