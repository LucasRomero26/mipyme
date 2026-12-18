import { dictionaries, translator } from "@/i18n/dictionaries";
import { intlLocale, type Lang } from "@/i18n/lang";
import { formatCop, formatInt } from "@/lib/format";
import type { Method } from "@/lib/open-processes-file";
import { bandPositions, type ReferencePrice, verdictOf, type Verdict } from "@/lib/reference-price";
import { PriceBand } from "../price-band";
import { METHOD_LABELS } from "../results/labels";
import { RichText } from "../rich-text";

// `found` is null when neither the category nor its family has enough contracts with this method.
export type PriceFigures =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; found: { price: ReferencePrice; family: boolean } | null };

export type ValueLabel = "pbThis" | "pbThisPlanned";

type Props = {
  lang: Lang;
  category: string;
  method: Method;
  // Null when the process publishes no base price.
  value: number | null;
  // What the pin on the item's own value says: "This process" or "This purchase".
  valueLabel: ValueLabel;
  figures: PriceFigures;
  onRetry: () => void;
};

const VERDICT_TEXT = { below: "verdictBelow", within: "verdictWithin", above: "verdictAbove" } as const;

export function PriceCard({ lang, category, method, value, valueLabel, figures, onRetry }: Props) {
  const t = translator(lang);
  const cop = (v: number) => formatCop(v, lang);
  const found = figures.status === "ready" ? figures.found : null;
  const verdict: Verdict | null = found && value !== null ? verdictOf(found.price, value) : null;
  const m = t(METHOD_LABELS[method]).toLocaleLowerCase(intlLocale(lang));
  return (
    <section className="card rv price">
      <div className="card-h">
        <div>
          <h2>{t("priceTitle")}</h2>
          <p className="sub">{t(found?.family ? "priceSubFamily" : "priceSub", { c: category, m })}</p>
        </div>
        {verdict && <span className={`pill verdict ${verdict}`}>{t(VERDICT_TEXT[verdict])}</span>}
        {figures.status === "ready" && !found && <span className="pill">{t("lvlNa")}</span>}
      </div>
      {figures.status === "loading" && (
        <div className="skel">
          <i style={{ height: 34 }} />
          <i style={{ width: "70%" }} />
        </div>
      )}
      {figures.status === "error" && (
        <>
          <p className="note">{t("priceUnavailable")}</p>
          <button className="btn light sm" type="button" onClick={onRetry}>
            {t("retry")}
          </button>
        </>
      )}
      {figures.status === "ready" && !found && <p className="note">{t("priceNone")}</p>}
      {found && <Band lang={lang} price={found.price} value={value} valueLabel={valueLabel} />}
      {found && (
        <>
          <p className="note">
            <RichText
              template={dictionaries[lang].priceNote}
              values={{
                lo: <b className="num">{cop(found.price.p25)}</b>,
                hi: <b className="num">{cop(found.price.p75)}</b>,
                mid: <b className="num">{cop(found.price.median)}</b>,
              }}
            />
          </p>
          <p className="note">{t("priceSample", { n: formatInt(found.price.contracts, lang) })}</p>
          {found.family && <p className="note">{t("priceFamily")}</p>}
          {value === null && <p className="note">{t("priceNoValue")}</p>}
        </>
      )}
    </section>
  );
}

type BandProps = { lang: Lang; price: ReferencePrice; value: number | null; valueLabel: ValueLabel };

function Band({ lang, price, value, valueLabel }: BandProps) {
  const t = translator(lang);
  const cop = (v: number) => formatCop(v, lang);
  const pinned = value ?? price.median;
  const { lo, hi, at } = bandPositions(price, pinned);
  return (
    <PriceBand
      low={lo}
      high={hi}
      at={at}
      typicalLabel={t(value === null ? "pbTypical" : valueLabel)}
      typical={cop(pinned)}
      lowLabel={t("pbLow")}
      rangeLabel={t("rangeLabel")}
      highLabel={t("pbHigh")}
      lowTick={cop(price.p25)}
      highTick={cop(price.p75)}
    />
  );
}
