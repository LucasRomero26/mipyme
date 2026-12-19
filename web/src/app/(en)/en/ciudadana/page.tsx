import { CitizenPage } from "@/components/citizen/citizen-page";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata("en", "/ciudadana", { title: "citMetaTitle", description: "citMetaDescription" });

export default function EnglishCitizenView() {
  return <CitizenPage lang="en" />;
}
