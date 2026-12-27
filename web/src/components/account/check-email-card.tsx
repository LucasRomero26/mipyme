"use client";

import { useEffect, useRef, useState } from "react";
import { type MessageKey, translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { type AccountError, getAccount } from "@/lib/account/account";
import { newPasswordPath, verifiedLanding } from "@/lib/account/return-to";
import { ERROR_TEXT } from "./error-text";

const RESEND_WAIT_MS = 60_000;

type Reason = "sent" | "unverified" | "reset";

const TEXT: Record<Reason, { lead: MessageKey; help: MessageKey; resent: MessageKey }> = {
  sent: { lead: "checkSent", help: "checkNotArrived", resent: "checkResent" },
  unverified: { lead: "checkUnverified", help: "checkNotArrived", resent: "checkResent" },
  reset: { lead: "checkReset", help: "checkResetNotArrived", resent: "checkResetResent" },
};

export type CheckEmail = { email: string; reason: Reason };

type CheckEmailProps = CheckEmail & { lang: Lang; returnTo: string; onOtherEmail: () => void };

export function CheckEmailCard({ lang, email, reason, returnTo, onOtherEmail }: CheckEmailProps) {
  const t = translator(lang);
  const heading = useRef<HTMLHeadingElement>(null);
  const [until, setUntil] = useState(() => Date.now() + RESEND_WAIT_MS);
  const [now, setNow] = useState(() => Date.now());
  const [resent, setResent] = useState(false);
  const [error, setError] = useState<AccountError | null>(null);

  useEffect(() => heading.current?.focus(), []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const wait = Math.max(0, Math.ceil((until - now) / 1000));

  async function resend() {
    setError(null);
    setResent(false);
    try {
      const account = await getAccount(lang);
      const result =
        reason === "reset"
          ? await account.requestPasswordReset({ email, returnTo: newPasswordPath(lang, email, returnTo) })
          : await account.resendVerification({ email, returnTo: verifiedLanding(lang, returnTo) });
      if (!result.ok) return setError(result.error);
      setResent(true);
      setUntil(Date.now() + RESEND_WAIT_MS);
      setNow(Date.now());
    } catch {
      setError("network");
    }
  }

  return (
    <div className="auth-card">
      <h1 ref={heading} tabIndex={-1}>
        {t("checkTitle")}
      </h1>
      <p className="lead">{t(TEXT[reason].lead)}</p>
      <p className="sent-to">{email}</p>
      <p className="small">{t(TEXT[reason].help)}</p>
      <div className="check-actions">
        <button type="button" className="btn sm light" disabled={wait > 0} onClick={resend}>
          {wait > 0 ? t("checkResendIn", { seconds: wait }) : t("checkResend")}
        </button>
        <button type="button" className="btn sm ghost" onClick={onOtherEmail}>
          {t("checkOtherEmail")}
        </button>
      </div>
      <p className="status" role="status">
        {resent ? t(TEXT[reason].resent) : error ? t(ERROR_TEXT[error]) : ""}
      </p>
    </div>
  );
}
