import { SignInPage } from "@/components/account/sign-in-page";
import { pageMetadata } from "@/lib/metadata";

export const metadata = {
  ...pageMetadata("en", "/ingresar", { title: "authMetaTitle", description: "authMetaDescription" }),
  robots: { index: false },
};

export default function EnglishSignIn() {
  return <SignInPage lang="en" />;
}
