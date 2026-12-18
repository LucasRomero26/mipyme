"use client";

import { type PointerEvent, useEffect, useId, useRef, useState } from "react";
import { translator, type MessageKey } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { cssVars } from "@/lib/css-vars";
import { formatCop, formatInt } from "@/lib/format";
import { daysLeft } from "@/lib/freshness";
import type { Method } from "@/lib/open-processes-file";
import { categoryName } from "@/lib/categories";
import type { Category } from "@/lib/categories-file";
import type { ListedProcess, Query } from "@/lib/results";
import { townKey } from "@/lib/results-map";
import { CloudIcon, ExternalIcon, SearchIcon } from "../icons";
import { dueLabel, LEVEL_LABELS } from "./labels";

const PAGE_SIZE = 10;
const SOON_DAYS = 3;

const METHOD_LABELS: Record<Method, MessageKey> = {
  minima_cuantia: "methodMinima",
  menor_cuantia: "methodMenor",
  subasta_inversa: "methodSubasta",
  licitacion_publica: "methodLicitacion",
  concurso_meritos: "methodConcurso",
};

type Props = {
  lang: Lang;
  query: Query;
  items: ListedProcess[];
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

  if (!items.length) {
    const region = query.region || t("wholeCountry");
    const text = suggestions.length
      ? t("emptyPick", { q: query.q })
      : query.q
        ? t("emptyWords", { q: query.q, r: region })
        : categoryLabel
          ? t("emptyCategory", { c: categoryLabel, r: region })
          : query.region || query.amount || query.lowOnly
            ? t("emptyFilters", { r: region })
            : t("emptyNone");
    return (
      <div className="state">
        <div className="mark">
          <SearchIcon />
        </div>
        <h2>{t("emptyTitle")}</h2>
        <p>{text}</p>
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
      {page.map((p, i) => (
        <ProcessCard
          key={p.id}
          lang={lang}
          process={p}
          now={now}
          order={i % PAGE_SIZE}
          highlighted={!town && highlightedTown !== null && townKey(p) === highlightedTown}
        />
      ))}
      {items.length > page.length && (
        <button className="btn light more" type="button" onClick={showMore}>
          {t("showMore")}
        </button>
      )}
      <div className="notes">
        <span>{t("shownOf", { a: formatInt(page.length, lang), b: formatInt(items.length, lang) })}</span>
        <span>{t("notePdf")}</span>
        <span>{t("noteNational")}</span>
      </div>
    </div>
  );
}

type CardProps = { lang: Lang; process: ListedProcess; now: Date; order: number; highlighted: boolean };

function ProcessCard({ lang, process: p, now, order, highlighted }: CardProps) {
  const t = translator(lang);
  const titleId = useId();
  const days = daysLeft(new Date(p.deadline), now);
  // A national entity's own town says nothing about where it buys, so only the badge is shown.
  const town = p.city === p.entity.department ? null : p.city;
  const place = p.entity.national ? null : [town, p.entity.department].filter(Boolean).join(", ");
  // An entity with no awarded process on record shows the same pill as one with too few.
  const level = p.competition?.level ?? "insufficient";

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
      <h3 id={titleId}>{p.name ?? p.reference}</h3>
      <p className="who">{[p.entity.name, place].filter(Boolean).join(" · ")}</p>
      <div className="res-foot">
        <span className="val num">{p.price === null ? t("valueUnknown") : formatCop(p.price, lang)}</span>
        <span className="mod">{t(METHOD_LABELS[p.method])}</span>
        <span className="acts">
          {p.url ? (
            <a className="btn sm light" href={p.url} target="_blank" rel="noopener noreferrer" aria-describedby={titleId}>
              {t("seeSecop")}
              <ExternalIcon />
              <span className="visually-hidden"> {t("newTab")}</span>
            </a>
          ) : (
            p.reference && <span className="ref">{t("reference", { r: p.reference })}</span>
          )}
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

export function ResultsError({ lang, onRetry }: { lang: Lang; onRetry: () => void }) {
  const t = translator(lang);
  return (
    <div className="state err" role="alert">
      <div className="mark">
        <CloudIcon />
      </div>
      <h2>{t("errTitle")}</h2>
      <p>{t("errText")}</p>
      <div className="row">
        <button className="btn" type="button" onClick={onRetry}>
          {t("retry")}
        </button>
      </div>
    </div>
  );
}
