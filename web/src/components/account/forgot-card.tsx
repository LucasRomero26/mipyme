"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { type AccountError, getAccount } from "@/lib/account/account";
import { newPasswordPath } from "@/lib/account/return-to";
import { EmailField } from "./email-field";
import { ERROR_TEXT } from "./error-text";

type Props = {
  lang: Lang;
  email: string;
  onEmail: (email: string) => void;
  // Where the business goes on to once it has set the new password.
  returnTo: string;
  // The business came from a reset link that no longer works.
  linkExpired?: boolean;
  onSent: () => void;
  onBack: () => void;
};

export function ForgotCard({ lang, email, onEmail, returnTo, linkExpired, onSent, onBack }: Props) {
  const t = translator(lang);
  const heading = useRef<HTMLHeadingElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AccountError | null>(null);

  useEffect(() => heading.current?.focus(), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const address = email.trim();
    try {
      const account = await getAccount(lang);
      const result = await account.requestPasswordReset({
        email: address,
        returnTo: newPasswordPath(lang, address, returnTo),
      });
      if (result.ok) return onSent();
      setError(result.error);
    } catch {
      setError("network");
    }
    setBusy(false);
  }

  return (
    <div className="auth-card">
      <h1 ref={heading} tabIndex={-1}>
        {t(linkExpired ? "resetExpiredTitle" : "forgotTitle")}
      </h1>
      <p className="lead">{t(linkExpired ? "resetExpiredLead" : "forgotLead")}</p>
      <form className="auth-form" onSubmit={submit}>
        <EmailField lang={lang} value={email} onChange={onEmail} enterKeyHint="send" />
        {error && (
          <p className="form-error" role="alert">
            {t(ERROR_TEXT[error])}
          </p>
        )}
        <button type="submit" className="btn block" disabled={busy} aria-busy={busy || undefined}>
          {t(busy ? "forgotSending" : "forgotButton")}
        </button>
      </form>
      <p className="small">
        <button type="button" className="text-link" onClick={onBack}>
          {t("forgotBack")}
        </button>
      </p>
    </div>
  );
}
