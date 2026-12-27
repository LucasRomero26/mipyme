"use client";

import { type FormEvent, useState, useSyncExternalStore } from "react";
import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { type AccountError, getAccount } from "@/lib/account/account";
import { readResetLink, type ResetLink, signInPath } from "@/lib/account/return-to";
import { type CheckEmail, CheckEmailCard } from "./check-email-card";
import { EmailField } from "./email-field";
import { ERROR_TEXT } from "./error-text";
import { ForgotCard } from "./forgot-card";
import { PasswordField, passwordTooShort } from "./password-field";

const subscribeToNothing = () => () => {};

export function NewPasswordView({ lang }: { lang: Lang }) {
  const t = translator(lang);
  // The address comes in the fragment, which only the browser knows.
  const href = useSyncExternalStore(subscribeToNothing, () => location.href, () => null);
  if (href === null) {
    return (
      <p className="auth-card" role="status">
        {t("newPassLoading")}
      </p>
    );
  }
  return <NewPassword lang={lang} {...readResetLink(href, lang)} />;
}

function NewPassword({ lang, email: linkEmail, token, returnTo }: ResetLink & { lang: Lang }) {
  const [email, setEmail] = useState(linkEmail);
  const [linkExpired, setLinkExpired] = useState(false);
  const [checkEmail, setCheckEmail] = useState<CheckEmail | null>(null);
  const toSignIn = () => location.assign(signInPath(lang, returnTo));

  if (checkEmail) {
    return <CheckEmailCard lang={lang} {...checkEmail} returnTo={returnTo} onOtherEmail={toSignIn} />;
  }
  if (token === null || linkExpired) {
    return (
      <ForgotCard
        lang={lang}
        email={email}
        onEmail={setEmail}
        returnTo={returnTo}
        linkExpired
        onSent={() => setCheckEmail({ email: email.trim(), reason: "reset" })}
        onBack={toSignIn}
      />
    );
  }
  return (
    <NewPasswordForm
      lang={lang}
      email={linkEmail}
      token={token}
      returnTo={returnTo}
      onLinkExpired={() => setLinkExpired(true)}
      onUnverified={() => setCheckEmail({ email: linkEmail, reason: "unverified" })}
      onSignIn={toSignIn}
    />
  );
}

type FormProps = {
  lang: Lang;
  email: string;
  token: string;
  returnTo: string;
  onLinkExpired: () => void;
  onUnverified: () => void;
  onSignIn: () => void;
};

function NewPasswordForm({ lang, email, token, returnTo, onLinkExpired, onUnverified, onSignIn }: FormProps) {
  const t = translator(lang);
  const [password, setPassword] = useState("");
  const [touched, setTouched] = useState(false);
  // The link works once: when only the sign-in after the change failed, trying again must not spend it again.
  const [changed, setChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AccountError | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (passwordTooShort(password)) {
      setTouched(true);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const account = await getAccount(lang);
      if (!changed) {
        const reset = await account.resetPassword({ token, password });
        if (!reset.ok) {
          if (reset.error === "link-expired") return onLinkExpired();
          setError(reset.error);
          return setBusy(false);
        }
        setChanged(true);
      }
      const signIn = await account.signIn({ email, password });
      if (signIn.ok) return location.assign(returnTo);
      if (signIn.error === "email-not-verified") return onUnverified();
      setError(signIn.error);
    } catch {
      setError("network");
    }
    setBusy(false);
  }

  return (
    <div className="auth-card">
      <h1>{t("newPassTitle")}</h1>
      <p className="lead">{t(changed ? "newPassChanged" : "newPassLead")}</p>
      <form className="auth-form" onSubmit={submit}>
        <EmailField lang={lang} value={email} />
        <PasswordField
          lang={lang}
          label={t("newPassLabel")}
          value={password}
          onChange={setPassword}
          isNew
          touched={touched}
          onTouched={() => setTouched(true)}
          readOnly={changed}
        />
        {error && (
          <p className="form-error" role="alert">
            {t(ERROR_TEXT[error])}
          </p>
        )}
        <button type="submit" className="btn block" disabled={busy} aria-busy={busy || undefined}>
          {busy ? t(changed ? "authSigningIn" : "newPassSaving") : t(changed ? "authSignInButton" : "newPassButton")}
        </button>
      </form>
      {changed && (
        <p className="small">
          <button type="button" className="text-link" onClick={onSignIn}>
            {t("forgotBack")}
          </button>
        </p>
      )}
    </div>
  );
}
