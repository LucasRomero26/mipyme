import type { Lang } from "@/i18n/lang";
import { AppFooter } from "../site/app-footer";
import { SiteHeader } from "../site/site-header";
import { ProfileView } from "./profile-view";
import "./account.css";

export function ProfilePage({ lang }: { lang: Lang }) {
  return (
    <>
      <SiteHeader lang={lang} />
      <main id="content" className="account-page">
        <ProfileView lang={lang} />
      </main>
      <AppFooter lang={lang} />
    </>
  );
}
