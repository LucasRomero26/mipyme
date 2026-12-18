import type { Metadata } from "next";
import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { localePath } from "./routes";
import { siteUrl } from "./site-url";

// Canonical and language alternates need absolute URLs, so they are left out until SITE_URL is known.
export function pageMetadata(lang: Lang, path: string): Metadata {
  const t = translator(lang);
  const base = siteUrl();
  return {
    metadataBase: base,
    title: t("metaTitle"),
    description: t("metaDescription"),
    alternates: base && {
      canonical: localePath(lang, path),
      languages: { es: localePath("es", path), en: localePath("en", path) },
    },
  };
}
