import { getSectorIndicatorsFile } from "@/lib/data/sector-indicators";
import { isSector } from "@/lib/planned-purchases-file";

// ISR rather than force-static: Amplify applies tag revalidation only to ISR entries. Each sector's file is built on
// its first request, then kept until the weekly load revalidates it.
export const revalidate = 604800;
export const dynamicParams = true;

export function generateStaticParams() {
  return [];
}

export async function GET(_request: Request, { params }: { params: Promise<{ sector: string }> }) {
  const { sector } = await params;
  if (!isSector(sector)) return new Response(null, { status: 404 });
  return Response.json(await getSectorIndicatorsFile(sector));
}
