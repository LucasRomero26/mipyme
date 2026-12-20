import { PrivacyPage } from "@/components/account/privacy-page";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata("en", "/privacidad", { title: "privMetaTitle", description: "privMetaDescription" });

export default function EnglishPrivacy() {
  return <PrivacyPage lang="en" />;
}
