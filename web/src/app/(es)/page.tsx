import { Landing } from "@/components/landing/landing";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata("es", "/");

export default function SpanishHome() {
  return <Landing lang="es" figures={null} />;
}
