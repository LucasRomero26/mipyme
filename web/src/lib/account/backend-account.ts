import { createClient } from "@aws-amplifygen3/backend-client-js";
import type { Lang } from "@/i18n/lang";
import { type Account, type AccountError, AUTH_STORAGE_KEY, type Result } from "./account";
import type { SearchProfile } from "./search-profile";
import { STOP_ALERTS_URL, stopLinkSearch } from "./stop-alerts";

type BackendError = { code?: string; status?: number } | null;

const ERRORS: Record<string, AccountError> = {
  INVALID_EMAIL_OR_PASSWORD: "invalid-credentials",
  EMAIL_NOT_VERIFIED: "email-not-verified",
  PASSWORD_TOO_SHORT: "password-too-short",
  INVALID_TOKEN: "link-expired",
  TOKEN_EXPIRED: "link-expired",
};

function toResult(error: BackendError): Result {
  return error ? { ok: false, error: toAccountError(error) } : { ok: true };
}

function toAccountError({ code, status }: NonNullable<BackendError>): AccountError {
  if (status === 0) return "network";
  if (status === 429) return "rate-limited";
  return ERRORS[code ?? ""] ?? "unknown";
}

const PROFILES = "search_profiles";
type ProfileRow = Pick<SearchProfile, "category" | "region" | "amount" | "alerts"> & { low_only: boolean };

const absolute = (path: string) => new URL(path, location.origin).href;

// The browser's client for the Amplify backend, with the publishable key the build inlines. The backend writes its
// emails and error messages in the page's language. A page that opens with an emailed link's code redeems it here.
export function createBackendAccount(lang: Lang): Account {
  const backend = createClient(process.env.AMPLIFY_BACKEND_URL!, process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY!, {
    // Token mode keeps the session where mayBeSignedIn looks for it, on the local stack (same host) as when deployed.
    auth: { authMode: "token", locale: lang, storageKey: AUTH_STORAGE_KEY },
  });

  return {
    async currentUser() {
      const { data, error } = await backend.auth.getSession();
      if (error) throw error;
      const user = data.session?.user;
      return user ? { id: user.id, email: user.email ?? "" } : null;
    },

    async signUp({ email, password, returnTo }) {
      const { error } = await backend.auth.signUp.email({ email, password, callbackURL: absolute(returnTo) });
      return toResult(error);
    },

    async signIn({ email, password }) {
      const { error } = await backend.auth.signIn.email({ email, password });
      return toResult(error);
    },

    async signOut() {
      await backend.auth.signOut();
    },

    async resendVerification({ email, returnTo }) {
      const { error } = await backend.auth.resendVerificationEmail({ email, callbackURL: absolute(returnTo) });
      return toResult(error);
    },

    async requestPasswordReset({ email, returnTo }) {
      const { error } = await backend.auth.requestPasswordReset({ email, redirectTo: absolute(returnTo) });
      return toResult(error);
    },

    async resetPassword({ token, password }) {
      const { error } = await backend.auth.resetPassword({ token, newPassword: password });
      return toResult(error);
    },

    // Row level security narrows both calls to the signed-in account's row.
    async readProfile() {
      const { data, error, status } = await backend
        .from(PROFILES)
        .select("category, region, amount, low_only, alerts")
        .maybeSingle<ProfileRow>();
      if (error) return { ok: false, error: toAccountError({ code: error.code, status }) };
      if (!data) return { ok: true, profile: null };
      const { low_only: lowOnly, ...rest } = data;
      return { ok: true, profile: { ...rest, lowOnly } };
    },

    async saveProfile({ lowOnly, ...rest }) {
      const { error, status } = await backend
        .from(PROFILES)
        .upsert({ ...rest, low_only: lowOnly, lang }, { onConflict: "account_id" });
      return toResult(error && { code: error.code, status });
    },

    async deleteAccount() {
      const { data, error } = await backend.auth.getSession();
      if (error) return toResult(error);
      if (!data.session) return { ok: false, error: "signed-out" };
      const response = await fetch("/api/account", {
        method: "DELETE",
        headers: { authorization: `Bearer ${data.session.access_token}` },
      });
      if (response.status === 401) return { ok: false, error: "signed-out" };
      return toResult(response.ok ? null : { status: response.status });
    },

    async stopAlerts(link) {
      const response = await fetch(STOP_ALERTS_URL + stopLinkSearch(link), { method: "POST" });
      if (response.status === 400) return { ok: false, error: "invalid-link" };
      return toResult(response.ok ? null : { status: response.status });
    },
  };
}
