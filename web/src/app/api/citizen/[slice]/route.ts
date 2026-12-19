import { isCitizenSlice } from "@/lib/citizen-file";
import { getCitizenFile } from "@/lib/data/citizen";

// ISR rather than force-static: Amplify applies tag revalidation only to ISR entries. Each slice is built on its first
// request, then kept until the weekly load revalidates it.
export const revalidate = 604800;
export const dynamicParams = true;

export function generateStaticParams() {
  return [];
}

export async function GET(_request: Request, { params }: { params: Promise<{ slice: string }> }) {
  const { slice } = await params;
  if (!isCitizenSlice(slice)) return new Response(null, { status: 404 });
  return Response.json(await getCitizenFile(slice));
}
