import type { MessageKey } from "@/i18n/dictionaries";
import type { AccountError } from "@/lib/account/account";

export const ERROR_TEXT: Record<AccountError, MessageKey> = {
  "invalid-credentials": "authErrInvalid",
  "email-not-verified": "authErrUnknown",
  "password-too-short": "authErrPasswordShort",
  "link-expired": "resetExpiredLead",
  "signed-out": "authErrUnknown",
  "invalid-link": "stopInvalidText",
  network: "authErrNetwork",
  "rate-limited": "authErrRateLimited",
  unknown: "authErrUnknown",
};
