"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { translator, type MessageKey } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { DEPARTMENTS } from "@/lib/departments";
import { formatCop, formatDayMonth, formatInt, formatTime } from "@/lib/format";
import { dayRelation, isStale } from "@/lib/freshness";
import { suggestCategories } from "@/lib/categories";
import type { Category } from "@/lib/categories-file";
import { type Amount, AMOUNTS, DEFAULT_QUERY, matchProcesses, parseQuery, type Query, queryToSearch, type Sort } from "@/lib/results";
import { useNow } from "@/lib/use-now";
import { SearchIcon, WarnIcon } from "../icons";
import { CategoryField } from "../search/category-field";
import { categoryLabel, useCategories } from "../search/use-categories";
import { ResultList, ResultsError, ResultsSkeleton } from "./result-list";
import { useOpenProcesses } from "./use-open-processes";

const AMOUNT_OPTIONS: Amount[] = ["", "s", "m", "l"];
const EMPTY_STATE_SUGGESTIONS = 3;
const SORT_LABELS: Record<Sort, MessageKey> = { due: "sortDue", value: "sortValue" };

export function ResultsFromUrl({ lang }: { lang: Lang }) {
  const params = useSearchParams();
  const search = params.toString();
  const query = useMemo(() => parseQuery(new URLSearchParams(search)), [search]);
  return <Results lang={lang} query={query} />;
}

