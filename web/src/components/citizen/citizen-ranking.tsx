"use client";

import Link from "next/link";
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { translator, type Translate } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { type Figures, type RankingTab, shareColor } from "@/lib/citizen";
import type { CitizenData } from "@/lib/citizen-file";
import {
  CITIZEN_YEARS,
  isPatternToReview,
  RANKING_SORTS,
  rankingCsv,
  type RankingRow,
  type RankingSort,
  rankingRows,
  searchRows,
  sortRows,
} from "@/lib/citizen-ranking";
import { cssVars } from "@/lib/css-vars";
import { formatInt, formatPercent } from "@/lib/format";
import { METHODS, type Method } from "@/lib/open-processes-file";
import { DEFAULT_QUERY, queryToSearch } from "@/lib/results";
import { localePath } from "@/lib/routes";
import { normalize } from "@/lib/text";
import { ChevronIcon, DownloadIcon, SearchIcon, WarnIcon } from "../icons";
import { METHOD_LABELS } from "../results/labels";
import { barWidth, comparisonText, contractsText, medianText } from "./figure-text";

const PAGE_SIZE = 12;
const HIGHLIGHT_MS = 1600;
const TABS: RankingTab[] = ["towns", "entities"];
const TAB_TEXT: Record<RankingTab, "citTabTowns" | "citTabEntities"> = {
  towns: "citTabTowns",
  entities: "citTabEntities",
};
const SORT_TEXT = { share: "citSortShare", contracts: "citSortContracts", name: "citSortName" } as const;

// A town bubble asks for its row; the counter tells repeated taps on the same town apart.
export type TownRequest = { townIndex: number; seq: number };

type Props = {
  lang: Lang;
  data: CitizenData | null;
  failed: boolean;
  department: string;
  method: Method | "";
  tab: RankingTab;
  country: Figures | null;
  townRequest: TownRequest | null;
  onTab: (tab: RankingTab, mode: "push" | "replace") => void;
  onRetry: () => void;
  onClearFilters: () => void;
};

