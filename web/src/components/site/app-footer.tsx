import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";

export function AppFooter({ lang }: { lang: Lang }) {
  const t = translator(lang);
  return (
    <footer className="app">
      <div className="wrap">
        <span>{t("footSource")}</span>
        <span>{t("footIndependent")}</span>
        <span>{t("footQuality")}</span>
      </div>
    </footer>
  );
}
