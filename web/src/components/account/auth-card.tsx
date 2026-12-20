"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { type MessageKey, translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { type AccountError, getAccount, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/account/account";
import { readSignInRequest, signInPath } from "@/lib/account/return-to";
import { localePath } from "@/lib/routes";
import { EyeIcon, MailIcon } from "../icons";
import { RichText } from "../rich-text";
import { useAccountState } from "./use-account-state";

type Mode = "sign-up" | "sign-in";
type CheckEmail = { email: string; reason: "sent" | "unverified" };

const ERROR_TEXT: Record<AccountError, MessageKey> = {
  "invalid-credentials": "authErrInvalid",
  "email-not-verified": "authErrUnknown",
  "password-too-short": "authErrPasswordShort",
  network: "authErrNetwork",
  "rate-limited": "authErrRateLimited",
  unknown: "authErrUnknown",
};

const RESEND_WAIT_MS = 60_000;

// An emailed link always lands on the profile: the business saves its search there right away, and the profile
// explains a link that expired.
const verifiedLanding = (lang: Lang) => localePath(lang, "/perfil");

export function AuthCard({ lang }: { lang: Lang }) {
  const t = translator(lang);
  const params = useSearchParams();
  const { returnTo, signUp, linkExpired } = readSignInRequest(params, lang);
  const state = useAccountState(lang);
  const [mode, setMode] = useState<Mode>(signUp ? "sign-up" : "sign-in");
  const [email, setEmail] = useState("");
  const [checkEmail, setCheckEmail] = useState<CheckEmail | null>(null);

  useEffect(() => {
    if (state.status === "signed-in") location.replace(returnTo);
  }, [state.status, returnTo]);

  function switchMode(next: Mode) {
    setMode(next);
    const from = params.get("volver") ?? "/";
    history.replaceState(history.state, "", signInPath(lang, from, { mode: next === "sign-up" ? "sign-up" : undefined }));
  }

  if (checkEmail) {
    return <CheckEmailCard lang={lang} {...checkEmail} onOtherEmail={() => setCheckEmail(null)} />;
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
      {linkExpired && mode === "sign-in" && (
        <p className="auth-note" role="status">
          {t("authLinkExpired")}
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
  mode: Mode;
  email: string;
  onEmail: (email: string) => void;
  returnTo: string;
  onCheckEmail: (check: CheckEmail) => void;
};

function AuthForm({ lang, mode, email, onEmail, returnTo, onCheckEmail }: FormProps) {
  const t = translator(lang);
  const signUp = mode === "sign-up";
  const [password, setPassword] = useState("");
  const [shown, setShown] = useState(false);
  const [consent, setConsent] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AccountError | null>(null);

  const passwordShort = signUp && password.length > 0 && password.length < MIN_PASSWORD_LENGTH;
  const showPasswordError = passwordShort && passwordTouched;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (signUp && !consent) return;
    if (passwordShort) {
      setPasswordTouched(true);
      return;
    }
    setBusy(true);
    setError(null);
    const address = email.trim();
    try {
      const account = await getAccount(lang);
      if (signUp) {
        const result = await account.signUp({ email: address, password, returnTo: verifiedLanding(lang) });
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
      <div className="field">
        <label htmlFor="email">{t("authEmail")}</label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          spellCheck={false}
          placeholder={t("authEmailPh")}
          required
          value={email}
          onChange={(e) => onEmail(e.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor="password">{t("authPassword")}</label>
        <div className="password">
          <input
            id="password"
            name="password"
            type={shown ? "text" : "password"}
            autoComplete={signUp ? "new-password" : "current-password"}
            required
            maxLength={MAX_PASSWORD_LENGTH}
            enterKeyHint={signUp ? undefined : "done"}
            aria-invalid={showPasswordError || undefined}
            aria-describedby={signUp ? "password-hint" : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onBlur={() => setPasswordTouched(true)}
          />
          <button
            type="button"
            className="reveal"
            aria-pressed={shown}
            aria-label={t(shown ? "authHidePassword" : "authShowPassword")}
            onClick={() => setShown(!shown)}
          >
            <EyeIcon crossed={shown} />
          </button>
        </div>
        {signUp && (
          <p id="password-hint" className={showPasswordError ? "hint bad" : "hint"} aria-live="polite">
            {t(showPasswordError ? "authErrPasswordShort" : "authPasswordHint")}
          </p>
        )}
      </div>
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

type CheckEmailProps = CheckEmail & { lang: Lang; onOtherEmail: () => void };

function CheckEmailCard({ lang, email, reason, onOtherEmail }: CheckEmailProps) {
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
      const result = await (await getAccount(lang)).resendVerification({ email, returnTo: verifiedLanding(lang) });
      if (!result.ok) return setError(result.error);
      setResent(true);
      setUntil(Date.now() + RESEND_WAIT_MS);
      setNow(Date.now());
    } catch {
      setError("network");
    }
  }

  return (
    <div className="auth-card centered">
      <div className="mail-ill">
        <MailIcon />
      </div>
      <h1 ref={heading} tabIndex={-1}>
        {t("checkTitle")}
      </h1>
      <p className="lead">
        <RichText template={t(reason === "sent" ? "checkSent" : "checkUnverified")} values={{ email: <b>{email}</b> }} />
      </p>
      <p className="small">{t("checkNotArrived")}</p>
      <div className="check-actions">
        <button type="button" className="btn sm light" disabled={wait > 0} onClick={resend}>
          {wait > 0 ? t("checkResendIn", { seconds: wait }) : t("checkResend")}
        </button>
        <button type="button" className="btn sm ghost" onClick={onOtherEmail}>
          {t("checkOtherEmail")}
        </button>
      </div>
      <p className="status" role="status">
        {resent ? t("checkResent") : error ? t(ERROR_TEXT[error]) : ""}
      </p>
    </div>
  );
}
