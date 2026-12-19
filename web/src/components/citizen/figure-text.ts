import type { Translate } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { BUCKETS, compareWithCountry } from "@/lib/citizen";
import { formatDecimal, formatInt, formatPercent } from "@/lib/format";

// The last bucket is "5 or more", so a median reaching it is only a lower bound: "4,5 o más" in a figure card,
// "4,5+" in a table column.
export function medianText(t: Translate, lang: Lang, median: number | null, style: "long" | "short"): string {
  if (median === null) return "–";
  const value = formatDecimal(median, lang);
  if (median <= BUCKETS - 1) return value;
  return style === "long" ? t("citMedianAtLeast", { n: value }) : t("citMedianPlus", { n: value });
}

// How a share compares with the country's, in whole points; null when either share is missing.
export function comparisonText(t: Translate, lang: Lang, share: number | null, country: number | null) {
  if (share === null || country === null) return null;
  const diff = compareWithCountry(share, country);
  const c = formatPercent(country, lang);
  if (diff === 0) return { text: t("citVsSame", { c }), above: false };
  return { text: t(diff > 0 ? "citVsUp" : "citVsDown", { n: Math.abs(diff), c }), above: diff > 0 };
}

export const contractsText = (t: Translate, lang: Lang, n: number) =>
  n === 1 ? t("citMiniContractsOne") : t("citMiniContracts", { n: formatInt(n, lang) });

// A share bar's filled width.
export const barWidth = (share: number) => `${(share * 100).toFixed(1)}%`;
