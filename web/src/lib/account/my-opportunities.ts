import type { Lang } from "@/i18n/lang";
import { daysSince } from "@/lib/freshness";
import type { OpenProcess } from "@/lib/open-processes-file";
import { localePath } from "@/lib/routes";

const PROFILE_PARAM = "perfil";
const MY_PROFILE = "mio";
const NEW_FOR_DAYS = 7;

// The search asked to open with the signed-in account's profile, for links that don't know what the profile says.
export const opportunitiesPath = (lang: Lang): string => `${localePath(lang, "/buscar")}?${PROFILE_PARAM}=${MY_PROFILE}`;

export const asksForMyOpportunities = (params: URLSearchParams): boolean => params.get(PROFILE_PARAM) === MY_PROFILE;

// A week rather than today: datos.gov.co shows a process two or three days after it is published, so today's count
// would always be zero.
export function countNew(processes: Pick<OpenProcess, "published">[], now: Date): number {
  return processes.filter(({ published }) => published !== null && daysSince(published, now) < NEW_FOR_DAYS).length;
}
