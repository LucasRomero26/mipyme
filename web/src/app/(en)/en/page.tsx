import { Landing } from "@/components/landing/landing";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata("en", "/");

export default function EnglishHome() {
  return <Landing lang="en" figures={null} />;
}
