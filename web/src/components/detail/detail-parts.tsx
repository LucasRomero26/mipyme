"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type MouseEvent, useEffect, useSyncExternalStore } from "react";
import { translator, type Translate } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { lastSearch, openedFromResults } from "@/lib/last-search";
import { localePath } from "@/lib/routes";
import { CloudIcon, LinkIcon, SearchIcon } from "../icons";

const subscribeToNothing = () => () => {};

export function DetailError({ t, onRetry }: { t: Translate; onRetry: () => void }) {
  return (
    <div className="wrap">
      <div className="state err">
        <div className="mark">
          <CloudIcon />
        </div>
        <h1>{t("detailErrTitle")}</h1>
        <p>{t("detailErrText")}</p>
        <div className="row">
          <button className="btn" type="button" onClick={onRetry}>
            {t("retry")}
          </button>
        </div>
      </div>
    </div>
  );
}

export function DetailNotFound({ lang, title, text }: { lang: Lang; title: string; text: string }) {
  const t = translator(lang);
  return (
    <div className="wrap">
      <div className="state">
        <div className="mark">
          <SearchIcon />
        </div>
        <h1>{title}</h1>
        <p>{text}</p>
        <div className="row">
          <Link className="btn" href={localePath(lang, "/buscar")}>
            {t("detailBackSearch")}
          </Link>
        </div>
      </div>
    </div>
  );
}

// Back to the results with the search intact. Going back through the browser's history also keeps their scroll
// position, when the page was opened from them.
export function useBackLink(lang: Lang, path: string) {
  const router = useRouter();
  // Read from session storage, so the server and the first paint link to a fresh search.
  const search = useSyncExternalStore(subscribeToNothing, lastSearch, () => "");
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!openedFromResults(path)) return;
    event.preventDefault();
    router.back();
  };
  return { href: localePath(lang, `/buscar${search}`), onClick };
}

export function ShareButton({ t, compact, onShare }: { t: Translate; compact: boolean; onShare: () => void }) {
  return compact ? (
    <button className="btn light icon" type="button" onClick={onShare} aria-label={t("shareLink")} title={t("shareLink")}>
      <LinkIcon />
    </button>
  ) : (
    <button className="btn light" type="button" onClick={onShare}>
      <LinkIcon />
      {t("shareLink")}
    </button>
  );
}

export function DetailSkeleton({ t }: { t: Translate }) {
  return (
    <>
      <p className="visually-hidden" role="status">
        {t("detailLoading")}
      </p>
      <div aria-hidden="true">
        <section className="head">
          <div className="wrap skel">
            <i style={{ width: 140 }} />
            <i style={{ width: "70%", height: 30 }} />
            <i style={{ width: "40%" }} />
            <i style={{ height: 84, borderRadius: 20 }} />
          </div>
        </section>
        <div className="wrap layout">
          <div className="col">
            <div className="card skel">
              <i style={{ width: "40%", height: 20 }} />
              <i />
              <i style={{ width: "80%" }} />
            </div>
          </div>
          <div className="col">
            <div className="card skel">
              <i style={{ width: "50%", height: 20 }} />
              <i />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

// The page title names the item once it is known.
export function useDocumentTitle(lang: Lang, title: string | null) {
  useEffect(() => {
    if (title) document.title = `${title} · ${translator(lang)("brand")}`;
  }, [title, lang]);
}
