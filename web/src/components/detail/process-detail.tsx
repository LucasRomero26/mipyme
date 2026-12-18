"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type MouseEvent, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { translator, type Translate } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { decodeEntityIndicators, ENTITY_INDICATORS_URL } from "@/lib/entity-indicators-file";
import { closingParts, formatCop, formatDay, formatDayMonth, formatTime } from "@/lib/format";
import { dayRelation, daysLeft, isStale, WEEKLY_STALE_AFTER_MS } from "@/lib/freshness";
import { lastSearch, openedFromResults } from "@/lib/last-search";
import { decodeOpenProcesses, OPEN_PROCESSES_URL, type OpenProcess, type OpenProcessesFile } from "@/lib/open-processes-file";
import { durationLabel, findProcess, SECOP_SEARCH_URL } from "@/lib/process-detail";
import { findReferencePrice } from "@/lib/reference-price";
import { localePath, processPath } from "@/lib/routes";
import { decodeSectorIndicators, sectorIndicatorsUrl, winnersKey } from "@/lib/sector-indicators-file";
import { useNow } from "@/lib/use-now";
import { BackIcon, CloudIcon, ExternalIcon, LinkIcon, SearchIcon, WarnIcon } from "../icons";
import { dueLabel, LEVEL_LABELS, METHOD_LABELS, placeOf } from "../results/labels";
import { useDataFile } from "../results/use-data-file";
import { categoryLabel, useCategories } from "../search/use-categories";
import { CompetitionCard, type Figures } from "./competition-card";
import { PriceCard, type PriceFigures } from "./price-card";
import { WinnersCard, type WinnersFigures } from "./winners-card";

const SOON_DAYS = 3;
const MESSAGE_MS = 5000;

const subscribeToNothing = () => () => {};

const readOpenProcesses = (file: OpenProcessesFile) => ({ processes: decodeOpenProcesses(file), updatedAt: file.updatedAt });

// Rendered as a shell on the server and filled in the browser from the cached files (ADR 0006).
export function ProcessDetail({ lang, slug }: { lang: Lang; slug: string }) {
  const t = translator(lang);
  const now = useNow();
  const open = useDataFile(OPEN_PROCESSES_URL, readOpenProcesses, true);
  const found = open.status === "ready" ? findProcess(open.data.processes, slug) : null;
  // A process that closed since the last load is no longer worth bidding for.
  const process = found && now && Date.parse(found.deadline) > now.getTime() ? found : null;

  useEffect(() => {
    if (process) document.title = `${process.name ?? process.reference ?? process.id} · ${translator(lang)("brand")}`;
  }, [process, lang]);

  if (open.status === "loading" || !now) return <DetailSkeleton t={t} />;
  if (open.status === "error") {
    return (
      <div className="wrap">
        <div className="state err">
          <div className="mark">
            <CloudIcon />
          </div>
          <h1>{t("detailErrTitle")}</h1>
          <p>{t("detailErrText")}</p>
          <div className="row">
            <button className="btn" type="button" onClick={open.retry}>
              {t("retry")}
            </button>
          </div>
        </div>
      </div>
    );
  }
  if (!process) {
    return (
      <div className="wrap">
        <div className="state">
          <div className="mark">
            <SearchIcon />
          </div>
          <h1>{t("detailNotFoundTitle")}</h1>
          <p>{t("detailNotFoundText")}</p>
          <div className="row">
            <Link className="btn" href={localePath(lang, "/buscar")}>
              {t("detailBackSearch")}
            </Link>
          </div>
        </div>
      </div>
    );
  }
  return <Detail lang={lang} process={process} updatedAt={open.data.updatedAt} />;
}

