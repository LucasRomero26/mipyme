"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { readProfile, signOut } from "@/lib/account/account";
import { isAccountDeleted, profileSignInPath } from "@/lib/account/return-to";
import type { SearchProfile } from "@/lib/account/search-profile";
import type { Category } from "@/lib/categories-file";
import { parseQuery, type Query } from "@/lib/results";
import { localePath } from "@/lib/routes";
import { RichText } from "../rich-text";
import { loadCatalogue } from "../search/use-categories";
import { DeleteAccount } from "./delete-account";
import { ProfileForm } from "./profile-form";
import { ProfileUnavailable } from "./profile-unavailable";
import { useAccountState } from "./use-account-state";

export function ProfileView({ lang }: { lang: Lang }) {
  const t = translator(lang);
  const [attempt, setAttempt] = useState(0);
  const state = useAccountState(lang, attempt);

  // Only read once the browser knows whether anyone is signed in, so never while prerendering.
  const deleted = state.status === "signed-out" && isAccountDeleted(new URLSearchParams(location.search));

  // A signed-out visit goes to sign in and comes back.
  useEffect(() => {
    if (state.status !== "signed-out" || deleted) return;
    location.replace(profileSignInPath(lang, new URLSearchParams(location.search)));
  }, [state.status, deleted, lang]);

  if (deleted) {
    return (
      <>
        <h1>{t("delDoneTitle")}</h1>
        <p className="lead">{t("delDoneText")}</p>
        <div className="account-actions">
          <Link className="btn" href={localePath(lang, "/buscar")}>
            {t("delDoneSearch")}
          </Link>
        </div>
      </>
    );
  }

  if (state.status === "unavailable") {
    return (
      <>
        <h1>{t("profTitle")}</h1>
        <ProfileUnavailable lang={lang} onRetry={() => setAttempt((n) => n + 1)} />
      </>
    );
  }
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
      <SavedProfile lang={lang} email={state.user.email} />
      <section className="account-card" aria-labelledby="account-title">
        <h2 id="account-title">{t("profAccountTitle")}</h2>
        <p className="sub">
          <RichText template={t("profSignedInAs")} values={{ email: <b>{state.user.email}</b> }} /> {t("profAccountSub")}
        </p>
        <div className="account-actions">
          <button type="button" className="btn sm light" onClick={() => signOut(lang)}>
            {t("accSignOut")}
          </button>
          <DeleteAccount lang={lang} />
        </div>
      </section>
    </>
  );
}

type Loaded =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; profile: SearchProfile | null; draft: Query };

function SavedProfile({ lang, email }: { lang: Lang; email: string }) {
  const t = translator(lang);
  const [loaded, setLoaded] = useState<Loaded>({ status: "loading" });
  const section = useRef<HTMLDivElement>(null);

  // The form can't do without the categories, since a profile is saved only with one from the list.
  const load = useCallback(
    () =>
      Promise.all([readProfile(lang), loadCatalogue()]).then(
        ([result, { categories }]) => {
          if (!result.ok) return setLoaded({ status: "error" });
          setLoaded({ status: "ready", profile: result.profile, draft: readDraft(categories) });
        },
        () => setLoaded({ status: "error" }),
      ),
    [lang],
  );

  useEffect(() => {
    load();
  }, [load]);

  const retry = () => {
    section.current?.focus();
    setLoaded({ status: "loading" });
    load();
  };

  return (
    <div ref={section} className="saved-profile" tabIndex={-1}>
      {loaded.status === "loading" ? (
        <p className="account-loading" role="status">
          {t("profLoading")}
        </p>
      ) : loaded.status === "ready" ? (
        <ProfileForm lang={lang} email={email} profile={loaded.profile} draft={loaded.draft} />
      ) : (
        <ProfileUnavailable lang={lang} onRetry={retry} />
      )}
    </div>
  );
}

// The search in the page's address. A category that is not in the list is dropped: a profile with it would never
// match anything.
function readDraft(categories: Category[]): Query {
  const draft = parseQuery(new URLSearchParams(location.search));
  return categories.some((c) => c.code === draft.category) ? draft : { ...draft, category: "" };
}
