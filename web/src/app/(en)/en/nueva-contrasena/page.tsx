import { NewPasswordPage } from "@/components/account/new-password-page";
import { pageMetadata } from "@/lib/metadata";

export const metadata = {
  ...pageMetadata("en", "/nueva-contrasena", { title: "newPassMetaTitle", description: "newPassMetaDescription" }),
  robots: { index: false },
};

export default function EnglishNewPassword() {
  return <NewPasswordPage lang="en" />;
}