function Detail({ lang, process: p, updatedAt }: { lang: Lang; process: OpenProcess; updatedAt: string | null }) {
  const t = translator(lang);
  const now = useNow();
  const router = useRouter();
  // The process gives a commodity (8 digits); figures and names are per category, its class (6 digits).
  const category = p.category?.slice(0, 6) ?? null;
  const sector = category?.slice(0, 2) ?? "";
  const indicators = useDataFile(ENTITY_INDICATORS_URL, decodeEntityIndicators, true);
  const sectorFile = useDataFile(sectorIndicatorsUrl(sector), decodeSectorIndicators, !!sector);
  const { categories } = useCategories(!!category);
  // Read from session storage, so the server and the first paint link to a fresh search.
  const search = useSyncExternalStore(subscribeToNothing, lastSearch, () => "");
  const backHref = localePath(lang, `/buscar${search}`);
  const message = useMessage();

  const entityFigures: Figures =
    indicators.status === "ready"
      ? { status: "ready", competition: indicators.data.entities.get(p.entity.code) ?? null }
      : { status: indicators.status };
  const categoryFigures: Figures | null = !category
    ? null
    : sectorFile.status === "ready"
      ? { status: "ready", competition: sectorFile.data.categories.get(category) ?? null }
      : { status: sectorFile.status };
  const priceFigures: PriceFigures | null = !category
    ? null
    : sectorFile.status === "ready"
      ? { status: "ready", found: findReferencePrice(sectorFile.data.prices, category, p.method) }
      : { status: sectorFile.status };
  const winnersFigures: WinnersFigures | null = !category
    ? null
    : sectorFile.status === "ready"
      ? { status: "ready", found: sectorFile.data.winners.get(winnersKey(p.entity.code, category.slice(0, 4))) ?? null }
      : { status: sectorFile.status };
  const weeklyAt = indicators.status === "ready" ? indicators.data.updatedAt : null;
  const competitionStale = !!weeklyAt && !!now && isStale(new Date(weeklyAt), now, WEEKLY_STALE_AFTER_MS);
  const level = entityFigures.status === "ready" ? (entityFigures.competition?.level ?? "insufficient") : null;
  const place = placeOf(p);
  const [closeDay, closeWhen] = closingParts(p.deadline, lang);
  const stale = !!updatedAt && !!now && isStale(new Date(updatedAt), now);

  // Going back through the browser's history keeps the results' scroll position.
  const goBack = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!openedFromResults(processPath(lang, p.id))) return;
    event.preventDefault();
    router.back();
  };
  const copyReference = () => {
    if (!p.reference) return;
    const reference = p.reference;
    // Started inside the click, before the new tab takes the focus the clipboard needs.
    copyText(reference).then((copied) =>
      message.show(t(copied ? "searchSecopCopied" : "searchSecopNoCopy", { r: reference })),
    );
  };
  const shareLink = () => {
    copyText(window.location.href).then((copied) => message.show(t(copied ? "linkCopied" : "linkNotCopied")));
  };
  const actions = (compact: boolean) => (
    <Actions t={t} process={p} compact={compact} onSearchSecop={copyReference} onShare={shareLink} />
  );

  return (
    <>
      <section className="head">
        <div className="wrap">
          <Link className="back" href={backHref} onClick={goBack}>
            <BackIcon />
            <span>{t("detailBack")}</span>
          </Link>
          {stale && (
            <p className="stale" role="status">
              <WarnIcon />
              <span>{t("detailStale")}</span>
            </p>
          )}
          <div className="pills rv">
            {now && (
              <span className={daysLeft(new Date(p.deadline), now) <= SOON_DAYS ? "pill soon" : "pill"}>
                <time dateTime={p.deadline}>{dueLabel(p.deadline, now, lang)}</time>
              </span>
            )}
            {p.entity.national && <span className="pill">{t("national")}</span>}
            {level && <span className={`pill lvl ${level}`}>{t(LEVEL_LABELS[level])}</span>}
          </div>
          <h1 className="rv">{p.name ?? p.reference ?? p.id}</h1>
          <p className="who rv">{[p.entity.name, place ?? (p.entity.national ? t("national") : null)].filter(Boolean).join(" · ")}</p>
          <h2 className="visually-hidden">{t("detailFacts")}</h2>
          <dl className="facts rv">
            <div className="big">
              <dt>{t("factValue")}</dt>
              <dd className="num">{p.price === null ? t("valueUnknown") : formatCop(p.price, lang)}</dd>
            </div>
            <div>
              <dt>{t("factClose")}</dt>
              <dd className="num">
                <time dateTime={p.deadline}>
                  {closeDay}
                  <em>{closeWhen}</em>
                </time>
              </dd>
            </div>
            <div>
              <dt>{t("factMethod")}</dt>
              <dd>{t(METHOD_LABELS[p.method])}</dd>
            </div>
            <div>
              <dt>{t("factDuration")}</dt>
              <dd className="num">{durationLabel(p.duration, lang)}</dd>
            </div>
          </dl>
          <div className="cta rv">{actions(false)}</div>
        </div>
      </section>
      <div className="wrap layout">
        <div className="col">
          <CompetitionCard
            lang={lang}
            entity={entityFigures}
            category={
              categoryFigures && category
                ? { label: categoryLabel(category, categories, lang), figures: categoryFigures }
                : null
            }
            stale={competitionStale}
            onRetry={() => {
              if (indicators.status === "error") indicators.retry();
              if (sectorFile.status === "error") sectorFile.retry();
            }}
          />
          {priceFigures && category && (
            <PriceCard
              lang={lang}
              category={categoryLabel(category, categories, lang)}
              method={p.method}
              value={p.price}
              figures={priceFigures}
              onRetry={sectorFile.retry}
            />
          )}
          {winnersFigures && category && (
            <WinnersCard
              lang={lang}
              category={categoryLabel(category, categories, lang)}
              figures={winnersFigures}
              onRetry={sectorFile.retry}
            />
          )}
        </div>
        <aside className="col">
          <section className="card rv">
            <h2>{t("beforeTitle")}</h2>
            <ol className="steps">
              <li>{t("before1")}</li>
              <li>{t("before2")}</li>
              <li>{t("before3")}</li>
            </ol>
            <p className="warn">
              <WarnIcon />
              <span>{t("beforeNote")}</span>
            </p>
          </section>
          <section className="card rv">
            <h2>{t("aboutTitle")}</h2>
            <dl className="about">
              <div>
                <dt>{t("aboutReference")}</dt>
                <dd className="num">{p.reference ?? t("unknownValue")}</dd>
              </div>
              <div>
                <dt>{t("aboutPublished")}</dt>
                <dd>{p.published ? formatDay(p.published, lang) : t("unknownValue")}</dd>
              </div>
              <div>
                <dt>{t("aboutEntity")}</dt>
                <dd>{p.entity.name ?? t("unknownValue")}</dd>
              </div>
              <div>
                <dt>{t("aboutPlace")}</dt>
                <dd>{p.entity.national ? t("national") : (place ?? t("unknownValue"))}</dd>
              </div>
              {category && (
                <div>
                  <dt>{t("aboutCategory")}</dt>
                  <dd>{categoryLabel(category, categories, lang)}</dd>
                </div>
              )}
            </dl>
            {updatedAt && now && <Freshness lang={lang} updatedAt={updatedAt} now={now} stale={stale} />}
          </section>
        </aside>
      </div>
      <div className="mbar">{actions(true)}</div>
      {/* Always in the page, so screen readers announce what is written into it. */}
      <p className={message.text ? "toast on" : "toast"} role="status">
        {message.text}
      </p>
    </>
  );
}

