"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { type ReactNode, useMemo, useState } from "react";
import { translator, type Translate } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import {
  type CitizenQuery,
  citizenSearch,
  EMPTY_FIGURES,
  type Figures,
  figuresOf,
  parseCitizenQuery,
  tallies,
} from "@/lib/citizen";
import { ALL_SECTORS, type CitizenSector, citizenUrl, decodeCitizen } from "@/lib/citizen-file";
import { categoryName } from "@/lib/categories";
import { DEPARTMENTS } from "@/lib/departments";
import { formatInt, formatPercent } from "@/lib/format";
import { isStale, WEEKLY_STALE_AFTER_MS } from "@/lib/freshness";
import { METHODS, type Method } from "@/lib/open-processes-file";
import { useNow } from "@/lib/use-now";
import { LinkIcon, WarnIcon } from "../icons";
import { copyText, Toast, useMessage } from "../message";
import { METHOD_LABELS } from "../results/labels";
import { useDataFile } from "../results/use-data-file";
import { Freshness } from "../site/freshness";
import { CitizenMap, type CitizenMapTown, Legend } from "./citizen-map";
import { CitizenRanking, type TownRequest } from "./citizen-ranking";
import { comparisonText, medianText } from "./figure-text";

const NO_QUERY: CitizenQuery = { department: "", sector: "", method: "", tab: "towns" };

type ViewProps = { lang: Lang; query: CitizenQuery | null; intro: ReactNode };

export function CitizenFromUrl({ lang, intro }: Omit<ViewProps, "query">) {
  const params = useSearchParams();
  const search = params.toString();
  const query = useMemo(() => parseCitizenQuery(new URLSearchParams(search)), [search]);
  return <CitizenView lang={lang} query={query} intro={intro} />;
}

