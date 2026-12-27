import Link from "next/link";
import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { profilePath } from "@/lib/account/return-to";
import { filterSearch } from "@/lib/account/search-profile";
import { formatInt } from "@/lib/format";
import type { Query } from "@/lib/results";
import { RichText } from "../rich-text";
import { amountLabel } from "../search/filter-selects";

type GreetingProps = {
  lang: Lang;
  query: Query;
  categoryLabel: string;
  // null while the processes load, or when they can't be.
  newCount: number | null;
};

// Shown over the search that is the business's own profile.
export function OpportunitiesGreeting({ lang, query, categoryLabel, newCount }: GreetingProps) {
  const t = translator(lang);
  const chips = [
    categoryLabel,
    query.region || t("allCountry"),
    query.amount && amountLabel(query.amount, lang),
    query.lowOnly && t("lowOnly"),
  ].filter(Boolean);

  return (
    <section className="mine" aria-labelledby="mine-title">
      <div className="mine-text">
        <h2 id="mine-title">{t("oppTitle")}</h2>
        <p>{newCount === null ? "\u00a0" : <NewCount lang={lang} count={newCount} />}</p>
        <ul className="mine-chips">
          {chips.map((chip) => (
            <li key={String(chip)}>{chip}</li>
          ))}
        </ul>
      </div>
      <Link className="btn sm light" href={profilePath(lang)}>
        {t("oppEdit")}
      </Link>
    </section>
  );
}

function NewCount({ lang, count }: { lang: Lang; count: number }) {
  const t = translator(lang);
  if (!count) return t("oppNoneNew");
  const label = count === 1 ? t("oppNewOne") : t("oppNew", { n: formatInt(count, lang) });
  return <RichText template={t("oppNewText")} values={{ count: <b>{label}</b> }} />;
}

// Invites a signed-in business without a profile to keep the search on screen as one.
export function SaveSearchInvite({ lang, query }: { lang: Lang; query: Query }) {
  const t = translator(lang);
  const search = filterSearch(query);
  return (
    <section className="mine" aria-labelledby="mine-title">
      <div className="mine-text">
        <h2 id="mine-title">{t("oppInviteTitle")}</h2>
        <p>{t("oppInviteText")}</p>
      </div>
      <Link className="btn sm" href={profilePath(lang, search)}>
        {t(search ? "oppInviteSave" : "oppInviteCreate")}
      </Link>
    </section>
  );
}
