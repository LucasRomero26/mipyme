import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { formatInt } from "./format";
import type { Duration, OpenProcess } from "./open-processes-file";
import { processSlug } from "./routes";

// SECOP II's public process search, for processes published with only a login link.
export const SECOP_SEARCH_URL = "https://community.secop.gov.co/Public/Tendering/ContractNoticeManagement/Index";

// The people drawn on the competition card: one per usual bidder, up to five.
export const MAX_PEOPLE = 5;

export function findProcess(processes: OpenProcess[], slug: string): OpenProcess | null {
  return processes.find((p) => processSlug(p.id) === slug) ?? null;
}

export function durationLabel(duration: Duration | null, lang: Lang): string {
  const t = translator(lang);
  if (!duration) return t("unknownValue");
  const [amount, unit] = duration;
  const keys = {
    day: ["durationDay", "durationDays"],
    month: ["durationMonth", "durationMonths"],
    year: ["durationYear", "durationYears"],
  } as const;
  const [one, many] = keys[unit];
  return amount === 1 ? t(one) : t(many, { n: formatInt(amount, lang) });
}

export function peopleOn(medianBidders: number): number {
  return Math.min(MAX_PEOPLE, Math.max(1, Math.round(medianBidders)));
}
