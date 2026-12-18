import { intlLocale, type Lang } from "@/i18n/lang";

export const TIME_ZONE = "America/Bogota";

export function formatInt(value: number, lang: Lang): string {
  return new Intl.NumberFormat(intlLocale(lang)).format(Math.round(value));
}

export function formatPercent(share: number, lang: Lang): string {
  return new Intl.NumberFormat(intlLocale(lang), { style: "percent", maximumFractionDigits: 0 }).format(share);
}

export function formatTrillions(trillions: number, lang: Lang): string {
  const n = new Intl.NumberFormat(intlLocale(lang), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(trillions);
  return lang === "es" ? `$${n} billones` : `COP ${n}T`;
}

export function formatCop(value: number, lang: Lang): string {
  if (lang === "en") {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "COP",
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(value);
  }
  if (value >= 1e12) return formatTrillions(value / 1e12, "es");
  const millions = new Intl.NumberFormat("es-CO", { maximumFractionDigits: value < 1e8 ? 1 : 0 }).format(value / 1e6);
  return `$${millions} M`;
}

export function formatTime(date: Date, lang: Lang): string {
  return new Intl.DateTimeFormat(intlLocale(lang), { hour: "numeric", minute: "2-digit", timeZone: TIME_ZONE }).format(date);
}

export function formatDayMonth(date: Date, lang: Lang): string {
  return new Intl.DateTimeFormat(intlLocale(lang), { day: "numeric", month: "short", timeZone: TIME_ZONE }).format(date);
}

export function formatShortMonth(monthIndex: number, year: number, lang: Lang): string {
  return new Intl.DateTimeFormat(intlLocale(lang), { month: "short", timeZone: "UTC" })
    .format(new Date(Date.UTC(year, monthIndex, 15)))
    .replace(".", "");
}

// A planned purchase's month, given as YYYY-MM: "febrero de 2027", "February 2027".
export function formatMonth(month: string, lang: Lang): string {
  const [year, number] = month.split("-").map(Number);
  return new Intl.DateTimeFormat(intlLocale(lang), { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(year, number - 1, 15)),
  );
}

// "22 de diciembre" and "martes, 9:00 a. m.", in Bogotá time whatever the visitor's clock says.
export function closingParts(deadline: string, lang: Lang): [day: string, when: string] {
  const at = new Date(deadline);
  const locale = intlLocale(lang);
  const day = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", timeZone: TIME_ZONE }).format(at);
  const when = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    hour: "numeric",
    minute: "2-digit",
    timeZone: TIME_ZONE,
  }).format(at);
  return [day, when.charAt(0).toUpperCase() + when.slice(1)];
}

// A published day given as YYYY-MM-DD: "15 de diciembre de 2026", "December 15, 2026".
export function formatDay(day: string, lang: Lang): string {
  const [year, month, date] = day.split("-").map(Number);
  return new Intl.DateTimeFormat(intlLocale(lang), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(year, month - 1, date)),
  );
}

// A median can fall between two counts, such as 2.5 bidders.
export function formatDecimal(value: number, lang: Lang): string {
  return new Intl.NumberFormat(intlLocale(lang), { maximumFractionDigits: 1 }).format(value);
}

// This month in Bogotá as YYYY-MM, the form planned purchases give their month in.
export function bogotaMonth(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit" }).format(now);
}
