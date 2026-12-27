"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { readProfile, signOut } from "@/lib/account/account";
import { profileSignInPath } from "@/lib/account/return-to";
import type { SearchProfile } from "@/lib/account/search-profile";
import type { Category } from "@/lib/categories-file";
import { parseQuery, type Query } from "@/lib/results";
import { RichText } from "../rich-text";
import { loadCatalogue } from "../search/use-categories";
import { ProfileForm } from "./profile-form";
import { ProfileUnavailable } from "./profile-unavailable";
import { useAccountState } from "./use-account-state";

export function ProfileView({ lang }: { lang: Lang }) {
  const t = translator(lang);
  const [attempt, setAttempt] = useState(0);
  const state = useAccountState(lang, attempt);

  // A signed-out visit goes to sign in and comes back.
  useEffect(() => {
    if (state.status !== "signed-out") return;
    location.replace(profileSignInPath(lang, new URLSearchParams(location.search)));
  }, [state.status, lang]);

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

type Loaded =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; profile: SearchProfile | null; draft: Query };

function SavedProfile({ lang }: { lang: Lang }) {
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
        <ProfileForm lang={lang} profile={loaded.profile} draft={loaded.draft} />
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
