import { Landing } from "@/components/landing/landing";
import { getLandingFigures } from "@/lib/data/landing";
import { getWeeklyFigures } from "@/lib/data/weekly-figures";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata("es", "/");

// ISR rather than force-static: Amplify applies tag revalidation only to ISR entries.
export const revalidate = 604800;

export default async function SpanishHome() {
  const [figures, weekly] = await Promise.all([getLandingFigures(), getWeeklyFigures()]);
  return <Landing lang="es" figures={figures} weekly={weekly} />;
}
