import { createClient } from "@aws-amplifygen3/backend-client-js";
import type { Lang } from "@/i18n/lang";
import { type Account, type AccountError, AUTH_STORAGE_KEY, type Result } from "./account";

type BackendError = { code?: string; status?: number } | null;

const ERRORS: Record<string, AccountError> = {
  INVALID_EMAIL_OR_PASSWORD: "invalid-credentials",
  EMAIL_NOT_VERIFIED: "email-not-verified",
  PASSWORD_TOO_SHORT: "password-too-short",
  INVALID_TOKEN: "link-expired",
  TOKEN_EXPIRED: "link-expired",
};

function toResult(error: BackendError): Result {
  if (!error) return { ok: true };
  if (error.status === 0) return { ok: false, error: "network" };
  if (error.status === 429) return { ok: false, error: "rate-limited" };
  return { ok: false, error: ERRORS[error.code ?? ""] ?? "unknown" };
}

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
      const { data } = await backend.auth.getSession();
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
  };
}
