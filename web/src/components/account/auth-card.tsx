"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { type AccountError, getAccount } from "@/lib/account/account";
import { readSignInRequest, type SignInMode, signInPath, verifiedLanding } from "@/lib/account/return-to";
import { localePath } from "@/lib/routes";
import { RichText } from "../rich-text";
import { type CheckEmail, CheckEmailCard } from "./check-email-card";
import { EmailField } from "./email-field";
import { ERROR_TEXT } from "./error-text";
import { ForgotCard } from "./forgot-card";
import { PasswordField, passwordTooShort } from "./password-field";
import { useAccountState } from "./use-account-state";

export function AuthCard({ lang }: { lang: Lang }) {
  const t = translator(lang);
  const params = useSearchParams();
  const { returnTo, mode: requestedMode, emailConfirmed } = readSignInRequest(params, lang);
  const state = useAccountState(lang);
  const [mode, setMode] = useState<SignInMode>(requestedMode);
  const [email, setEmail] = useState("");
  const [checkEmail, setCheckEmail] = useState<CheckEmail | null>(null);

  useEffect(() => {
    if (state.status === "signed-in") location.replace(returnTo);
  }, [state.status, returnTo]);

  function switchMode(next: SignInMode) {
    setMode(next);
    const from = params.get("volver") ?? "/";
    history.replaceState(history.state, "", signInPath(lang, from, { mode: next }));
  }

  if (checkEmail) {
    return <CheckEmailCard lang={lang} {...checkEmail} returnTo={returnTo} onOtherEmail={() => setCheckEmail(null)} />;
  }

  if (mode === "forgot") {
    return (
      <ForgotCard
        lang={lang}
        email={email}
        onEmail={setEmail}
        returnTo={returnTo}
        onSent={() => setCheckEmail({ email: email.trim(), reason: "reset" })}
        onBack={() => switchMode("sign-in")}
      />
    );
  }

  return (
    <div className="auth-card">
      <h1>{t(mode === "sign-up" ? "authSignUpTitle" : "authSignInTitle")}</h1>
      <p className="lead">{t(mode === "sign-up" ? "authSignUpLead" : "authSignInLead")}</p>
      <div className="auth-tabs" role="group" aria-label={t("authModeLabel")}>
        <button type="button" aria-pressed={mode === "sign-up"} onClick={() => switchMode("sign-up")}>
          {t("authTabSignUp")}
        </button>
        <button type="button" aria-pressed={mode === "sign-in"} onClick={() => switchMode("sign-in")}>
          {t("authTabSignIn")}
        </button>
      </div>
      {emailConfirmed && mode === "sign-in" && (
        <p className="auth-note" role="status">
          {t("authEmailConfirmed")}
        </p>
      )}
      <AuthForm
        key={mode}
        lang={lang}
        mode={mode}
        email={email}
        onEmail={setEmail}
        returnTo={returnTo}
        onCheckEmail={setCheckEmail}
      />
      {mode === "sign-in" && (
        <p className="small">
          <button type="button" className="text-link" onClick={() => switchMode("forgot")}>
            {t("authForgot")}
          </button>
        </p>
      )}
      {mode === "sign-up" && (
        <div className="auth-why">
          <b>{t("authWhyTitle")}</b>
          <ul>
            <li>{t("authWhy1")}</li>
            <li>{t("authWhy2")}</li>
          </ul>
        </div>
      )}
    </div>
  );
}

type FormProps = {
  lang: Lang;
  mode: "sign-in" | "sign-up";
  email: string;
  onEmail: (email: string) => void;
  returnTo: string;
  onCheckEmail: (check: CheckEmail) => void;
};

function AuthForm({ lang, mode, email, onEmail, returnTo, onCheckEmail }: FormProps) {
  const t = translator(lang);
  const signUp = mode === "sign-up";
  const [password, setPassword] = useState("");
  const [consent, setConsent] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AccountError | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (signUp && !consent) return;
    if (signUp && passwordTooShort(password)) {
      setPasswordTouched(true);
      return;
    }
    setBusy(true);
    setError(null);
    const address = email.trim();
    try {
      const account = await getAccount(lang);
      if (signUp) {
        const result = await account.signUp({ email: address, password, returnTo: verifiedLanding(lang, returnTo) });
        if (result.ok) return onCheckEmail({ email: address, reason: "sent" });
        setError(result.error);
      } else {
        const result = await account.signIn({ email: address, password });
        if (result.ok) return location.assign(returnTo);
        if (result.error === "email-not-verified") return onCheckEmail({ email: address, reason: "unverified" });
        setError(result.error);
      }
    } catch {
      setError("network");
    }
    setBusy(false);
  }

  return (
    <form className="auth-form" onSubmit={submit}>
      <EmailField lang={lang} value={email} onChange={onEmail} />
      <PasswordField
        lang={lang}
        label={t("authPassword")}
        value={password}
        onChange={setPassword}
        isNew={signUp}
        touched={passwordTouched}
        onTouched={() => setPasswordTouched(true)}
      />
      {signUp && (
        <label className="consent">
          <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>
            <RichText
              template={t("authConsent")}
              values={{
                link: (
                  <Link href={localePath(lang, "/privacidad")} target="_blank">
                    {t("authConsentLink")}
                    <span className="visually-hidden"> {t("authOpensNewTab")}</span>
                  </Link>
                ),
              }}
            />
          </span>
        </label>
      )}
      {error && (
        <p className="form-error" role="alert">
          {t(ERROR_TEXT[error])}
        </p>
      )}
      {/* Stays focusable while consent is missing, so the checkbox's own validation message can say why. */}
      <button
        type="submit"
        className="btn block"
        disabled={busy}
        aria-disabled={(signUp && !consent) || undefined}
        aria-busy={busy || undefined}
      >
        {busy
          ? t(signUp ? "authSigningUp" : "authSigningIn")
          : t(signUp ? "authSignUpButton" : "authSignInButton")}
      </button>
    </form>
  );
}
