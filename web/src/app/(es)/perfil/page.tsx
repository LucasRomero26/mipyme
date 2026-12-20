import { ProfilePage } from "@/components/account/profile-page";
import { pageMetadata } from "@/lib/metadata";

export const metadata = {
  ...pageMetadata("es", "/perfil", { title: "profMetaTitle", description: "profMetaDescription" }),
  robots: { index: false },
};

export default function SpanishProfile() {
  return <ProfilePage lang="es" />;
}
