import type { Lang } from "@/i18n/lang";
import { AppFooter } from "../site/app-footer";
import { SiteHeader } from "../site/site-header";
import { NewPasswordView } from "./new-password-view";
import "./account.css";

export function NewPasswordPage({ lang }: { lang: Lang }) {
  return (
    <>
      <SiteHeader lang={lang} />
      <main id="content" className="auth">
        <NewPasswordView lang={lang} />
      </main>
      <AppFooter lang={lang} />
    </>
  );
}
