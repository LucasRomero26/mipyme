import { readPlanContact } from "@/lib/data/plan-contact";
import { getPlannedPurchasesFile } from "@/lib/data/planned-purchases";
import { isPlannedPurchaseId, type PlanContactFile } from "@/lib/plan-contact";
import { isSector } from "@/lib/planned-purchases-file";

// Kept a day per item: contacts rarely change, and a visit then never reaches datos.gov.co again.
export const revalidate = 86400;
export const dynamicParams = true;

export function generateStaticParams() {
  return [];
}

// Only for a purchase in the sector's plan file, the one that has a detail page (ADR 0007).
export async function GET(_request: Request, { params }: { params: Promise<{ sector: string; id: string }> }) {
  const { sector, id } = await params;
  if (!isSector(sector) || !isPlannedPurchaseId(id)) return new Response(null, { status: 404 });
  const file = await getPlannedPurchasesFile(sector);
  if (!file) throw new Error(`plan contact ${id}: no planned purchases for sector ${sector} yet`);
  if (!file.items.some((item) => item[0] === id)) return new Response(null, { status: 404 });
  return Response.json({ contact: await readPlanContact(id) } satisfies PlanContactFile);
}
