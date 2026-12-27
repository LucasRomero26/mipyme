import { StopAlertsPage } from "@/components/account/stop-alerts-page";
import { pageMetadata } from "@/lib/metadata";

export const metadata = {
  ...pageMetadata("es", "/dejar-alertas", { title: "stopMetaTitle", description: "stopMetaDescription" }),
  robots: { index: false },
};

export default function SpanishStopAlerts() {
  return <StopAlertsPage lang="es" />;
}
