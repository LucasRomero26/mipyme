"use client";

import Link from "next/link";
import { type PointerEvent, useEffect, useId, useRef, useState } from "react";
import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { cssVars } from "@/lib/css-vars";
import { formatCop, formatInt } from "@/lib/format";
import { daysLeft } from "@/lib/freshness";
import { categoryName } from "@/lib/categories";
import type { Category } from "@/lib/categories-file";
import type { ListedItem, ListedPlannedPurchase, ListedProcess, Query, Tab } from "@/lib/results";
import { townKey } from "@/lib/results-map";
import { markOpenedFromResults } from "@/lib/last-search";
import { plannedPath, processPath } from "@/lib/routes";
import { CloudIcon, ExternalIcon, SearchIcon } from "../icons";
import { dueLabel, LEVEL_LABELS, METHOD_LABELS, opensLabel, placeOf, TAB_TEXT } from "./labels";

const PAGE_SIZE = 10;
const SOON_DAYS = 3;

type Props = {
  lang: Lang;
  query: Query;
  items: ListedItem[];
  now: Date;
  onSearchCountry: () => void;
  onClearFilters: () => void;
  categoryLabel: string;
  suggestions: Category[];
  onPickCategory: (category: Category) => void;
  // The town chosen on the map, which the list is filtered to.
  town: string | null;
  onClearTown: () => void;
  highlightedTown: string | null;
  onHoverTown: (key: string | null) => void;
};

