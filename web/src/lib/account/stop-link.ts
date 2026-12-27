import { createHmac, timingSafeEqual } from "node:crypto";

// Whether the ETL signed this account's link to stop its alerts (etl/src/mipyme_etl/stop_link.py). The link works
// without signing in, so the signature is what keeps anyone from stopping someone else's alerts.
export function isStopLinkSigned(account: string, signature: string, secret: string): boolean {
  const expected = Buffer.from(createHmac("sha256", secret).update(`unsubscribe:${account}`).digest("base64url"));
  const given = Buffer.from(signature);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
