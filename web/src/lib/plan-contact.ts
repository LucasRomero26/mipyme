// The official a planned purchase's entity names in its plan. It is read for one purchase at a time and kept only in
// that purchase's cached answer, never in the database, so contacts are shown on its page and never in bulk.
export type PlanContact = { name: string | null; phone: string | null; email: string | null };

export type PlanContactFile = { contact: PlanContact | null };

export const planContactUrl = (sector: string, id: string) => `/api/plan-contact/${sector}/${encodeURIComponent(id)}`;

// Planned purchase ids such as MarketplaceCO1662313085.
export const isPlannedPurchaseId = (id: string) => /^[A-Za-z0-9.-]{1,64}$/.test(id);

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function mailHref(email: string, subject: string | null): string | null {
  if (!EMAIL.test(email)) return null;
  return `mailto:${email}${subject ? `?subject=${encodeURIComponent(subject)}` : ""}`;
}

const MIN_DIAL_DIGITS = 7;

// SECOP writes an extension after a space ("6020000 12345"): the link dials the number, the text keeps both. Groups
// split by spaces ("+57 (602) 228-0000") are joined until they make a number.
export function telHref(phone: string): string | null {
  let number = "";
  for (const group of phone.trim().split(/\s+/)) {
    number += group.replace(/[^\d+]/g, "");
    if (number.replace("+", "").length >= MIN_DIAL_DIGITS) return `tel:${number}`;
  }
  return null;
}
