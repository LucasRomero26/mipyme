import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { cssVars } from "@/lib/css-vars";
import type { Competition } from "@/lib/entity-indicators-file";
import { formatDecimal, formatInt, formatPercent } from "@/lib/format";
import { MAX_PEOPLE, peopleOn } from "@/lib/process-detail";
import { RichText } from "../rich-text";
import { PersonIcon, WarnIcon } from "../icons";

// A null competition means no awarded process on record.
export type Figures = { status: "loading" } | { status: "error" } | { status: "ready"; competition: Competition | null };

type Props = {
  lang: Lang;
  entity: Figures;
  // Null when the process names no category.
  category: { label: string; figures: Figures } | null;
  onRetry: () => void;
  // The weekly figures are older than they should be.
  stale: boolean;
};

export function CompetitionCard({ lang, entity, category, onRetry, stale }: Props) {
  const t = translator(lang);
  const failed = entity.status === "error" || category?.figures.status === "error";
  return (
    <section className="card rv">
      <h2>{t("compTitle")}</h2>
      <p className="sub">{t("compSub")}</p>
      <div className="comp">
        <CompetitionRow lang={lang} title={t("compEntity")} figures={entity} />
        {category && (
          <CompetitionRow lang={lang} title={t("compCategory", { c: category.label })} figures={category.figures} />
        )}
      </div>
      {stale && (
        <p className="stale" role="status">
          <WarnIcon />
          <span>{t("staleCompetition")}</span>
        </p>
      )}
      {failed && (
        <button className="btn light sm" type="button" onClick={onRetry}>
          {t("retry")}
        </button>
      )}
    </section>
  );
}

function CompetitionRow({ lang, title, figures }: { lang: Lang; title: string; figures: Figures }) {
  const t = translator(lang);
  if (figures.status === "loading") {
    return (
      <div className="comp-row skel">
        <i style={{ width: "45%" }} />
        <i />
      </div>
    );
  }
  if (figures.status === "error") {
    return (
      <div className="comp-row insufficient">
        <h3>{title}</h3>
        <p>{t("compUnavailable")}</p>
      </div>
    );
  }
  const c = figures.competition;
  // The ETL marks too few contracts as insufficient data.
  if (!c || c.level === "insufficient" || c.medianBidders === null) {
    const contracts = c?.contracts ?? 0;
    const text = contracts === 0 ? t("compNone") : contracts === 1 ? t("compFewOne") : t("compFew", { n: formatInt(contracts, lang) });
    return (
      <div className="comp-row insufficient">
        <h3>{title}</h3>
        <div className="big">
          <b>{t("lvlNa")}</b>
        </div>
        <p>{text}</p>
      </div>
    );
  }
  const on = peopleOn(c.medianBidders);
  const median = c.medianBidders;
  return (
    <div className={`comp-row ${c.level}`}>
      <h3>{title}</h3>
      <div className="big">
        <b className="num">{formatPercent(c.singleBidder / c.contracts, lang)}</b>
        <span>{t("compAlone")}</span>
      </div>
      <div className="people" aria-hidden="true">
        {Array.from({ length: MAX_PEOPLE }, (_, k) => (
          <PersonIcon key={k} className={k < on ? "on" : undefined} style={cssVars({ k })} />
        ))}
      </div>
      <p>
        <RichText
          template={median === 1 ? t("compMedianOne") : t("compMedian")}
          values={{
            n: <b>{median === 1 ? t("compMedianOneValue") : t("compMedianValue", { n: formatDecimal(median, lang) })}</b>,
          }}
        />{" "}
        {t("compSample", { n: formatInt(c.contracts, lang) })}
      </p>
    </div>
  );
}

