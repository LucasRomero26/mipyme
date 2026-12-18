"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type MouseEvent, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { translator, type Translate } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { formatDayMonth, formatTime } from "@/lib/format";
import { dayRelation } from "@/lib/freshness";
import { lastSearch, openedFromResults } from "@/lib/last-search";
import { localePath } from "@/lib/routes";
import { CloudIcon, LinkIcon, SearchIcon } from "../icons";

const MESSAGE_MS = 5000;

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

export function Freshness({ lang, updatedAt, now, stale }: { lang: Lang; updatedAt: string; now: Date; stale: boolean }) {
  const t = translator(lang);
  const at = new Date(updatedAt);
  const time = formatTime(at, lang);
  const relation = dayRelation(at, now);
  const label =
    relation === "today"
      ? t("updatedToday", { t: time })
      : relation === "yesterday"
        ? t("updatedYesterday", { t: time })
        : t("updatedOn", { d: formatDayMonth(at, lang), t: time });
  return (
    <p className={stale ? "fresh old" : "fresh"}>
      <time dateTime={updatedAt}>{label}</time>
    </p>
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

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

// One short message at a time. VoiceOver skips a message identical to the last one, so a repeat gets an invisible
// no-break space.
export function useMessage() {
  const [text, setText] = useState("");
  const last = useRef("");
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const show = (next: string) => {
    const announced = next === last.current ? `${next}\u00A0` : next;
    last.current = announced;
    window.clearTimeout(timer.current);
    setText(announced);
    timer.current = window.setTimeout(() => setText(""), MESSAGE_MS);
  };
  return { text, show };
}

// Always in the page, so screen readers announce what is written into it.
export function Toast({ text }: { text: string }) {
  return (
    <p className={text ? "toast on" : "toast"} role="status">
      {text}
    </p>
  );
}

// The page title names the item once it is known.
export function useDocumentTitle(lang: Lang, title: string | null) {
  useEffect(() => {
    if (title) document.title = `${title} · ${translator(lang)("brand")}`;
  }, [title, lang]);
}
