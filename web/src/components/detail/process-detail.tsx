"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { translator, type Translate } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { closingParts, formatCop, formatDay } from "@/lib/format";
import { daysLeft, isStale } from "@/lib/freshness";
import { decodeOpenProcesses, OPEN_PROCESSES_URL, type OpenProcess, type OpenProcessesFile } from "@/lib/open-processes-file";
import { durationLabel, findProcess, SECOP_SEARCH_URL } from "@/lib/process-detail";
import { processPath } from "@/lib/routes";
import { useNow } from "@/lib/use-now";
import { BackIcon, ExternalIcon, WarnIcon } from "../icons";
import { dueLabel, LEVEL_LABELS, METHOD_LABELS, placeOf } from "../results/labels";
import { useDataFile } from "../results/use-data-file";
import { categoryLabel, useCategories } from "../search/use-categories";
import {
  DetailError,
  DetailNotFound,
  DetailSkeleton,
  ShareButton,
  useBackLink,
  useDocumentTitle,
} from "./detail-parts";
import { IndicatorCards, useIndicators } from "./indicator-cards";
import { copyText, Toast, useMessage } from "../message";
import { Freshness } from "../site/freshness";

const SOON_DAYS = 3;
const LOOK_AGAIN_MS = 3000;

const readOpenProcesses = (file: OpenProcessesFile) => ({ processes: decodeOpenProcesses(file), updatedAt: file.updatedAt });

// Rendered as a shell on the server and filled in the browser from the cached files (ADR 0006).
export function ProcessDetail({ lang, slug }: { lang: Lang; slug: string }) {
  const t = translator(lang);
  const now = useNow();
  const open = useDataFile(OPEN_PROCESSES_URL, readOpenProcesses, true);
  const found = open.status === "ready" ? findProcess(open.data.processes, slug) : null;
  // A process that closed since the last load is no longer worth bidding for.
  const process = found && now && Date.parse(found.deadline) > now.getTime() ? found : null;
  // An alert links to processes the previous load did not have, and the first visit after a load can still get the
  // previous file while the CDN fetches the new one, so a missing process is looked for once more.
  const { retry } = open;
  const [lookedAgain, setLookedAgain] = useState(false);
  const lookingAgain = open.status === "ready" && !found && !lookedAgain;
  useEffect(() => {
    if (!lookingAgain) return;
    const timer = setTimeout(() => {
      setLookedAgain(true);
      retry();
    }, LOOK_AGAIN_MS);
    return () => clearTimeout(timer);
  }, [lookingAgain, retry]);
  useDocumentTitle(lang, process && (process.name ?? process.reference ?? process.id));

  if (open.status === "loading" || lookingAgain || !now) return <DetailSkeleton t={t} />;
  if (open.status === "error") return <DetailError t={t} onRetry={retry} />;
  if (!process) return <DetailNotFound lang={lang} title={t("detailNotFoundTitle")} text={t("detailNotFoundText")} />;
  return <Detail lang={lang} process={process} updatedAt={open.data.updatedAt} />;
}

function Detail({ lang, process: p, updatedAt }: { lang: Lang; process: OpenProcess; updatedAt: string | null }) {
  const t = translator(lang);
  const now = useNow();
  // The process gives a commodity (8 digits); figures and names are per category, its class (6 digits).
  const category = p.category?.slice(0, 6) ?? null;
  const subject = { entityCode: p.entity.code, category, method: p.method, value: p.price };
  const indicators = useIndicators(subject, now);
  const { categories } = useCategories(!!category);
  const back = useBackLink(lang, processPath(lang, p.id));
  const message = useMessage();
  const place = placeOf(p);
  const [closeDay, closeWhen] = closingParts(p.deadline, lang);
  const stale = !!updatedAt && !!now && isStale(new Date(updatedAt), now);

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
    <>
      <SecopLink t={t} process={p} compact={compact} onSearchSecop={copyReference} />
      <ShareButton t={t} compact={compact} onShare={shareLink} />
    </>
  );

  return (
    <>
      <section className="head">
        <div className="wrap">
          <Link className="back" href={back.href} onClick={back.onClick}>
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
            {indicators.level && <span className={`pill lvl ${indicators.level}`}>{t(LEVEL_LABELS[indicators.level])}</span>}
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
          <IndicatorCards lang={lang} subject={subject} indicators={indicators} valueLabel="pbThis" />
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
      <Toast text={message.text} />
    </>
  );
}

type SecopLinkProps = { t: Translate; process: OpenProcess; compact: boolean; onSearchSecop: () => void };

function SecopLink({ t, process: p, compact, onSearchSecop }: SecopLinkProps) {
  return p.url ? (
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
  );
}
