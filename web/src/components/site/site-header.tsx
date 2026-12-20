import Image from "next/image";
import Link from "next/link";
import type { Lang } from "@/i18n/lang";
import { translator } from "@/i18n/dictionaries";
import { localePath } from "@/lib/routes";
import { AccountButton } from "../account/account-button";
import { LanguageSwitch } from "./language-switch";

type Section = "search" | "citizen";

// The app's pages show their section; the landing has no navigation. A detail page belongs to the search section
// without being its page.
type Props = { lang: Lang; section?: Section; sectionPage?: boolean };

const SECTION_PATHS: Record<Section, string> = { search: "/buscar", citizen: "/ciudadana" };

export function SiteHeader({ lang, section, sectionPage = true }: Props) {
  const t = translator(lang);
  const current = (s: Section) => (s !== section ? undefined : sectionPage ? "page" : "true");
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
        {section && (
          <nav className="nav" aria-label={t("navLabel")}>
            <Link href={localePath(lang, SECTION_PATHS.search)} aria-current={current("search")}>
              <span>{t("navSearch")}</span>
              <span className="nav-more">{t("navSearchMore")}</span>
            </Link>
            <Link href={localePath(lang, SECTION_PATHS.citizen)} aria-current={current("citizen")}>
              <span>{t("navCitizen")}</span>
              <span className="nav-more">{t("navCitizenMore")}</span>
            </Link>
          </nav>
        )}
        <div className="right">
          <LanguageSwitch lang={lang} />
          <AccountButton lang={lang} />
        </div>
      </div>
    </header>
  );
}
