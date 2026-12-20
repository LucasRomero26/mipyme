import { Suspense } from "react";
import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { AppFooter } from "../site/app-footer";
import { SiteHeader } from "../site/site-header";
import { AuthCard } from "./auth-card";
import "./account.css";

export function SignInPage({ lang }: { lang: Lang }) {
  const t = translator(lang);
  return (
    <>
      <SiteHeader lang={lang} />
      <main id="content" className="auth">
        <Suspense
          fallback={
            <p className="auth-card" role="status">
              {t("authLoading")}
            </p>
          }
        >
          <AuthCard lang={lang} />
        </Suspense>
      </main>
      <AppFooter lang={lang} />
    </>
  );
}
