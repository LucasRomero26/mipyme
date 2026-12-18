import { Landing } from "@/components/landing/landing";
import { getLandingFigures } from "@/lib/data/landing";
import { getWeeklyFigures } from "@/lib/data/weekly-figures";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata("en", "/");

// ISR rather than force-static: Amplify applies tag revalidation only to ISR entries.
export const revalidate = 604800;

export default async function EnglishHome() {
  const [figures, weekly] = await Promise.all([getLandingFigures(), getWeeklyFigures()]);
  return <Landing lang="en" figures={figures} weekly={weekly} />;
}
