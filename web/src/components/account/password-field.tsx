"use client";

import { useState } from "react";
import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/account/account";
import { EyeIcon } from "../icons";

export const passwordTooShort = (password: string) => password.length > 0 && password.length < MIN_PASSWORD_LENGTH;

type Props = {
  lang: Lang;
  label: string;
  value: string;
  onChange: (password: string) => void;
  // A new password shows the length rule, as an error once the business has left the field or tried to submit.
  isNew: boolean;
  touched: boolean;
  onTouched: () => void;
  readOnly?: boolean;
};

export function PasswordField({ lang, label, value, onChange, isNew, touched, onTouched, readOnly }: Props) {
  const t = translator(lang);
  const [shown, setShown] = useState(false);
  const showError = isNew && touched && passwordTooShort(value);

  return (
    <div className="field">
      <label htmlFor="password">{label}</label>
      <div className="password">
        <input
          id="password"
          name="password"
          type={shown ? "text" : "password"}
          autoComplete={isNew ? "new-password" : "current-password"}
          required
          readOnly={readOnly}
          maxLength={MAX_PASSWORD_LENGTH}
          enterKeyHint={isNew ? undefined : "done"}
          aria-invalid={showError || undefined}
          aria-describedby={isNew ? "password-hint" : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onTouched}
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
      {isNew && (
        <p id="password-hint" className={showError ? "hint bad" : "hint"} aria-live="polite">
          {t(showError ? "authErrPasswordShort" : "authPasswordHint")}
        </p>
      )}
    </div>
  );
}
