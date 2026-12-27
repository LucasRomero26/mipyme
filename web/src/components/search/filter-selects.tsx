import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { DEPARTMENTS } from "@/lib/departments";
import { formatCop } from "@/lib/format";
import { type Amount, AMOUNTS } from "@/lib/results";

const AMOUNT_OPTIONS: Amount[] = ["", "s", "m", "l"];

// The search's region and amount fields, sent as r and a, shared by every form that asks for them.
export function RegionSelect({ lang, id, defaultValue }: { lang: Lang; id: string; defaultValue: string }) {
  return (
    <select id={id} name="r" defaultValue={defaultValue}>
      <option value="">{translator(lang)("allCountry")}</option>
      {DEPARTMENTS.map((d) => (
        <option key={d}>{d}</option>
      ))}
    </select>
  );
}

export function AmountSelect({ lang, id, defaultValue }: { lang: Lang; id: string; defaultValue: Amount }) {
  return (
    <select id={id} name="a" defaultValue={defaultValue}>
      {AMOUNT_OPTIONS.map((a) => (
        <option key={a} value={a}>
          {amountLabel(a, lang)}
        </option>
      ))}
    </select>
  );
}

export function amountLabel(amount: Amount, lang: Lang): string {
  const t = translator(lang);
  if (!amount) return t("amtAny");
  const [low, high] = AMOUNTS[amount].map((v) => (Number.isFinite(v) ? formatCop(v, lang) : ""));
  if (amount === "s") return t("amtUpTo", { v: high });
  if (amount === "l") return t("amtOver", { v: low });
  return t("amtBetween", { a: low, b: high });
}
