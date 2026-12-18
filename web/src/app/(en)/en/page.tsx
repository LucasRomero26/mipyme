import { Landing } from "@/components/landing/landing";
import { getLandingFigures } from "@/lib/data/landing";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata("en", "/");

// ISR rather than force-static: Amplify applies tag revalidation only to ISR entries.
export const revalidate = 604800;

export default async function EnglishHome() {
  return <Landing lang="en" figures={await getLandingFigures()} />;
}