export function CitizenRanking(props: Props) {
  const { lang, data, failed, department, method, tab, country, townRequest, onTab, onRetry, onClearFilters } = props;
  const t = translator(lang);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<RankingSort>("share");
  const [shown, setShown] = useState(PAGE_SIZE);
  const [open, setOpen] = useState<string | null>(null);
  // The seq tells a second tap on the same town apart, so it scrolls to the row again.
  const [highlighted, setHighlighted] = useState<{ key: string; seq: number } | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const firstAdded = useRef<number | null>(null);

  const all = useMemo(() => (data ? rankingRows(data, tab, department, method) : []), [data, tab, department, method]);
  const rows = useMemo(() => sortRows(searchRows(all, search), sort, lang), [all, search, sort, lang]);

  // A different table (tab, filters, search, sort, or the data arriving) starts from its first page, closed.
  const tableIdentity = (text: string) => `${tab}|${department}|${method}|${text}|${sort}|${data ? "ready" : ""}`;
  const [currentTable, setCurrentTable] = useState(tableIdentity(search));
  if (currentTable !== tableIdentity(search)) {
    setCurrentTable(tableIdentity(search));
    setShown(PAGE_SIZE);
    setOpen(null);
  }

  // A tapped town (the map switches to the towns tab first) opens its row, with the search cleared. Starting from the
  // request already handed in means a remounted ranking does not reopen an old tap.
  const [handledSeq, setHandledSeq] = useState(townRequest?.seq ?? 0);
  if (townRequest && townRequest.seq !== handledSeq && data && tab === "towns") {
    setHandledSeq(townRequest.seq);
    const ordered = sortRows(all, sort, lang);
    const at = ordered.findIndex((row) => row.townIndex === townRequest.townIndex);
    setSearch("");
    setCurrentTable(tableIdentity(""));
    if (at >= 0) {
      setShown(Math.ceil((at + 1) / PAGE_SIZE) * PAGE_SIZE);
      setOpen(ordered[at].key);
      setHighlighted({ key: ordered[at].key, seq: townRequest.seq });
    }
  }

  useEffect(() => {
    if (!highlighted) return;
    const row = list.current?.querySelector<HTMLElement>(`[data-key="${highlighted.key}"]`);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    row?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    row?.querySelector<HTMLButtonElement>(".row-h")?.focus({ preventScroll: true });
    const timer = setTimeout(() => setHighlighted(null), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [highlighted]);

  // Keyboard and screen reader users continue from the first added row; the page itself does not move.
  useEffect(() => {
    if (firstAdded.current === null) return;
    list.current?.querySelectorAll<HTMLElement>(".row-h")[firstAdded.current]?.focus({ preventScroll: true });
    firstAdded.current = null;
  }, [shown]);

  // The tabs pattern, as in the search results: moving with the keyboard replaces the history entry.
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
    onTab(next, "replace");
    document.getElementById(`rank-tab-${next}`)?.focus();
  };

  const download = () => {
    const csv = rankingCsv(rows, {
      head: t("citCsvHead"),
      town: t("citCsvTown"),
      entity: t("citCsvEntity"),
      nationalEntity: t("citCsvNationalEntity"),
      yes: t("citCsvYes"),
      no: t("citCsvNo"),
    });
    const slug = (text: string) =>
      normalize(text)
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    link.download = `${t("citCsvFile")}-${slug(department || t("citCsvCountry"))}-${slug(t(TAB_TEXT[tab]))}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };

  const body = () => {
    if (failed) {
      return (
        <div className="empty">
          <b>{t("citErrTitle")}</b>
          {t("citErrText")}
          <button className="btn" type="button" onClick={onRetry}>
            {t("retry")}
          </button>
        </div>
      );
    }
    if (!data) {
      return (
        <div className="skel rank-skel" aria-hidden="true">
          {Array.from({ length: 8 }, (_, k) => (
            <i key={k} />
          ))}
        </div>
      );
    }
    if (!rows.length && search.trim()) {
      return (
        <div className="empty" role="status">
          <b>{t("citEmptyFind", { q: search.trim() })}</b>
          {t("citEmptyFindHint")}
          <button className="btn light" type="button" onClick={() => setSearch("")}>
            {t("citClearFind")}
          </button>
        </div>
      );
    }
    if (!rows.length) {
      return (
        <div className="empty">
          <b>{t("citEmptyTitle")}</b>
          {t("citEmptyText")}
          <button className="btn light" type="button" onClick={onClearFilters}>
            {t("citClearFilters")}
          </button>
        </div>
      );
    }
    const page = rows.slice(0, shown);
    return (
      <>
        <ul className="rows" ref={list}>
          {page.map((row, k) => (
            <Row
              key={row.key}
              lang={lang}
              t={t}
              row={row}
              order={k % PAGE_SIZE}
              open={open === row.key}
              highlighted={highlighted?.key === row.key}
              country={country}
              method={method}
              onToggle={() => setOpen(open === row.key ? null : row.key)}
            />
          ))}
        </ul>
        <div className="list-foot">
          <span role="status">
            {t("shownOf", { a: formatInt(page.length, lang), b: formatInt(rows.length, lang) })}
          </span>
          {rows.length > page.length && (
            <button
              className="btn light sm more"
              type="button"
              onClick={() => {
                firstAdded.current = shown;
                setShown(shown + PAGE_SIZE);
              }}
            >
              {t("showMore")}
            </button>
          )}
          <button className="btn light sm" type="button" onClick={download}>
            <DownloadIcon />
            {t("citCsv")}
          </button>
        </div>
      </>
    );
  };

  return (
    <section className="card rank-card" aria-labelledby="rank-title">
      <div className="card-h">
        <h2 id="rank-title">{t("citRankTitle")}</h2>
        <div className="tabs" role="tablist" aria-label={t("citTabsLabel")} onKeyDown={onTabKey}>
          {TABS.map((kind) => (
            <button
              key={kind}
              id={`rank-tab-${kind}`}
              type="button"
              role="tab"
              aria-selected={kind === tab}
              aria-controls="rank-panel"
              tabIndex={kind === tab ? 0 : -1}
              onClick={() => onTab(kind, "push")}
            >
              {t(TAB_TEXT[kind])}
            </button>
          ))}
        </div>
      </div>
      <div id="rank-panel" role="tabpanel" aria-labelledby={`rank-tab-${tab}`}>
        <div className="tools">
          <label className="find">
            <SearchIcon />
            <input
              type="search"
              autoComplete="off"
              value={search}
              placeholder={t("citFind")}
              aria-label={t("citFind")}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <label className="sort">
            <span className="visually-hidden">{t("citSortLabel")}</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as RankingSort)}>
              {RANKING_SORTS.map((s) => (
                <option key={s} value={s}>
                  {t(SORT_TEXT[s])}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="cols" aria-hidden="true">
          <span>{t("citColName")}</span>
          <span>{t("citColSingle")}</span>
          <span>{t("citColMedian")}</span>
          <span>{t("citColContracts")}</span>
          <span />
        </div>
        {body()}
        {department && tab === "entities" && data && <p className="note">{t("citNoteNational")}</p>}
      </div>
    </section>
  );
}

type RowProps = {
  lang: Lang;
  t: Translate;
  row: RankingRow;
  order: number;
  open: boolean;
  highlighted: boolean;
  country: Figures | null;
  method: Method | "";
  onToggle: () => void;
};

function Row({ lang, t, row, order, open, highlighted, country, method, onToggle }: RowProps) {
  const { figures } = row;
  const panel = `rank-d-${row.key}`;
  const where = row.national
    ? t("citNational")
    : row.kind === "town"
      ? row.department
      : [row.town, row.department].filter(Boolean).join(", ");
  const median = medianText(t, lang, figures.median, "short");
  const mobileMedian =
    figures.median === null ? "–" : figures.median === 1 ? t("citMobMedianOne") : t("citMobMedian", { n: median });
  const contracts = contractsText(t, lang, figures.contracts);
  return (
    <li className={highlighted ? "row hl" : "row"} data-key={row.key} style={cssVars({ k: order })}>
      <button className="row-h" type="button" aria-expanded={open} aria-controls={panel} onClick={onToggle}>
        <span className="r-name">
          <b>{row.name}</b>
          <small>
            {row.national && <i>{t("citNational")}</i>}
            {!row.national && where && <span>{where}</span>}
          </small>
          <span className="r-mob">{t("citMobLine", { m: mobileMedian, c: contracts })}</span>
        </span>
        <ShareBar lang={lang} t={t} figures={figures} />
        <span className="r-med num">
          <span className="visually-hidden">{t("citColMedian")}: </span>
          {median}
        </span>
        <span className="r-n num">
          <span className="visually-hidden">{contracts}</span>
          <span aria-hidden="true">{formatInt(figures.contracts, lang)}</span>
        </span>
        <ChevronIcon className="chev" />
      </button>
      <div className="row-d" id={panel} hidden={!open}>
        {open && <RowDetail lang={lang} t={t} row={row} country={country} method={method} />}
      </div>
    </li>
  );
}

function ShareBar({ lang, t, figures }: { lang: Lang; t: Translate; figures: Figures }) {
  if (figures.share === null) return <span className="r-bar na">{t("lvlNa")}</span>;
  return (
    <span className="r-bar">
      <i style={cssVars({ v: barWidth(figures.share), c: shareColor(figures.share) })} />
      <em className="num">
        <span className="visually-hidden">{t("citColSingle")}: </span>
        {formatPercent(figures.share, lang)}
      </em>
    </span>
  );
}

type DetailProps = { lang: Lang; t: Translate; row: RankingRow; country: Figures | null; method: Method | "" };

function RowDetail({ lang, t, row, country, method }: DetailProps) {
  const { figures } = row;
  if (figures.share === null) return <p className="cmp">{t("citFewData")}</p>;
  const comparison = comparisonText(t, lang, figures.share, country?.share ?? null);
  const years = CITIZEN_YEARS.map((year) => ({ label: String(year), figures: row.years.get(year) }));
  const methods = METHODS.filter((m) => row.methods.has(m)).map((m) => ({
    label: t(METHOD_LABELS[m]),
    figures: row.methods.get(m),
  }));
  return (
    <>
      {comparison && <p className="cmp">{comparison.text}</p>}
      {isPatternToReview(figures) && (
        <p className="flag">
          <WarnIcon />
          <span>{t("citFlag")}</span>
        </p>
      )}
      <MiniBars lang={lang} t={t} title={t("citByYear")} items={years} />
      {!method && <MiniBars lang={lang} t={t} title={t("citByMethod")} items={methods} />}
      {!row.national && row.department && (
        <div className="acts">
          <Link
            className="btn sm"
            href={`${localePath(lang, "/buscar")}${queryToSearch({ ...DEFAULT_QUERY, region: row.department })}`}
          >
            {t("citSeeOpen", { d: row.department })}
          </Link>
        </div>
      )}
    </>
  );
}

type MiniItem = { label: string; figures: Figures | undefined };

function MiniBars({ lang, t, title, items }: { lang: Lang; t: Translate; title: string; items: MiniItem[] }) {
  return (
    <div>
      <h3>{title}</h3>
      <ul className="mini">
        {items.map(({ label, figures }, k) => (
          <li key={label} style={cssVars({ k })}>
            <span title={label}>{label}</span>
            {figures?.share == null ? (
              <span className="mini-na">{t("lvlNa")}</span>
            ) : (
              <>
                <i style={cssVars({ v: barWidth(figures.share), c: shareColor(figures.share) })} />
                <b className="num">{formatPercent(figures.share, lang)}</b>
              </>
            )}
            <small className="num">{contractsText(t, lang, figures?.contracts ?? 0)}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}
