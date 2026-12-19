import { CitizenPage } from "@/components/citizen/citizen-page";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata("es", "/ciudadana", { title: "citMetaTitle", description: "citMetaDescription" });

export default function SpanishCitizenView() {
  return <CitizenPage lang="es" />;
}
