import { ProcessDetailPage, processMetadata, type ProcessParams } from "@/components/detail/process-detail-page";

// The shell holds no process data (ADR 0006), so each one is built on its first visit and kept.
export const dynamicParams = true;

export function generateStaticParams() {
  return [];
}

export function generateMetadata(props: ProcessParams) {
  return processMetadata("en", props);
}

export default function EnglishProcessDetail(props: ProcessParams) {
  return <ProcessDetailPage lang="en" {...props} />;
}
