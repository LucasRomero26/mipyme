import { Suspense } from "react";
import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { ExternalIcon } from "../icons";
import { RichText } from "../rich-text";
import { AppFooter } from "../site/app-footer";
import { SiteHeader } from "../site/site-header";
import { CitizenFromUrl, CitizenView } from "./citizen-view";
import "./citizen.css";

const SOURCE_URL = "https://www.datos.gov.co/d/p6dx-8zbt";

export function CitizenPage({ lang }: { lang: Lang }) {
  const t = translator(lang);
  const definitions = [
    {
      title: t("citD1Title"),
      text: t("citD1"),
      icon: <path d="M9 8h6M9 12h6M9 16h3M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />,
    },
    {
      title: t("citD2Title"),
      text: t("citD2"),
      icon: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0" />,
    },
    {
      title: t("citD3Title"),
      text: t("citD3"),
      icon: (
        <path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12zM12 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />
      ),
    },
    {
      title: t("citD4Title"),
      text: t("citD4"),
      icon: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
    },
  ];
  const intro = (
    <>
      <h1>{t("citTitle")}</h1>
      <p className="lead">
        <RichText template={t("citLead")} values={{ one: <b>{t("citLeadOne")}</b> }} />
      </p>
    </>
  );
  return (
    <>
      <SiteHeader lang={lang} section="citizen" />
      <main id="content" className="citizen">
        {/* The page is prerendered without a query string, so the filters are read in the browser. */}
        <Suspense fallback={<CitizenView lang={lang} query={null} intro={intro} />}>
          <CitizenFromUrl lang={lang} intro={intro} />
        </Suspense>
        <section className="how" id="como-leer" aria-labelledby="how-title">
          <div className="wrap">
            <div className="card how-card">
              <div>
                <h2 id="how-title">{t("citHowTitle")}</h2>
                <p className="intro">{t("citHowIntro")}</p>
                <a className="btn light" href={SOURCE_URL} target="_blank" rel="noopener noreferrer">
                  {t("citHowData")}
                  <ExternalIcon />
                  <span className="visually-hidden"> {t("newTab")}</span>
                </a>
              </div>
              <dl className="defs">
                {definitions.map((d) => (
                  <div key={d.title}>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      {d.icon}
                    </svg>
                    <dt>{d.title}</dt>
                    <dd>{d.text}</dd>
                  </div>
                ))}
              </dl>
              <div className="why">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 11v5M12 8v.01" />
                </svg>
                <p>
                  <RichText template={t("citWhy")} values={{ lead: <b>{t("citWhyLead")}</b> }} />
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>
      <AppFooter lang={lang} />
    </>
  );
}
