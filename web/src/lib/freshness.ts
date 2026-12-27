import { TIME_ZONE } from "./format";

const DAY_MS = 24 * 60 * 60 * 1000;
export const DAILY_STALE_AFTER_MS = 2 * DAY_MS;
// The weekly run loads on Sundays, so two days of slack before the warning.
export const WEEKLY_STALE_AFTER_MS = 9 * DAY_MS;

export type DayRelation = "today" | "yesterday" | "earlier";

const bogotaDate = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });

function bogotaDayNumber(date: Date): number {
  return Date.parse(`${bogotaDate.format(date)}T00:00:00Z`) / DAY_MS;
}

export function dayRelation(at: Date, now: Date): DayRelation {
  const days = bogotaDayNumber(now) - bogotaDayNumber(at);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : "earlier";
}

export function isStale(updatedAt: Date, now: Date, maxAgeMs = DAILY_STALE_AFTER_MS): boolean {
  return now.getTime() - updatedAt.getTime() > maxAgeMs;
}

// Days since a day given as YYYY-MM-DD, by Bogotá's calendar.
export function daysSince(day: string, now: Date): number {
  return bogotaDayNumber(now) - Date.parse(`${day}T00:00:00Z`) / DAY_MS;
}

export function daysLeft(deadline: Date, now: Date): number {
  return Math.max(0, bogotaDayNumber(deadline) - bogotaDayNumber(now));
}
