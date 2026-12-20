import Image from "next/image";
import Link from "next/link";
import type { Lang } from "@/i18n/lang";
import { translator } from "@/i18n/dictionaries";
import { localePath } from "@/lib/routes";

const REPO_URL = "https://github.com/LucasRomero26/mipyme";

export function SiteFooter({ lang }: { lang: Lang }) {
  const t = translator(lang);
  const home = localePath(lang, "/");
  return (
    <footer className="site">
      <div className="wrap">
        <div className="cols">
          <div>
            <Link className="brand" href={home} aria-label={t("homeLabel")}>
              <Image src="/logo-mark.png" alt="" width={130} height={104} />
              <span>{t("brand")}</span>
            </Link>
            <p className="about">{t("footAbout")}</p>
          </div>
          <div>
            <h2>{t("footProduct")}</h2>
            <ul>
              <li><Link href={`${home}#buscar`}>{t("ctaSearch")}</Link></li>
              <li><Link href={localePath(lang, "/ciudadana")}>{t("aud2Cta")}</Link></li>
              <li><Link href={`${home}#precios`}>{t("navPricing")}</Link></li>
            </ul>
          </div>
          <div>
            <h2>{t("footProject")}</h2>
            <ul>
              <li><a href={REPO_URL}>{t("footRepo")}</a></li>
              <li><Link href={`${home}#preguntas`}>{t("navFaq")}</Link></li>
              <li><Link href={`${localePath(lang, "/ciudadana")}#como-leer`}>{t("footData")}</Link></li>
              <li><Link href={localePath(lang, "/privacidad")}>{t("footPrivacy")}</Link></li>
            </ul>
          </div>
        </div>
        <div className="legal">
          <span>{t("footSource")}</span>
          <span>{t("footIndependent")}</span>
          <span>{t("footQuality")}</span>
          <span>{t("footLimit")}</span>
        </div>
      </div>
    </footer>
  );
}
