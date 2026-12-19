import { notFound } from "next/navigation";
import type { Metadata } from "next";
import type { Lang } from "@/i18n/lang";
import { pageMetadata } from "@/lib/metadata";
import { AppFooter } from "../site/app-footer";
import { SiteHeader } from "../site/site-header";
import { ProcessDetail } from "./process-detail";
import "./detail.css";

// A process slug such as CO1-REQ-123; anything else is not worth a cached shell.
const SLUG = /^[A-Za-z0-9-]{1,64}$/;

export type ProcessParams = { params: Promise<{ id: string }> };

export async function processMetadata(lang: Lang, { params }: ProcessParams): Promise<Metadata> {
  const { id } = await params;
  return pageMetadata(lang, `/proceso/${id}`, { title: "detailMetaTitle", description: "detailMetaDescription" });
}

export async function ProcessDetailPage({ lang, params }: { lang: Lang } & ProcessParams) {
  const { id } = await params;
  if (!SLUG.test(id)) notFound();
  return (
    <>
      <SiteHeader lang={lang} section="search" sectionPage={false} />
      <main id="content" className="detail">
        <ProcessDetail lang={lang} slug={id} />
      </main>
      <AppFooter lang={lang} />
    </>
  );
}
