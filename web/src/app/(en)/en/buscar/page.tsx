import { ResultsPage } from "@/components/results/results-page";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata("en", "/buscar", { title: "searchMetaTitle", description: "searchMetaDescription" });

export default function EnglishResults() {
  return <ResultsPage lang="en" />;
}
