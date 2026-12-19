"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { translator, type Translate } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { bogotaMonth, formatCop, formatMonth } from "@/lib/format";
import { isStale } from "@/lib/freshness";
import { mailHref, type PlanContact, type PlanContactFile, planContactUrl, telHref } from "@/lib/plan-contact";
import { decodePlannedPurchases, type PlannedPurchase, type PlannedPurchasesFile, plannedPurchasesUrl } from "@/lib/planned-purchases-file";
import { plannedPath, processSlug } from "@/lib/routes";
import { useNow } from "@/lib/use-now";
import { BackIcon, MailIcon, PhoneIcon, UserIcon, WarnIcon } from "../icons";
import { LEVEL_LABELS, METHOD_LABELS, placeOf } from "../results/labels";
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

const readPlanned = (file: PlannedPurchasesFile) => ({ items: decodePlannedPurchases(file), updatedAt: file.updatedAt });
const readContact = (file: PlanContactFile) => file.contact;

// Rendered as a shell on the server and filled in the browser from the sector's cached file (ADR 0006); only the
// entity's contact is read for this one item (ADR 0007).
export function PlannedDetail({ lang, sector, slug }: { lang: Lang; sector: string; slug: string }) {
  const t = translator(lang);
  const now = useNow();
  const file = useDataFile(plannedPurchasesUrl(sector), readPlanned, true);
  const found = file.status === "ready" ? (file.data.items.find((p) => processSlug(p.id) === slug) ?? null) : null;
  // A month already past means the process has opened or the plan changed.
  const item = found && now && found.month >= bogotaMonth(now) ? found : null;
  useDocumentTitle(lang, item && (item.name ?? t("noDescription")));

  if (file.status === "loading" || !now) return <DetailSkeleton t={t} />;
  if (file.status === "error") return <DetailError t={t} onRetry={file.retry} />;
  if (!item) return <DetailNotFound lang={lang} title={t("plannedNotFoundTitle")} text={t("plannedNotFoundText")} />;
  return <Detail lang={lang} sector={sector} item={item} updatedAt={file.data.updatedAt} />;
}

type DetailProps = { lang: Lang; sector: string; item: PlannedPurchase; updatedAt: string | null };

function Detail({ lang, sector, item: p, updatedAt }: DetailProps) {
  const t = translator(lang);
  const now = useNow();
  // An item may list several codes; the first in this sector stands for it, as a category (6 digits).
  const category = p.categories.find((c) => c.startsWith(sector))?.slice(0, 6) ?? null;
  const subject = { entityCode: p.entity.code, category, method: p.method, value: p.price };
  const indicators = useIndicators(subject, now);
  const { categories } = useCategories(!!category);
  const contact = useDataFile(planContactUrl(sector, p.id), readContact, true);
  const back = useBackLink(lang, plannedPath(lang, sector, p.id));
  const message = useMessage();
  const place = placeOf(p);
  const month = formatMonth(p.month, lang);
  const stale = !!updatedAt && !!now && isStale(new Date(updatedAt), now);
  const name = p.name ?? t("noDescription");
  const mail = contact.status === "ready" && contact.data?.email ? mailHref(contact.data.email, p.name) : null;

  const shareLink = () => {
    copyText(window.location.href).then((copied) => message.show(t(copied ? "linkCopied" : "linkNotCopied")));
  };
  const actions = (compact: boolean) => (
    <>
      {mail && (
        <a className="btn" href={mail}>
          {t("ctaWrite")}
          <MailIcon />
        </a>
      )}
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
            <span className="pill plan">{t("plannedPill")}</span>
            {p.entity.national && <span className="pill">{t("national")}</span>}
            {indicators.level && <span className={`pill lvl ${indicators.level}`}>{t(LEVEL_LABELS[indicators.level])}</span>}
          </div>
          <h1 className="rv">{name}</h1>
          <p className="who rv">{[p.entity.name, place ?? (p.entity.national ? t("national") : null)].filter(Boolean).join(" · ")}</p>
          <h2 className="visually-hidden">{t("detailFacts")}</h2>
          <dl className="facts three rv">
            <div className="big">
              <dt>{t("factValuePlanned")}</dt>
              <dd className="num">{p.price === null ? t("valueUnknown") : formatCop(p.price, lang)}</dd>
            </div>
            <div>
              <dt>{t("factOpens")}</dt>
              <dd>
                <time dateTime={p.month}>{month}</time>
              </dd>
            </div>
            <div>
              <dt>{t("factMethod")}</dt>
              <dd>{t(METHOD_LABELS[p.method])}</dd>
            </div>
          </dl>
          <div className="cta rv">{actions(false)}</div>
        </div>
      </section>
      <div className="wrap layout">
        <div className="col">
          <IndicatorCards lang={lang} subject={subject} indicators={indicators} valueLabel="pbThisPlanned" />
        </div>
        <aside className="col">
          <section className="card rv">
            <h2>{t("planTitle")}</h2>
            <p className="desc">{t("planText", { m: month })}</p>
            <h2 className="spaced">{t("contactTitle")}</h2>
            <p className="sub">{t("contactSub")}</p>
            <ContactLinks t={t} contact={contact} subject={p.name} />
          </section>
          <section className="card rv">
            <h2>{t("aboutPlannedTitle")}</h2>
            <dl className="about">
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

type ContactProps = {
  t: Translate;
  contact: ReturnType<typeof useDataFile<PlanContactFile, PlanContact | null>>;
  subject: string | null;
};

function ContactLinks({ t, contact, subject }: ContactProps) {
  if (contact.status === "loading") {
    return (
      <>
        <p className="visually-hidden" role="status">
          {t("contactLoading")}
        </p>
        <div className="contact skel" aria-hidden="true">
          <i style={{ height: 44 }} />
          <i style={{ height: 44 }} />
        </div>
      </>
    );
  }
  if (contact.status === "error") {
    return (
      <>
        <p className="note">{t("contactUnavailable")}</p>
        <button className="btn light sm" type="button" onClick={contact.retry}>
          {t("retry")}
        </button>
      </>
    );
  }
  const c = contact.data;
  if (!c) return <p className="note">{t("contactNone")}</p>;
  return (
    <ul className="contact">
      {c.name && <ContactRow icon={<UserIcon />} text={c.name} href={null} />}
      {c.email && <ContactRow icon={<MailIcon />} text={c.email} href={mailHref(c.email, subject)} />}
      {c.phone && <ContactRow icon={<PhoneIcon />} text={c.phone} href={telHref(c.phone)} />}
    </ul>
  );
}

// A link when the text can be dialled or written to, plain text otherwise.
function ContactRow({ icon, text, href }: { icon: ReactNode; text: string; href: string | null }) {
  const content = (
    <>
      {icon}
      <span>{text}</span>
    </>
  );
  return <li>{href ? <a href={href}>{content}</a> : content}</li>;
}
