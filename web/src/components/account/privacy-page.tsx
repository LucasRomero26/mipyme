import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { RichText } from "../rich-text";
import { AppFooter } from "../site/app-footer";
import { SiteHeader } from "../site/site-header";
import "./account.css";

const CONTACT = "contacto@mipymes.tech";

export function PrivacyPage({ lang }: { lang: Lang }) {
  const t = translator(lang);
  return (
    <>
      <SiteHeader lang={lang} />
      <main id="content" className="legal">
        <h1>{t("privTitle")}</h1>
        <p>{t("privIntro")}</p>
        <h2>{t("privKeepTitle")}</h2>
        <ul>
          <li>{t("privKeep1")}</li>
          <li>{t("privKeep2")}</li>
          <li>{t("privKeep3")}</li>
        </ul>
        <p>{t("privKeepNot")}</p>
        <h2>{t("privWhyTitle")}</h2>
        <p>{t("privWhy")}</p>
        <h2>{t("privWhereTitle")}</h2>
        <p>{t("privWhere")}</p>
        <h2>{t("privRightsTitle")}</h2>
        <p>{t("privRights")}</p>
        <h2>{t("privContactTitle")}</h2>
        <p>
          <RichText template={t("privContact")} values={{ email: <a href={`mailto:${CONTACT}`}>{CONTACT}</a> }} />
        </p>
        <p className="updated">{t("privUpdated")}</p>
      </main>
      <AppFooter lang={lang} />
    </>
  );
}
