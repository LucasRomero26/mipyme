"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { getAccount, type ProfileResult, signOut } from "@/lib/account/account";
import { isEmailConfirmed, signInPath } from "@/lib/account/return-to";
import { RichText } from "../rich-text";
import { loadCatalogue } from "../search/use-categories";
import { ProfileForm } from "./profile-form";
import { useAccountState } from "./use-account-state";

export function ProfileView({ lang }: { lang: Lang }) {
  const t = translator(lang);
  const state = useAccountState(lang);

  // A signed-out visit goes to sign in and comes back.
  useEffect(() => {
    if (state.status !== "signed-out") return;
    const emailConfirmed = isEmailConfirmed(new URLSearchParams(location.search));
    location.replace(signInPath(lang, location.pathname, { emailConfirmed }));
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
      <p className="lead">{t("profLead")}</p>
      <SavedProfile lang={lang} />
      <section className="account-card" aria-labelledby="account-title">
        <h2 id="account-title">{t("profAccountTitle")}</h2>
        <p className="sub">
          <RichText template={t("profSignedInAs")} values={{ email: <b>{state.user.email}</b> }} /> {t("profAccountSub")}
        </p>
        <div className="account-actions">
          <button type="button" className="btn sm light" onClick={() => signOut(lang)}>
            {t("accSignOut")}
          </button>
        </div>
      </section>
    </>
  );
}

function SavedProfile({ lang }: { lang: Lang }) {
  const t = translator(lang);
  const [result, setResult] = useState<ProfileResult | null>(null);

  const section = useRef<HTMLDivElement>(null);

  // The form can't do without the categories, since a profile is saved only with one from the list.
  const load = useCallback(
    () =>
      Promise.all([getAccount(lang).then((account) => account.readProfile()), loadCatalogue()]).then(
        ([profile]) => setResult(profile),
        () => setResult({ ok: false, error: "network" }),
      ),
    [lang],
  );

  useEffect(() => {
    load();
  }, [load]);

  const retry = () => {
    section.current?.focus();
    setResult(null);
    load();
  };

  return (
    <div ref={section} className="saved-profile" tabIndex={-1}>
      {!result ? (
        <p className="account-loading" role="status">
          {t("profLoading")}
        </p>
      ) : result.ok ? (
        <ProfileForm lang={lang} profile={result.profile} />
      ) : (
        <div className="save-error" role="alert">
          <p>{t("profLoadError")}</p>
          <button type="button" className="btn sm light" onClick={retry}>
            {t("retry")}
          </button>
        </div>
      )}
    </div>
  );
}
