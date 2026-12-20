"use client";

import { useEffect } from "react";
import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { signOut } from "@/lib/account/account";
import { signInPath } from "@/lib/account/return-to";
import { RichText } from "../rich-text";
import { useAccountState } from "./use-account-state";

export function ProfileView({ lang }: { lang: Lang }) {
  const t = translator(lang);
  const state = useAccountState(lang);

  // A signed-out visit goes to sign in and comes back. An emailed link that failed lands here with an error.
  useEffect(() => {
    if (state.status !== "signed-out") return;
    const linkExpired = new URLSearchParams(location.search).has("error");
    location.replace(signInPath(lang, location.pathname, { linkExpired }));
  }, [state.status, lang]);

  if (state.status !== "signed-in") {
    return (
      <p className="account-loading" role="status">
        {t("profLoading")}
      </p>
    );
  }

  return (
    <>
      <h1>{t("profTitle")}</h1>
      <p className="lead">
        <RichText template={t("profSignedInAs")} values={{ email: <b>{state.user.email}</b> }} />
      </p>
      <section className="account-card" aria-labelledby="account-title">
        <h2 id="account-title">{t("profAccountTitle")}</h2>
        <p className="sub">{t("profAccountSub")}</p>
        <div className="account-actions">
          <button type="button" className="btn sm light" onClick={() => signOut(lang)}>
            {t("accSignOut")}
          </button>
        </div>
      </section>
    </>
  );
}
