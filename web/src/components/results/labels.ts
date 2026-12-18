import { translator, type MessageKey } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import type { Entity, Method } from "@/lib/open-processes-file";
import type { Level } from "@/lib/entity-indicators-file";
import { formatInt, formatMonth, formatTime } from "@/lib/format";
import { daysLeft } from "@/lib/freshness";
import type { ListedItem, Tab } from "@/lib/results";

export const LEVEL_LABELS: Record<Level, MessageKey> = {
  low: "lvlLow",
  some: "lvlSome",
  high: "lvlHigh",
  insufficient: "lvlNa",
};

export const METHOD_LABELS: Record<Method, MessageKey> = {
  minima_cuantia: "methodMinima",
  menor_cuantia: "methodMenor",
  subasta_inversa: "methodSubasta",
  licitacion_publica: "methodLicitacion",
  concurso_meritos: "methodConcurso",
};

// "Buga, Valle del Cauca", the town once when it names the department too, or null for a national entity.
export function placeOf(item: { entity: Entity; city: string | null }): string | null {
  if (item.entity.national) return null;
  const town = item.city === item.entity.department ? null : item.city;
  return [town, item.entity.department].filter(Boolean).join(", ") || null;
}

export function dueLabel(deadline: string, now: Date, lang: Lang): string {
  const t = translator(lang);
  const at = new Date(deadline);
  const days = daysLeft(at, now);
  if (days === 0) return t("closesTodayAt", { t: formatTime(at, lang) });
  return days === 1 ? t("closesTomorrow") : t("closesIn", { n: formatInt(days, lang) });
}

export function opensLabel(month: string, lang: Lang): string {
  return translator(lang)("opensIn", { m: formatMonth(month, lang) });
}

// When an open process closes, or when a planned purchase is expected to open.
export function whenLabel(item: ListedItem, now: Date, lang: Lang): string {
  return item.kind === "open" ? dueLabel(item.deadline, now, lang) : opensLabel(item.month, lang);
}

type TabText = Record<
  | "tab"
  | "sortDue"
  | "count"
  | "countOne"
  | "townCount"
  | "townCountOne"
  | "emptyTitle"
  | "emptyCategory"
  | "emptyFilters"
  | "emptyNone"
  | "errTitle"
  | "note",
  MessageKey
>;

// The messages that name what a tab lists: open contracts or planned purchases.
export const TAB_TEXT: Record<Tab, TabText> = {
  open: {
    tab: "tabOpen",
    sortDue: "sortDue",
    count: "resultCount",
    countOne: "resultCountOne",
    townCount: "tipOpen",
    townCountOne: "tipOpenOne",
    emptyTitle: "emptyTitle",
    emptyCategory: "emptyCategory",
    emptyFilters: "emptyFilters",
    emptyNone: "emptyNone",
    errTitle: "errTitle",
    note: "notePdf",
  },
  planned: {
    tab: "tabPlanned",
    sortDue: "sortMonth",
    count: "resultCountPlanned",
    countOne: "resultCountPlannedOne",
    townCount: "tipPlanned",
    townCountOne: "tipPlannedOne",
    emptyTitle: "emptyTitlePlanned",
    emptyCategory: "emptyCategoryPlanned",
    emptyFilters: "emptyFiltersPlanned",
    // The tab always has a category, so this one is never reached.
    emptyNone: "emptyTitlePlanned",
    errTitle: "errTitlePlanned",
    note: "plannedNote",
  },
};

// "1 open contract", "4 open contracts", "4 planned"...: a count of what the tab lists.
export function countLabel(kind: Tab, count: number, lang: Lang, unit: "list" | "town" = "list"): string {
  const t = translator(lang);
  const text = TAB_TEXT[kind];
  const [many, one] = unit === "list" ? [text.count, text.countOne] : [text.townCount, text.townCountOne];
  return count === 1 ? t(one) : t(many, { n: formatInt(count, lang) });
}
