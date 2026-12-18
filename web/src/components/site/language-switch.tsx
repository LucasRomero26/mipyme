"use client";

import { usePathname } from "next/navigation";
import type { MouseEvent } from "react";
import { translator } from "@/i18n/dictionaries";
import { LANG_STORAGE_KEY, LANGS, type Lang } from "@/i18n/lang";
import { switchLanguagePath } from "@/lib/routes";

export function LanguageSwitch({ lang }: { lang: Lang }) {
  const pathname = usePathname();
  const t = translator(lang);
  const names = { es: t("langNameEs"), en: t("langNameEn") };
  const codes = { es: t("langCodeEs"), en: t("langCodeEn") };

  // Remembers the choice and keeps the query string, so a shared search opens the same results in the other language.
  function switchTo(event: MouseEvent<HTMLAnchorElement>, target: Lang) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    try {
      localStorage.setItem(LANG_STORAGE_KEY, target);
    } catch {
      // Storage can be blocked; the link still switches the language for this visit.
    }
    const link = event.currentTarget;
    link.href = switchLanguagePath(location.pathname, target) + location.search + location.hash;
  }

  return (
    <nav className="lang" aria-label={t("langLabel")}>
      {LANGS.map((target) => (
        <a
          key={target}
          href={switchLanguagePath(pathname, target)}
          hrefLang={target}
          lang={target}
          aria-current={target === lang ? "true" : undefined}
          aria-label={names[target]}
          onClick={(event) => switchTo(event, target)}
        >
          {codes[target]}
        </a>
      ))}
    </nav>
  );
}
