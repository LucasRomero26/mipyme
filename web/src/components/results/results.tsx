"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { type FormEvent, type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { translator, type MessageKey } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { asksForMyOpportunities, countNew, opportunitiesPath } from "@/lib/account/my-opportunities";
import { signInPath } from "@/lib/account/return-to";
import { isProfileSearch, profileSearch } from "@/lib/account/search-profile";
import { formatDayMonth, formatInt, formatTime } from "@/lib/format";
import { type Competition, decodeEntityIndicators, ENTITY_INDICATORS_URL } from "@/lib/entity-indicators-file";
import { dayRelation, isStale, WEEKLY_STALE_AFTER_MS } from "@/lib/freshness";
import { suggestCategories } from "@/lib/categories";
import { rememberSearch } from "@/lib/last-search";
import type { Category } from "@/lib/categories-file";
import { decodeOpenProcesses, OPEN_PROCESSES_URL, type OpenProcessesFile } from "@/lib/open-processes-file";
import { decodePlannedPurchases, plannedPurchasesUrl, type PlannedPurchasesFile } from "@/lib/planned-purchases-file";
import {
  DEFAULT_QUERY,
  type ListedItem,
  matchResults,
  parseQuery,
  plannedWithCompetition,
  type Query,
  queryToSearch,
  type Sort,
  type Tab,
  processesWithCompetition,
} from "@/lib/results";
import { inTown, regionPlaces, townsOnMap } from "@/lib/results-map";
import { useNow } from "@/lib/use-now";
import { ProfileUnavailable } from "../account/profile-unavailable";
import { MapIcon, SearchIcon, WarnIcon } from "../icons";
import { ResultsMap } from "../map/results-map";
import { CategoryField } from "../search/category-field";
import { AmountSelect, amountLabel, RegionSelect } from "../search/filter-selects";
import { categoryLabel, useCategories } from "../search/use-categories";
import { countLabel, TAB_TEXT } from "./labels";
import { OpportunitiesGreeting, SaveSearchInvite } from "./my-opportunities";
import { ResultList, ResultsError, ResultsSkeleton } from "./result-list";
import { useDataFile } from "./use-data-file";
import { type MyProfile, useMyProfile } from "./use-my-profile";

const EMPTY_STATE_SUGGESTIONS = 3;
const SORTS: Sort[] = ["due", "value", "competition"];
const TABS: Tab[] = ["open", "planned"];

function sortLabel(tab: Tab, sort: Sort): MessageKey {
  const labels: Record<Sort, MessageKey> = { due: TAB_TEXT[tab].sortDue, value: "sortValue", competition: "sortComp" };
  return labels[sort];
}

const NO_FIGURES = new Map<string, Competition>();

const readOpenProcesses = (file: OpenProcessesFile) => ({ processes: decodeOpenProcesses(file), updatedAt: file.updatedAt });
const readPlannedPurchases = (file: PlannedPurchasesFile) => ({
  items: decodePlannedPurchases(file),
  updatedAt: file.updatedAt,
});

export function ResultsFromUrl({ lang }: { lang: Lang }) {
  const params = useSearchParams();
  const pathname = usePathname();
  const search = params.toString();
  const asked = useMemo(() => parseQuery(new URLSearchParams(search)), [search]);
  const { retry, ...mine } = useMyProfile(lang);
  const wantsMine = asksForMyOpportunities(params);
  // If the profile can't be read, the whole search is still useful under the error.
  const query = wantsMine && mine.status !== "error" ? null : asked;
  const profile = mine.status === "ready" ? mine.profile : null;

  useEffect(() => {
    if (!wantsMine) return;
    if (mine.status === "signed-out") location.replace(signInPath(lang, opportunitiesPath(lang)));
    if (mine.status !== "ready") return;
    window.history.replaceState(null, "", pathname + (profile ? profileSearch(profile) : ""));
  }, [wantsMine, mine.status, profile, pathname, lang]);

  useEffect(() => {
    if (!wantsMine) rememberSearch(search ? `?${search}` : "");
  }, [wantsMine, search]);

  return (
    <Results lang={lang} query={query} mine={mine} onRetryMine={wantsMine && mine.status === "error" ? retry : undefined} />
  );
}

type ResultsProps = {
  lang: Lang;
  // null while the prerendered page waits for the browser to read the URL, or for the profile the URL asks for.
  query: Query | null;
  // Missing in the prerendered page.
  mine?: MyProfile;
  // Given when the URL asks for the profile and it couldn't be read.
  onRetryMine?: () => void;
};

