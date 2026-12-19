import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { cssVars } from "@/lib/css-vars";
import { formatInt } from "@/lib/format";
import type { FrequentWinners } from "@/lib/sector-indicators-file";
import { EmptyNote } from "./empty-note";

// `found` is null when the entity signed fewer than 5 contracts of the family with companies.
export type WinnersFigures =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; found: FrequentWinners | null };

type Props = { lang: Lang; category: string; figures: WinnersFigures; onRetry: () => void };

export function WinnersCard({ lang, category, figures, onRetry }: Props) {
  const t = translator(lang);
  const found = figures.status === "ready" ? figures.found : null;
  return (
    <section className="card rv">
      <div className="card-h">
        <div>
          <h2>{t("winTitle")}</h2>
          <p className="sub">{t("winSub", { c: category })}</p>
        </div>
        {figures.status === "ready" && !found && <span className="pill">{t("lvlNa")}</span>}
      </div>
      {figures.status === "loading" && (
        <div className="skel">
          <i />
          <i style={{ width: "70%" }} />
        </div>
      )}
      {figures.status === "error" && (
        <EmptyNote retry={{ label: t("retry"), run: onRetry }}>{t("winUnavailable")}</EmptyNote>
      )}
      {figures.status === "ready" && !found && <EmptyNote>{t("winNone")}</EmptyNote>}
      {found && (
        <>
          {/* The list style is removed, so the role is restored for screen readers that drop it. */}
          <ol className="wins" role="list">
            {found.winners.map(([company, won], k) => (
              <li key={k}>
                <b>{company}</b>
                <span className="num">{won === 1 ? t("winCountOne") : t("winCount", { n: formatInt(won, lang) })}</span>
                <i aria-hidden="true" style={cssVars({ k, v: `${(won / found.contracts) * 100}%` })} />
              </li>
            ))}
          </ol>
          <p className="note">{t("winSample", { n: formatInt(found.contracts, lang) })}</p>
          <p className="note">{t("winNote")}</p>
        </>
      )}
    </section>
  );
}
