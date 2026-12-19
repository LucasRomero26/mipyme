import { notFound } from "next/navigation";
import type { Metadata } from "next";
import type { Lang } from "@/i18n/lang";
import { pageMetadata } from "@/lib/metadata";
import { isSector } from "@/lib/planned-purchases-file";
import { AppFooter } from "../site/app-footer";
import { SiteHeader } from "../site/site-header";
import { PlannedDetail } from "./planned-detail";
import "./detail.css";

// A plan item slug such as MarketplaceCO1662313085; anything else is not worth a cached shell.
const SLUG = /^[A-Za-z0-9-]{1,64}$/;

export type PlannedParams = { params: Promise<{ sector: string; id: string }> };

export async function plannedMetadata(lang: Lang, { params }: PlannedParams): Promise<Metadata> {
  const { sector, id } = await params;
  return pageMetadata(lang, `/compra/${sector}/${id}`, { title: "plannedMetaTitle", description: "plannedMetaDescription" });
}

export async function PlannedDetailPage({ lang, params }: { lang: Lang } & PlannedParams) {
  const { sector, id } = await params;
  if (!isSector(sector) || !SLUG.test(id)) notFound();
  return (
    <>
      <SiteHeader lang={lang} section="search" sectionPage={false} />
      <main id="content" className="detail">
        <PlannedDetail lang={lang} sector={sector} slug={id} />
      </main>
      <AppFooter lang={lang} />
    </>
  );
}