export function Results({ lang, query, mine, onRetryMine }: ResultsProps) {
  const t = translator(lang);
  const pathname = usePathname();
  const current = query ?? DEFAULT_QUERY;
  const tab = current.tab;
  // Planned purchases come one sector at a time, so that tab needs a category (ADR 0004).
  const sector = current.category.slice(0, 2);
  const needsCategory = tab === "planned" && !sector;
  // The downloads don't wait for the profile, so a signed-in search is as fast as any other.
  const inBrowser = mine !== undefined;
  const open = useDataFile(OPEN_PROCESSES_URL, readOpenProcesses, inBrowser);
  const planned = useDataFile(plannedPurchasesUrl(sector), readPlannedPurchases, inBrowser && !!sector);
  const indicators = useDataFile(ENTITY_INDICATORS_URL, decodeEntityIndicators, inBrowser);
  const now = useNow();
  const nowMs = now?.getTime();
  const [editing, setEditing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);

  const openData = open.status === "ready" ? open.data : null;
  const indicatorData = indicators.status === "ready" ? indicators.data : null;
  // Competition figures enrich the list but never hold it back: without them every entity shows too little data.
  const competitionMissing = indicators.status === "error" || (indicatorData !== null && !indicatorData.updatedAt);
  const figures = indicatorData?.entities ?? NO_FIGURES;
  const processes = useMemo(
    () => (openData && indicators.status !== "loading" ? processesWithCompetition(openData.processes, figures) : null),
    [openData, indicators.status, figures],
  );
  const plannedData = planned.status === "ready" ? planned.data : null;
  const plannedItems = useMemo(
    () => (plannedData && indicators.status !== "loading" ? plannedWithCompetition(plannedData.items, figures) : null),
    [plannedData, indicators.status, figures],
  );
  const foundOpen = useMemo(
    () => (processes && query && nowMs !== undefined ? matchResults(processes, query, new Date(nowMs)) : null),
    [processes, query, nowMs],
  );
  const foundPlanned = useMemo(
    () => (plannedItems && query && nowMs !== undefined ? matchResults(plannedItems, query, new Date(nowMs)) : null),
    [plannedItems, query, nowMs],
  );
  const found: ListedItem[] | null = tab === "open" ? foundOpen : foundPlanned;
  const shownFile = tab === "open" ? open : planned;

  const searchKey = queryToSearch(current);
  // A chosen town belongs to one search: a new search starts with the whole region again.
  const [townChoice, setTownChoice] = useState<{ search: string; key: string | null }>({ search: "", key: null });
  // A hovered card lights its town on the map; only a hovered town lights its cards, or one card would light its
  // neighbours from the same town.
  const [hover, setHover] = useState<{ town: string | null; from: "list" | "map" }>({ town: null, from: "list" });
  const hoveredTown = hover.town;
  const hoverFrom = (from: "list" | "map") => (town: string | null) =>
    setHover((h) => (h.town === town && h.from === from ? h : { town, from }));
  const [showMap, setShowMap] = useState(false);
  const split = useRef<HTMLDivElement>(null);
  const towns = indicatorData?.towns;
  const mapTowns = useMemo(() => (found && towns ? townsOnMap(found, towns) : []), [found, towns]);
  const placesToFit = useMemo(() => regionPlaces(towns ?? [], current.region), [towns, current.region]);
  const nationalCount = useMemo(() => found?.filter((p) => p.entity.national).length ?? 0, [found]);
  const chosenTown = mapTowns.find((t) => townChoice.search === searchKey && t.key === townChoice.key) ?? null;
  const listed = useMemo(() => (found && chosenTown ? inTown(found, chosenTown.key) : found), [found, chosenTown]);
  const chooseTown = (key: string | null) => setTownChoice({ search: searchKey, key });
  // The chip's list is replaced, so focus moves to the first result rather than being lost.
  const clearTown = () => {
    chooseTown(null);
    requestAnimationFrame(() => split.current?.querySelector<HTMLElement>(".res")?.focus({ preventScroll: true }));
  };

  const switchView = (map: boolean) => {
    setShowMap(map);
    requestAnimationFrame(() => split.current?.scrollIntoView({ block: "start" }));
  };

  // The catalogue names the chosen category and, when the typed words match no process name in any region or amount
  // (English words, say), opens the only category they suggest or offers the several there are.
  const wordsFoundNothing = useMemo(
    () =>
      current.tab === "open" &&
      foundOpen?.length === 0 &&
      current.q !== "" &&
      !!processes &&
      nowMs !== undefined &&
      matchResults(processes, { ...current, region: "", amount: "", lowOnly: false }, new Date(nowMs)).length === 0,
    [foundOpen, current, processes, nowMs],
  );
  const { categories, index } = useCategories(current.category !== "" || wordsFoundNothing);
  const chosenLabel = current.category ? categoryLabel(current.category, categories, lang) : "";
  const suggestions = useMemo(
    () => (wordsFoundNothing && index ? suggestCategories(index, current.q, EMPTY_STATE_SUGGESTIONS) : []),
    [wordsFoundNothing, index, current.q],
  );
  const onlyCategory = suggestions.length === 1 ? suggestions[0].code : null;
  const busy =
    query === null ||
    !now ||
    onlyCategory !== null ||
    indicators.status === "loading" ||
    (!needsCategory && shownFile.status === "loading");

  useEffect(() => {
    if (editing) input.current?.focus();
  }, [editing]);

  // Next.js keeps useSearchParams in step with the History API, so the URL stays the only state.
  const navigate = (next: Query, mode: "push" | "replace") => {
    window.history[mode === "push" ? "pushState" : "replaceState"](null, "", `${pathname}${queryToSearch(next)}`);
  };

  // Replaces the entry, so going back leaves the search instead of landing here again.
  useEffect(() => {
    if (onlyCategory) navigate({ ...current, q: "", category: onlyCategory }, "replace");
  });

  const search = (form: HTMLFormElement, category?: Category) => {
    const fields = new URLSearchParams();
    for (const [name, value] of new FormData(form)) fields.set(name, String(value));
    const chosen = category ? { q: "", category: category.code } : {};
    navigate({ ...parseQuery(fields), ...chosen, lowOnly: current.lowOnly, sort: current.sort, tab: current.tab }, "push");
    setEditing(false);
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    search(event.currentTarget);
  };

  const pickCategory = (category: Category) => {
    if (form.current) search(form.current, category);
  };

  const noProfile = mine?.status === "ready" && !mine.profile;
  const isMine = mine?.status === "ready" && !!mine.profile && isProfileSearch(current, mine.profile);
  const region = current.region || t("allCountry");
  const summaryDetail = [region, current.amount && amountLabel(current.amount, lang)].filter(Boolean).join(" · ");
  const count = found ? countLabel(tab, found.length, lang) : "";
  // Each tab dates its own file: the open processes, or the chosen sector's planned purchases.
  const updatedAt = tab === "open" || needsCategory ? openData?.updatedAt : plannedData?.updatedAt;

  const tabCount = (kind: Tab) => {
    const list = kind === "open" ? foundOpen : foundPlanned;
    return list ? formatInt(list.length, lang) : "–";
  };
  const switchTab = (next: Tab, mode: "push" | "replace" = "push") => {
    if (next === tab) return;
    setHover({ town: null, from: "list" });
    navigate({ ...current, tab: next }, mode);
  };
  // The tabs pattern: arrow keys, Home and End move between tabs and show the one reached. Moving through the tabs
  // with the keyboard replaces the history entry rather than adding one per key.
  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const at = TABS.indexOf(tab);
    const moves: Record<string, number> = {
      ArrowRight: (at + 1) % TABS.length,
      ArrowLeft: (at - 1 + TABS.length) % TABS.length,
      Home: 0,
      End: TABS.length - 1,
    };
    if (!(event.key in moves)) return;
    event.preventDefault();
    const next = TABS[moves[event.key]];
    switchTab(next, "replace");
    document.getElementById(`tab-${next}`)?.focus();
  };
  const pickFirst = () => {
    setEditing(true);
    input.current?.focus();
  };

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
              <RegionSelect lang={lang} id="r" defaultValue={current.region} />
            </div>
            <div className="field">
              <label htmlFor="a">{t("fieldAmount")}</label>
              <AmountSelect lang={lang} id="a" defaultValue={current.amount} />
            </div>
            <button className="btn" type="submit">
              {t("searchBtn")}
            </button>
          </form>
          {updatedAt && now && (
            <Freshness
              lang={lang}
              updatedAt={updatedAt}
              competitionUpdatedAt={indicatorData?.updatedAt ?? null}
              competitionMissing={competitionMissing}
              now={now}
            />
          )}
        </div>
      </section>

      <div className="wrap">
        {onRetryMine && <ProfileUnavailable lang={lang} onRetry={onRetryMine} />}
        {query && isMine && (
          <OpportunitiesGreeting
            lang={lang}
            query={current}
            categoryLabel={chosenLabel}
            newCount={foundOpen && now ? countNew(foundOpen, now) : null}
          />
        )}
        {query && noProfile && <SaveSearchInvite lang={lang} query={current} />}
        <div className="toolbar">
          <div className="tabs" role="tablist" aria-label={t("resultKinds")} onKeyDown={onTabKey}>
            {TABS.map((kind) => (
              <button
                key={kind}
                type="button"
                role="tab"
                id={`tab-${kind}`}
                aria-selected={kind === tab}
                aria-controls="results-panel"
                tabIndex={kind === tab ? 0 : -1}
                onClick={() => switchTab(kind)}
              >
                <span>{t(TAB_TEXT[kind].tab)}</span>
                <b className="num">{tabCount(kind)}</b>
              </button>
            ))}
          </div>
          <button
            type="button"
            className="toggle"
            aria-pressed={current.lowOnly}
            onClick={() => navigate({ ...current, lowOnly: !current.lowOnly }, "replace")}
          >
            <i aria-hidden="true" />
            <span>{t("lowOnly")}</span>
          </button>
          <label className="sort">
            <span>{t("sortBy")}</span>
            <select value={current.sort} onChange={(e) => navigate({ ...current, sort: e.target.value as Sort }, "replace")}>
              {SORTS.map((s) => (
                <option key={s} value={s}>
                  {t(sortLabel(tab, s))}
                </option>
              ))}
            </select>
          </label>
        </div>

        <p className="visually-hidden" role="status">
          {needsCategory ? t("pickCategoryTitle") : busy ? t("loadingResults") : count}
        </p>
        <div ref={split} className={showMap ? "split show-map" : "split"}>
          <div id="results-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="list-col">
            {needsCategory ? (
              <div className="state">
                <div className="mark">
                  <SearchIcon />
                </div>
                <h2>{t("pickCategoryTitle")}</h2>
                <p>{t("pickCategoryText")}</p>
                <div className="row">
                  <button className="btn" type="button" onClick={pickFirst}>
                    {t("pickCategoryBtn")}
                  </button>
                </div>
              </div>
            ) : busy ? (
              <ResultsSkeleton />
            ) : listed && now ? (
              <ResultList
                key={`${searchKey}|${chosenTown?.key ?? ""}`}
                lang={lang}
                query={current}
                items={listed}
                now={now}
                onSearchCountry={() => navigate({ ...current, region: "" }, "push")}
                onClearFilters={() => navigate({ ...current, amount: "", lowOnly: false }, "push")}
                categoryLabel={chosenLabel}
                suggestions={suggestions}
                onPickCategory={pickCategory}
                town={chosenTown?.name ?? null}
                onClearTown={clearTown}
                highlightedTown={hover.from === "map" ? hoveredTown : null}
                onHoverTown={hoverFrom("list")}
              />
            ) : (
              <ResultsError lang={lang} kind={tab} onRetry={shownFile.retry} />
            )}
          </div>
          <ResultsMap
            lang={lang}
            kind={tab}
            towns={busy ? [] : mapTowns}
            regionPlaces={placesToFit}
            region={current.region}
            busy={busy}
            now={now}
            selected={chosenTown?.key ?? null}
            onSelect={chooseTown}
            highlighted={hoveredTown}
            onHover={hoverFrom("map")}
            townsMissing={competitionMissing}
            nationalCount={nationalCount}
            onShowList={showMap ? () => switchView(false) : undefined}
          />
        </div>
        <div className="view-toggle-bar">
          <button type="button" className="btn view-toggle" onClick={() => switchView(!showMap)}>
            <MapIcon />
            <span>{t(showMap ? "viewList" : "viewMap")}</span>
          </button>
        </div>
      </div>
    </>
  );
}

type FreshnessProps = {
  lang: Lang;
  updatedAt: string;
  competitionUpdatedAt: string | null;
  competitionMissing: boolean;
  now: Date;
};

function Freshness({ lang, updatedAt, competitionUpdatedAt, competitionMissing, now }: FreshnessProps) {
  const t = translator(lang);
  const at = new Date(updatedAt);
  const time = formatTime(at, lang);
  const relation = dayRelation(at, now);
  const stale = isStale(at, now);
  const competitionStale = !!competitionUpdatedAt && isStale(new Date(competitionUpdatedAt), now, WEEKLY_STALE_AFTER_MS);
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
      {(competitionStale || competitionMissing) && (
        <p className="stale" role="status">
          <WarnIcon />
          <span>{t(competitionMissing ? "missingCompetition" : "staleCompetition")}</span>
        </p>
      )}
    </>
  );
}
