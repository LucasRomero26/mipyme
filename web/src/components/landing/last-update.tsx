"use client";

import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { formatDayMonth, formatTime } from "@/lib/format";
import { dayRelation, isStale } from "@/lib/freshness";
import { useNow } from "@/lib/use-now";

export function LastUpdate({ updatedAt, lang }: { updatedAt: string; lang: Lang }) {
  const t = translator(lang);
  const now = useNow();
  const at = new Date(updatedAt);
  const time = formatTime(at, lang);
  const relation = now ? dayRelation(at, now) : "earlier";
  const label = relation === "today" ? t("today", { t: time }) : relation === "yesterday" ? t("yesterday", { t: time }) : t("onDate", { d: formatDayMonth(at, lang), t: time });

  return (
    <>
      <div className="v num">
        <time dateTime={updatedAt}>{label}</time>
      </div>
      {now && isStale(at, now) && (
        <p className="stale" role="status">
          {t("staleWarning")}
        </p>
      )}
    </>
  );
}
