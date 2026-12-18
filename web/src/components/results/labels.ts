import { translator, type MessageKey } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import type { Level } from "@/lib/entity-indicators-file";
import { formatInt, formatTime } from "@/lib/format";
import { daysLeft } from "@/lib/freshness";

export const LEVEL_LABELS: Record<Level, MessageKey> = {
  low: "lvlLow",
  some: "lvlSome",
  high: "lvlHigh",
  insufficient: "lvlNa",
};

export function dueLabel(deadline: string, now: Date, lang: Lang): string {
  const t = translator(lang);
  const at = new Date(deadline);
  const days = daysLeft(at, now);
  if (days === 0) return t("closesTodayAt", { t: formatTime(at, lang) });
  return days === 1 ? t("closesTomorrow") : t("closesIn", { n: formatInt(days, lang) });
}
