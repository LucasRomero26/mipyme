import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";

type Props = {
  lang: Lang;
  value: string;
  // Left out where the address is settled, as on the page a reset link opens.
  onChange?: (email: string) => void;
  enterKeyHint?: "send";
};

export function EmailField({ lang, value, onChange, enterKeyHint }: Props) {
  const t = translator(lang);
  return (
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
        enterKeyHint={enterKeyHint}
        readOnly={!onChange}
        value={value}
        onChange={onChange && ((e) => onChange(e.target.value))}
      />
    </div>
  );
}
