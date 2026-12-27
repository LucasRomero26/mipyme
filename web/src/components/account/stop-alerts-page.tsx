import type { Lang } from "@/i18n/lang";
import { AppFooter } from "../site/app-footer";
import { SiteHeader } from "../site/site-header";
import { StopAlertsView } from "./stop-alerts-view";
import "./account.css";

export function StopAlertsPage({ lang }: { lang: Lang }) {
  return (
    <>
      <SiteHeader lang={lang} />
      <main id="content" className="auth">
        <StopAlertsView lang={lang} />
      </main>
      <AppFooter lang={lang} />
    </>
  );
}
