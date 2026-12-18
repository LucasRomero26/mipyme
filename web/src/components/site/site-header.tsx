import Image from "next/image";
import Link from "next/link";
import type { Lang } from "@/i18n/lang";
import { translator } from "@/i18n/dictionaries";
import { localePath } from "@/lib/routes";
import { LanguageSwitch } from "./language-switch";

export function SiteHeader({ lang }: { lang: Lang }) {
  const t = translator(lang);
  return (
    <header className="top">
      <a className="skip-link" href="#content">
        {t("skipLink")}
      </a>
      <div className="wrap bar">
        <Link className="brand" href={localePath(lang, "/")} aria-label={t("homeLabel")}>
          <Image src="/logo-mark.png" alt="" width={130} height={104} priority />
          <span>{t("brand")}</span>
        </Link>
        <div className="right">
          <LanguageSwitch lang={lang} />
        </div>
      </div>
    </header>
  );
}
