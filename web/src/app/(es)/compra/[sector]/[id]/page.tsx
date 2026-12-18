import { PlannedDetailPage, plannedMetadata, type PlannedParams } from "@/components/detail/planned-detail-page";

// The shell holds no purchase data (ADR 0006), so each one is built on its first visit and kept.
export const dynamicParams = true;

export function generateStaticParams() {
  return [];
}

export function generateMetadata(props: PlannedParams) {
  return plannedMetadata("es", props);
}

export default function SpanishPlannedDetail(props: PlannedParams) {
  return <PlannedDetailPage lang="es" {...props} />;
}
