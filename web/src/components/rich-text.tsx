import { Fragment, type ReactNode } from "react";

// Fills {name} placeholders of a translated template with elements, such as bold figures.
export function RichText({ template, values }: { template: string; values: Record<string, ReactNode> }) {
  const parts = template.split(/\{(\w+)\}/);
  return parts.map((part, i) => <Fragment key={i}>{i % 2 === 1 ? values[part] : part}</Fragment>);
}