// query is null while the prerendered page waits for the browser to read the URL. intro is the page's title and lead,
// rendered on the server.
export function CitizenView({ lang, query, intro }: ViewProps) {
  const t = translator(lang);
  const pathname = usePathname();
  const now = useNow();
  const current = query ?? NO_QUERY;
  const file = useDataFile(citizenUrl(current.sector || ALL_SECTORS), decodeCitizen, query !== null);
  const data = file.status === "ready" ? file.data : null;
  const message = useMessage();
  // The sector list arrives with every slice; it is kept while another slice loads, so the filter stays usable.
  const [sectors, setSectors] = useState<CitizenSector[]>([]);
  if (data && data.sectors !== sectors) setSectors(data.sectors);

  const figures = useMemo(() => {
    if (!data) return null;
    const sums = tallies(data, current.method);
    const departments = new Map([...sums.departments].map(([name, histogram]) => [name, figuresOf(histogram)]));
    const towns: CitizenMapTown[] = [];
    for (const [index, histogram] of sums.towns) {
      const { department, city, latitude, longitude } = data.towns[index];
      if (department !== current.department || city === null || latitude === null || longitude === null) continue;
      towns.push({ townIndex: index, city, latitude, longitude, figures: figuresOf(histogram) });
    }
    // Small towns are drawn last, on top of the large ones.
    towns.sort((a, b) => b.figures.contracts - a.figures.contracts);
    const country = figuresOf(sums.country);
    const scope = current.department ? (departments.get(current.department) ?? EMPTY_FIGURES) : country;
    return { country, scope, departments, towns };
  }, [data, current.method, current.department]);

  const navigate = (next: CitizenQuery, mode: "push" | "replace" = "push") => {
    const url = `${pathname}${citizenSearch(next)}`;
    if (mode === "replace") window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
  };
  const clearFilters = () => navigate({ ...current, sector: "", method: "" });
  const [townRequest, setTownRequest] = useState<TownRequest | null>(null);
  const shareLink = () => {
    copyText(window.location.href).then((copied) => message.show(t(copied ? "linkCopied" : "linkNotCopied")));
  };

  const updatedAt = data?.updatedAt ?? null;
  const stale = !!updatedAt && !!now && isStale(new Date(updatedAt), now, WEEKLY_STALE_AFTER_MS);
  const nothing = figures?.country.contracts === 0;

  return (
    <>
      <section className="hero">
        <div className="wrap">
          {intro}
          {stale && (
            <p className="stale" role="status">
              <WarnIcon />
              <span>{t("citStale")}</span>
            </p>
          )}
          <div className="filters">
            <label className="field">
              <span>{t("citDept")}</span>
              <select value={current.department} onChange={(e) => navigate({ ...current, department: e.target.value })}>
                <option value="">{t("citAllCountry")}</option>
                {DEPARTMENTS.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{t("citSector")}</span>
              <select value={current.sector} onChange={(e) => navigate({ ...current, sector: e.target.value })}>
                <option value="">{t("citAllSectors")}</option>
                {sectors.map((s) => (
                  <option key={s.code} value={s.code}>
                    {categoryName(s, lang)}
                  </option>
                ))}
                {current.sector && !sectors.some((s) => s.code === current.sector) && (
                  <option value={current.sector}>{t("categoryCode", { code: current.sector })}</option>
                )}
              </select>
            </label>
            <label className="field">
              <span>{t("citMethod")}</span>
              <select
                value={current.method}
                onChange={(e) =>
                  navigate({
                    ...current,
                    method: e.target.value as Method | "",
                  })
                }
              >
                <option value="">{t("citAllMethods")}</option>
                {METHODS.map((method) => (
                  <option key={method} value={method}>
                    {t(METHOD_LABELS[method])}
                  </option>
                ))}
              </select>
            </label>
            <button className="btn light" type="button" onClick={shareLink}>
              <LinkIcon />
              {t("shareLink")}
            </button>
          </div>
          <Stats lang={lang} t={t} department={current.department} figures={figures} failed={file.status === "error"} />
          {updatedAt && now && <Freshness lang={lang} updatedAt={updatedAt} now={now} stale={stale} />}
        </div>
      </section>
      <div className="wrap split">
        <section className="card map-card" aria-labelledby="map-title">
          <div className="card-h">
            <h2 id="map-title">
              {current.department ? t("citMapDept", { d: current.department }) : t("citMapCountry")}
            </h2>
            <p>{current.department ? t("citMapSubDept") : t("citMapSubCountry")}</p>
          </div>
          {file.status === "error" ? (
            <div className="empty">
              <b>{t("citErrTitle")}</b>
              {t("citErrText")}
              <button className="btn" type="button" onClick={file.retry}>
                {t("retry")}
              </button>
            </div>
          ) : nothing ? (
            <div className="empty">
              <b>{t("citEmptyTitle")}</b>
              {t("citEmptyText")}
              <button
                className="btn light"
                type="button"
                onClick={clearFilters}
              >
                {t("citClearFilters")}
              </button>
            </div>
          ) : (
            <>
              <CitizenMap
                lang={lang}
                department={current.department}
                departments={figures?.departments ?? null}
                towns={figures?.towns ?? []}
                onSelect={(department) => navigate({ ...current, department })}
                onTown={(townIndex) => {
                  if (current.tab !== "towns") navigate({ ...current, tab: "towns" }, "replace");
                  setTownRequest((last) => ({ townIndex, seq: (last?.seq ?? 0) + 1 }));
                }}
              />
              {figures && current.department && !figures.scope.contracts && (
                <p className="note">{t("citNoTowns", { d: current.department })}</p>
              )}
              <Legend lang={lang} department={current.department} />
            </>
          )}
        </section>
        <CitizenRanking
          lang={lang}
          data={data}
          failed={file.status === "error"}
          department={current.department}
          method={current.method}
          tab={current.tab}
          country={figures?.country ?? null}
          townRequest={townRequest}
          onTab={(tab, mode) => tab !== current.tab && navigate({ ...current, tab }, mode)}
          onRetry={file.retry}
          onClearFilters={clearFilters}
        />
      </div>
      <Toast text={message.text} />
    </>
  );
}

type StatsProps = {
  lang: Lang;
  t: Translate;
  department: string;
  figures: { country: Figures; scope: Figures } | null;
  failed: boolean;
};

function Stats({ lang, t, department, figures, failed }: StatsProps) {
  if (!figures && !failed) {
    return (
      <>
        <p className="visually-hidden" role="status">
          {t("citLoading")}
        </p>
        <div className="stats" aria-hidden="true">
          {[0, 1, 2].map((k) => (
            <div key={k} className="skel">
              <i style={{ width: "60%" }} />
              <i style={{ width: "40%", height: 28 }} />
            </div>
          ))}
        </div>
      </>
    );
  }
  const scope = figures?.scope;
  const country = figures?.country;
  const insufficient = !!scope && !scope.enough;
  const vs = insufficient
    ? { text: t("citLegendNa"), above: false }
    : ((department && comparisonText(t, lang, scope?.share ?? null, country?.share ?? null)) || {
        text: t("citNationalAvg"),
        above: false,
      });
  return (
    <div className="stats" aria-live="polite">
      <div>
        <small>{t("citStSingle")}</small>
        <b className={insufficient ? "na" : "num"}>
          {insufficient ? t("lvlNa") : scope?.share == null ? "–" : formatPercent(scope.share, lang)}
        </b>
        <em className={vs.above ? "up" : undefined}>{vs.text}</em>
      </div>
      <div>
        <small>{t("citStMedian")}</small>
        <b className={insufficient ? "na" : "num"}>
          {insufficient ? t("lvlNa") : medianText(t, lang, scope?.median ?? null, "long")}
        </b>
        <em>{t("citStMedianNote")}</em>
      </div>
      <div>
        <small>{t("citStN")}</small>
        <b className="num">{scope ? formatInt(scope.contracts, lang) : "–"}</b>
        <em>{t("citStYears")}</em>
      </div>
    </div>
  );
}
