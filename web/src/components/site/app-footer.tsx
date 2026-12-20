import Link from "next/link";
import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { localePath } from "@/lib/routes";

export function AppFooter({ lang }: { lang: Lang }) {
  const t = translator(lang);
  return (
    <footer className="app">
      <div className="wrap">
        <span>{t("footSource")}</span>
        <span>{t("footIndependent")}</span>
        <span>{t("footQuality")}</span>
        <Link href={localePath(lang, "/privacidad")}>{t("footPrivacy")}</Link>
      </div>
    </footer>
  );
}
