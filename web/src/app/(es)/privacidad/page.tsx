import { PrivacyPage } from "@/components/account/privacy-page";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata("es", "/privacidad", { title: "privMetaTitle", description: "privMetaDescription" });

export default function SpanishPrivacy() {
  return <PrivacyPage lang="es" />;
}
