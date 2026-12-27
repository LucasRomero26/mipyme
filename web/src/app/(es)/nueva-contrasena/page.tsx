import { NewPasswordPage } from "@/components/account/new-password-page";
import { pageMetadata } from "@/lib/metadata";

export const metadata = {
  ...pageMetadata("es", "/nueva-contrasena", { title: "newPassMetaTitle", description: "newPassMetaDescription" }),
  robots: { index: false },
};

export default function SpanishNewPassword() {
  return <NewPasswordPage lang="es" />;
}
