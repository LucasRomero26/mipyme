import { ResultsPage } from "@/components/results/results-page";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata("es", "/buscar", { title: "searchMetaTitle", description: "searchMetaDescription" });

export default function SpanishResults() {
  return <ResultsPage lang="es" />;
}
