import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";

export function ProfileUnavailable({ lang, onRetry }: { lang: Lang; onRetry: () => void }) {
  const t = translator(lang);
  return (
    <div className="save-error" role="alert">
      <p>{t("profLoadError")}</p>
      <button type="button" className="btn sm light" onClick={onRetry}>
        {t("retry")}
      </button>
    </div>
  );
}
