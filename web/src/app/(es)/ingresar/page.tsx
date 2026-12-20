import { SignInPage } from "@/components/account/sign-in-page";
import { pageMetadata } from "@/lib/metadata";

export const metadata = {
  ...pageMetadata("es", "/ingresar", { title: "authMetaTitle", description: "authMetaDescription" }),
  robots: { index: false },
};

export default function SpanishSignIn() {
  return <SignInPage lang="es" />;
}
