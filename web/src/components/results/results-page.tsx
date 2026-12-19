import { Suspense } from "react";
import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { AppFooter } from "../site/app-footer";
import { SiteHeader } from "../site/site-header";
import { Results, ResultsFromUrl } from "./results";
import "./results.css";

export function ResultsPage({ lang }: { lang: Lang }) {
  const t = translator(lang);
  return (
    <>
      <SiteHeader lang={lang} section="search" />
      <main id="content" className="results">
        <h1 className="visually-hidden">{t("searchTitle")}</h1>
        {/* The page is prerendered without a query string, so the search is read in the browser. */}
        <Suspense fallback={<Results lang={lang} query={null} />}>
          <ResultsFromUrl lang={lang} />
        </Suspense>
      </main>
      <AppFooter lang={lang} />
    </>
  );
}
