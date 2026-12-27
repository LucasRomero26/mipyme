import type { Lang } from "@/i18n/lang";
import { localePath } from "@/lib/routes";

export const STOP_ALERTS_URL = "/api/alerts/stop";

// What an alert's link to stop them carries; the ETL writes it (etl/src/mipyme_etl/stop_link.py).
export type StopLink = { account: string; signature: string };

export function readStopLink(params: URLSearchParams): StopLink | null {
  const account = params.get("cuenta");
  const signature = params.get("firma");
  return account && signature ? { account, signature } : null;
}

export function stopLinkSearch({ account, signature }: StopLink): string {
  return `?${new URLSearchParams({ cuenta: account, firma: signature })}`;
}

export function stopAlertsPath(lang: Lang, link: StopLink): string {
  return localePath(lang, "/dejar-alertas") + stopLinkSearch(link);
}