// query is null while the prerendered page waits for the browser to read the URL.
export function Results({ lang, query }: { lang: Lang; query: Query | null }) {
  const t = translator(lang);
  const pathname = usePathname();
  const data = useOpenProcesses(query !== null);
  const now = useNow();
  const nowMs = now?.getTime();
  const [editing, setEditing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const current = query ?? DEFAULT_QUERY;

  const processes = data.status === "ready" ? data.processes : null;
  const found = useMemo(
    () => (processes && query && nowMs !== undefined ? matchProcesses(processes, query, new Date(nowMs)) : null),
    [processes, query, nowMs],
  );
  const busy = query === null || data.status === "loading" || !now;

  // The catalogue names the chosen category and, when the typed words match no process name in any region or amount
  // (English words, say), offers categories instead.
  const wordsFoundNothing = useMemo(
    () =>
      found?.length === 0 &&
      current.q !== "" &&
      !!processes &&
      nowMs !== undefined &&
      matchProcesses(processes, { ...current, region: "", amount: "" }, new Date(nowMs)).length === 0,
    [found, current, processes, nowMs],
  );
  const { categories, index } = useCategories(current.category !== "" || wordsFoundNothing);
  const chosenLabel = current.category ? categoryLabel(current.category, categories, lang) : "";
  const suggestions = useMemo(
    () => (wordsFoundNothing && index ? suggestCategories(index, current.q, EMPTY_STATE_SUGGESTIONS) : []),
    [wordsFoundNothing, index, current.q],
  );

  useEffect(() => {
    if (editing) input.current?.focus();
  }, [editing]);

  // Next.js keeps useSearchParams in step with the History API, so the URL stays the only state.
  const navigate = (next: Query, mode: "push" | "replace") => {
    window.history[mode === "push" ? "pushState" : "replaceState"](null, "", `${pathname}${queryToSearch(next)}`);
  };

  const search = (form: HTMLFormElement, category?: Category) => {
    const fields = new URLSearchParams();
    for (const [name, value] of new FormData(form)) fields.set(name, String(value));
    const chosen = category ? { q: "", category: category.code } : {};
    navigate({ ...parseQuery(fields), ...chosen, sort: current.sort }, "push");
    setEditing(false);
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    search(event.currentTarget);
  };

  const pickCategory = (category: Category) => {
    if (form.current) search(form.current, category);
  };

  const region = current.region || t("allCountry");
  const summaryDetail = [region, current.amount && amountLabel(current.amount, lang)].filter(Boolean).join(" · ");
  const count = found ? (found.length === 1 ? t("resultCountOne") : t("resultCount", { n: formatInt(found.length, lang) })) : "";

  return (
    <>
      <section className={editing ? "finder editing" : "finder"}>
        <div className="wrap">
          <button type="button" className="summary" aria-controls="search-form" aria-expanded={editing} onClick={() => setEditing(true)}>
            <SearchIcon />
            <span className="s-txt">
              <b>{chosenLabel || current.q || t("allSectors")}</b>
              <small>{summaryDetail}</small>
            </span>
            <span className="s-edit">{t("editSearch")}</span>
          </button>
          <form ref={form} id="search-form" key={queryToSearch(current)} className="search" role="search" action={pathname} method="get" onSubmit={submit}>
            <div className="field">
              <label htmlFor="q">{t("fieldWhat")}</label>
              <CategoryField
                lang={lang}
                id="q"
                inputRef={input}
                placeholder={t("fieldWhatPh")}
                defaultText={current.q}
                defaultCategory={current.category}
                onPick={pickCategory}
              />
            </div>
            <div className="field">
              <label htmlFor="r">{t("fieldWhere")}</label>
              <select id="r" name="r" defaultValue={current.region}>
                <option value="">{t("allCountry")}</option>
                {DEPARTMENTS.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="a">{t("fieldAmount")}</label>
              <select id="a" name="a" defaultValue={current.amount}>
                {AMOUNT_OPTIONS.map((a) => (
                  <option key={a} value={a}>
                    {amountLabel(a, lang)}
                  </option>
                ))}
              </select>
            </div>
            <button className="btn" type="submit">
              {t("searchBtn")}
            </button>
          </form>
          {data.status === "ready" && data.updatedAt && now && <Freshness lang={lang} updatedAt={data.updatedAt} now={now} />}
        </div>
      </section>

      <div className="wrap">
        <div className="toolbar">
          <div className="tabs" role="tablist" aria-label={t("resultKinds")}>
            <button type="button" role="tab" id="tab-open" aria-selected="true" aria-controls="panel-open">
              <span>{t("tabOpen")}</span>
              <b className="num">{found ? formatInt(found.length, lang) : "–"}</b>
            </button>
          </div>
          <label className="sort">
            <span>{t("sortBy")}</span>
            <select value={current.sort} onChange={(e) => navigate({ ...current, sort: e.target.value as Sort }, "replace")}>
              {(Object.keys(SORT_LABELS) as Sort[]).map((s) => (
                <option key={s} value={s}>
                  {t(SORT_LABELS[s])}
                </option>
              ))}
            </select>
          </label>
        </div>

        <p className="visually-hidden" role="status">
          {busy ? t("loadingResults") : count}
        </p>
        <div id="panel-open" role="tabpanel" aria-labelledby="tab-open" className="list-col">
          {busy ? (
            <ResultsSkeleton />
          ) : found && now ? (
            <ResultList
              key={queryToSearch(current)}
              lang={lang}
              query={current}
              items={found}
              now={now}
              onSearchCountry={() => navigate({ ...current, region: "" }, "push")}
              onClearFilters={() => navigate({ ...current, amount: "" }, "push")}
              categoryLabel={chosenLabel}
              suggestions={suggestions}
              onPickCategory={pickCategory}
            />
          ) : (
            <ResultsError lang={lang} onRetry={data.retry} />
          )}
        </div>
      </div>
    </>
  );
}

function amountLabel(amount: Amount, lang: Lang): string {
  const t = translator(lang);
  if (!amount) return t("amtAny");
  const [low, high] = AMOUNTS[amount].map((v) => (Number.isFinite(v) ? formatCop(v, lang) : ""));
  if (amount === "s") return t("amtUpTo", { v: high });
  if (amount === "l") return t("amtOver", { v: low });
  return t("amtBetween", { a: low, b: high });
}

function Freshness({ lang, updatedAt, now }: { lang: Lang; updatedAt: string; now: Date }) {
  const t = translator(lang);
  const at = new Date(updatedAt);
  const time = formatTime(at, lang);
  const relation = dayRelation(at, now);
  const stale = isStale(at, now);
  const label =
    relation === "today"
      ? t("updatedToday", { t: time })
      : relation === "yesterday"
        ? t("updatedYesterday", { t: time })
        : t("updatedOn", { d: formatDayMonth(at, lang), t: time });

  return (
    <>
      <div className="meta">
        <time className={stale ? "fresh old" : "fresh"} dateTime={updatedAt}>
          {label}
        </time>
      </div>
      {stale && (
        <p className="stale" role="status">
          <WarnIcon />
          <span>{t("staleResults")}</span>
        </p>
      )}
    </>
  );
}
