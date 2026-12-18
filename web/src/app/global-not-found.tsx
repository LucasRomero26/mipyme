import type { Metadata } from "next";
import Link from "next/link";
import { RootDocument } from "@/components/site/root-document";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { translator } from "@/i18n/dictionaries";
import { localePath } from "@/lib/routes";

export const metadata: Metadata = {
  title: `404 · ${translator("es")("notFoundTitle")}`,
  robots: { index: false },
};

// An unmatched URL carries no reliable language, so the page answers in Spanish first and English below.
export default function GlobalNotFound() {
  return (
    <RootDocument lang="es" redirectToEnglish={false}>
      <SiteHeader lang="es" />
      <main id="content" className="not-found">
        <div className="wrap">
          {(["es", "en"] as const).map((lang) => {
            const t = translator(lang);
            const Heading = lang === "es" ? "h1" : "h2";
            return (
              <section key={lang} lang={lang}>
                <Heading>{t("notFoundTitle")}</Heading>
                <p>{t("notFoundText")}</p>
                <Link className="btn" href={localePath(lang, "/")}>{t("notFoundHome")}</Link>
              </section>
            );
          })}
        </div>
      </main>
      <SiteFooter lang="es" />
    </RootDocument>
  );
}