export function ResultList(props: Props) {
  const { lang, query, items, now, onSearchCountry, onClearFilters, categoryLabel, suggestions, onPickCategory } = props;
  const { town, onClearTown, highlightedTown, onHoverTown } = props;
  const t = translator(lang);
  const [shown, setShown] = useState(PAGE_SIZE);
  const list = useRef<HTMLDivElement>(null);
  const firstAdded = useRef<number | null>(null);

  // Keyboard and screen reader users continue from the first added result; the page itself does not move.
  useEffect(() => {
    if (firstAdded.current === null) return;
    list.current?.querySelectorAll<HTMLElement>(".res")[firstAdded.current]?.focus({ preventScroll: true });
    firstAdded.current = null;
  }, [shown]);

  const text = TAB_TEXT[query.tab];
  if (!items.length) {
    const region = query.region || t("wholeCountry");
    const message = suggestions.length
      ? t("emptyPick", { q: query.q })
      : query.q
        ? t("emptyWords", { q: query.q, r: region })
        : categoryLabel
          ? t(text.emptyCategory, { c: categoryLabel, r: region })
          : query.region || query.amount || query.lowOnly
            ? t(text.emptyFilters, { r: region })
            : t(text.emptyNone);
    return (
      <div className="state">
        <div className="mark">
          <SearchIcon />
        </div>
        <h2>{t(text.emptyTitle)}</h2>
        <p>{message}</p>
        {suggestions.length > 0 && (
          <div className="row">
            {suggestions.map((category) => (
              <button key={category.code} className="btn light" type="button" onClick={() => onPickCategory(category)}>
                {categoryName(category, lang)}
              </button>
            ))}
          </div>
        )}
        {(query.region || query.amount || query.lowOnly) && (
          <div className="row">
            {query.region && (
              <button className="btn" type="button" onClick={onSearchCountry}>
                {t("emptyAll")}
              </button>
            )}
            {(query.amount || query.lowOnly) && (
              <button className="btn light" type="button" onClick={onClearFilters}>
                {t("emptyClear")}
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  const page = items.slice(0, shown);
  const showMore = () => {
    firstAdded.current = shown;
    setShown(shown + PAGE_SIZE);
  };

  const onPointerOver = (event: PointerEvent) => {
    const key = (event.target as Element).closest<HTMLElement>(".res")?.dataset.town ?? null;
    if (key !== highlightedTown) onHoverTown(key);
  };

  return (
    <div className="list" ref={list} onPointerOver={onPointerOver} onPointerLeave={() => onHoverTown(null)}>
      {town && (
        <div className="place">
          <span>{t("inPlace")}</span>
          <button type="button" aria-label={t("clearPlace", { c: town })} onClick={onClearTown}>
            {town}
            <span aria-hidden="true">×</span>
          </button>
        </div>
      )}
      {page.map((p, i) => {
        const highlighted = !town && highlightedTown !== null && townKey(p) === highlightedTown;
        return p.kind === "open" ? (
          <ProcessCard key={p.id} lang={lang} process={p} now={now} order={i % PAGE_SIZE} highlighted={highlighted} />
        ) : (
          <PlannedCard
            key={p.id}
            lang={lang}
            purchase={p}
            sector={query.category.slice(0, 2)}
            order={i % PAGE_SIZE}
            highlighted={highlighted}
          />
        );
      })}
      {items.length > page.length && (
        <button className="btn light more" type="button" onClick={showMore}>
          {t("showMore")}
        </button>
      )}
      <div className="notes">
        <span>{t("shownOf", { a: formatInt(page.length, lang), b: formatInt(items.length, lang) })}</span>
        <span>{t(text.note)}</span>
        <span>{t("noteNational")}</span>
      </div>
    </div>
  );
}

type CardProps = { lang: Lang; process: ListedProcess; now: Date; order: number; highlighted: boolean };

// An entity with no awarded process on record shows the same pill as one with too few.
const levelOf = (item: ListedItem) => item.competition?.level ?? "insufficient";

function ProcessCard({ lang, process: p, now, order, highlighted }: CardProps) {
  const t = translator(lang);
  const titleId = useId();
  const days = daysLeft(new Date(p.deadline), now);
  const place = placeOf(p);
  const level = levelOf(p);
  const detail = processPath(lang, p.id);
  const opened = () => markOpenedFromResults(detail);

  return (
    <article
      className={highlighted ? "res hl" : "res"}
      tabIndex={-1}
      aria-labelledby={titleId}
      style={cssVars({ k: order })}
      data-town={townKey(p) ?? undefined}
    >
      <div className="res-top">
        <span className={days <= SOON_DAYS ? "pill soon" : "pill"}>
          <time dateTime={p.deadline}>{dueLabel(p.deadline, now, lang)}</time>
        </span>
        {p.entity.national && <span className="pill nat">{t("national")}</span>}
        <span className={`pill lvl ${level}`}>{t(LEVEL_LABELS[level])}</span>
      </div>
      <h3 id={titleId}>
        <Link href={detail} onClick={opened}>
          {p.name ?? p.reference ?? p.id}
        </Link>
      </h3>
      <p className="who">{[p.entity.name, place].filter(Boolean).join(" · ")}</p>
      {/* Without a public link the reference is how the process is found on SECOP. */}
      {!p.url && p.reference && (
        <p className="ref">{t("reference", { r: p.reference })}</p>
      )}
      <div className="res-foot">
        <span className="val num">{p.price === null ? t("valueUnknown") : formatCop(p.price, lang)}</span>
        <span className="mod">{t(METHOD_LABELS[p.method])}</span>
        {/* The detail button always ends the row, so it sits in the same place on every card. */}
        <span className="acts">
          {p.url && (
            <a className="btn sm light" href={p.url} target="_blank" rel="noopener noreferrer" aria-describedby={titleId}>
              {t("seeSecop")}
              <ExternalIcon />
              <span className="visually-hidden"> {t("newTab")}</span>
            </a>
          )}
          <Link className="btn sm" href={detail} onClick={opened} aria-describedby={titleId}>
            {t("detailSeeDetail")}
          </Link>
        </span>
      </div>
    </article>
  );
}

type PlannedCardProps = {
  lang: Lang;
  purchase: ListedPlannedPurchase;
  // The searched category's sector, whose file the purchase came from.
  sector: string;
  order: number;
  highlighted: boolean;
};

function PlannedCard({ lang, purchase: p, sector, order, highlighted }: PlannedCardProps) {
  const t = translator(lang);
  const titleId = useId();
  const level = levelOf(p);
  const detail = plannedPath(lang, sector, p.id);
  const opened = () => markOpenedFromResults(detail);

  return (
    <article
      className={highlighted ? "res hl" : "res"}
      tabIndex={-1}
      aria-labelledby={titleId}
      style={cssVars({ k: order })}
      data-town={townKey(p) ?? undefined}
    >
      <div className="res-top">
        <span className="pill plan">
          <time dateTime={p.month}>{opensLabel(p.month, lang)}</time>
        </span>
        {p.entity.national && <span className="pill nat">{t("national")}</span>}
        <span className={`pill lvl ${level}`}>{t(LEVEL_LABELS[level])}</span>
      </div>
      <h3 id={titleId}>
        <Link href={detail} onClick={opened}>
          {p.name ?? t("noDescription")}
        </Link>
      </h3>
      <p className="who">{[p.entity.name, placeOf(p)].filter(Boolean).join(" · ")}</p>
      <div className="res-foot">
        <span className="val num">
          {p.price === null ? (
            t("valueUnknown")
          ) : (
            <>
              {formatCop(p.price, lang)}
              <small>{t("estimated")}</small>
            </>
          )}
        </span>
        <span className="mod">{t(METHOD_LABELS[p.method])}</span>
        <span className="acts">
          <Link className="btn sm light" href={detail} onClick={opened} aria-describedby={titleId}>
            {t("detailSeeDetail")}
          </Link>
        </span>
      </div>
    </article>
  );
}

export function ResultsSkeleton() {
  return (
    <div className="list" aria-busy="true">
      {Array.from({ length: 4 }, (_, i) => (
        <div className="skel" key={i} aria-hidden="true">
          <i style={{ width: "30%" }} />
          <i style={{ width: "88%", height: 16 }} />
          <i style={{ width: "55%" }} />
          <i style={{ width: "40%", height: 18, marginTop: 8 }} />
        </div>
      ))}
    </div>
  );
}

export function ResultsError({ lang, kind, onRetry }: { lang: Lang; kind: Tab; onRetry: () => void }) {
  const t = translator(lang);
  return (
    <div className="state err" role="alert">
      <div className="mark">
        <CloudIcon />
      </div>
      <h2>{t(TAB_TEXT[kind].errTitle)}</h2>
      <p>{t("errText")}</p>
      <div className="row">
        <button className="btn" type="button" onClick={onRetry}>
          {t("retry")}
        </button>
      </div>
    </div>
  );
}
