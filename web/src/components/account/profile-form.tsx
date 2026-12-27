"use client";

import { type FormEvent, useRef, useState } from "react";
import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { getAccount } from "@/lib/account/account";
import { queryToProfile, type SearchProfile } from "@/lib/account/search-profile";
import { LOW_ONLY_PARAM, LOW_ONLY_VALUE, parseQuery } from "@/lib/results";
import { CheckIcon } from "../icons";
import { CategoryField } from "../search/category-field";
import { AmountSelect, RegionSelect } from "../search/filter-selects";

type Status = "idle" | "no-category" | "saving" | "saved" | "failed";

export function ProfileForm({ lang, profile }: { lang: Lang; profile: SearchProfile | null }) {
  const t = translator(lang);
  const category = useRef<HTMLInputElement>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const editedSinceSubmit = useRef(false);
  const [status, setStatus] = useState<Status>("idle");
  const noCategory = status === "no-category";
  const saving = status === "saving";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    // The fields carry the search's own names, so its URL parser reads them.
    const fields = new URLSearchParams();
    for (const [name, value] of new FormData(event.currentTarget)) fields.set(name, String(value));
    const next = queryToProfile(parseQuery(fields));
    if (!next) {
      setStatus("no-category");
      category.current?.focus();
      return;
    }
    editedSinceSubmit.current = false;
    setStatus("saving");
    try {
      const result = await (await getAccount(lang)).saveProfile(next);
      // What was changed during the save is not saved yet, so it must not read as if it were.
      const done = editedSinceSubmit.current ? "idle" : "saved";
      setStatus(result.ok ? done : "failed");
    } catch {
      setStatus("failed");
    }
  }

  const edited = () => {
    editedSinceSubmit.current = true;
    setStatus((current) => (current === "saving" ? current : "idle"));
  };

  return (
    <form className="profile-form" onSubmit={submit} onChange={edited} noValidate>
      <section className="account-card" aria-labelledby="profile-search-title">
        <h2 id="profile-search-title">{t("profSearchTitle")}</h2>
        <p className="sub">{t("profSearchSub")}</p>
        <div className="field">
          <label htmlFor="profile-category">{t("profCategory")}</label>
          <CategoryField
            lang={lang}
            id="profile-category"
            inputRef={category}
            placeholder={t("fieldWhatPh")}
            defaultText=""
            defaultCategory={profile?.category ?? ""}
            onPick={edited}
            describedBy="profile-category-hint"
            invalid={noCategory}
          />
          <p id="profile-category-hint" className={noCategory ? "hint bad" : "hint"} aria-live="polite">
            {t(noCategory ? "profCategoryMissing" : "profCategoryHint")}
          </p>
        </div>
        <div className="field-pair">
          <div className="field">
            <label htmlFor="profile-region">{t("profRegion")}</label>
            <RegionSelect lang={lang} id="profile-region" defaultValue={profile?.region ?? ""} />
          </div>
          <div className="field">
            <label htmlFor="profile-amount">{t("profAmount")}</label>
            <AmountSelect lang={lang} id="profile-amount" defaultValue={profile?.amount ?? ""} />
          </div>
        </div>
        <label className="switch">
          <span>
            <b>{t("lowOnly")}</b>
            <small id="profile-low-hint">{t("profLowHint")}</small>
          </span>
          <input
            type="checkbox"
            role="switch"
            name={LOW_ONLY_PARAM}
            value={LOW_ONLY_VALUE}
            defaultChecked={profile?.lowOnly}
            aria-label={t("lowOnly")}
            aria-describedby="profile-low-hint"
          />
        </label>
      </section>

      {status === "failed" && (
        <div className="save-error" role="alert">
          <p>{t("profSaveError")}</p>
          {/* This button goes away as the save starts, so focus moves to the one that stays. */}
          <button type="submit" className="btn sm light" onClick={() => saveButton.current?.focus()}>
            {t("retry")}
          </button>
        </div>
      )}
      <div className="account-actions">
        <button
          ref={saveButton}
          type="submit"
          className="btn"
          aria-disabled={saving || undefined}
          aria-busy={saving || undefined}
        >
          {t(saving ? "profSaving" : "profSave")}
        </button>
        <p className="saved" role="status">
          {status === "saved" && (
            <>
              <CheckIcon />
              {t("profSaved")}
            </>
          )}
        </p>
      </div>
    </form>
  );
}
