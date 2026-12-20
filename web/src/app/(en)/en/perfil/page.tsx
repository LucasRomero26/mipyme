import { ProfilePage } from "@/components/account/profile-page";
import { pageMetadata } from "@/lib/metadata";

export const metadata = {
  ...pageMetadata("en", "/perfil", { title: "profMetaTitle", description: "profMetaDescription" }),
  robots: { index: false },
};

export default function EnglishProfile() {
  return <ProfilePage lang="en" />;
}
