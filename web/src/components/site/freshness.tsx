import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { formatDayMonth, formatTime } from "@/lib/format";
import { dayRelation } from "@/lib/freshness";

export function Freshness({ lang, updatedAt, now, stale }: { lang: Lang; updatedAt: string; now: Date; stale: boolean }) {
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