type ActionsProps = {
  t: Translate;
  process: OpenProcess;
  compact: boolean;
  onSearchSecop: () => void;
  onShare: () => void;
};

function Actions({ t, process: p, compact, onSearchSecop, onShare }: ActionsProps) {
  return (
    <>
      {p.url ? (
        <a className="btn" href={p.url} target="_blank" rel="noopener noreferrer">
          {t(compact ? "ctaSecopShort" : "ctaSecop")}
          <ExternalIcon />
          <span className="visually-hidden"> {t("newTab")}</span>
        </a>
      ) : (
        // SECOP published only a login link: open its public search with the reference ready to paste.
        <a className="btn" href={SECOP_SEARCH_URL} target="_blank" rel="noopener noreferrer" onClick={onSearchSecop}>
          {t("ctaSearchSecop")}
          <ExternalIcon />
          <span className="visually-hidden"> {t("newTab")}</span>
        </a>
      )}
      {compact ? (
        <button className="btn light icon" type="button" onClick={onShare} aria-label={t("shareLink")} title={t("shareLink")}>
          <LinkIcon />
        </button>
      ) : (
        <button className="btn light" type="button" onClick={onShare}>
          <LinkIcon />
          {t("shareLink")}
        </button>
      )}
    </>
  );
}

function Freshness({ lang, updatedAt, now, stale }: { lang: Lang; updatedAt: string; now: Date; stale: boolean }) {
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

function DetailSkeleton({ t }: { t: Translate }) {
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

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

// One short message at a time. VoiceOver skips a message identical to the last one, so a repeat gets an invisible
// no-break space.
function useMessage() {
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
