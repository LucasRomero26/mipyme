import { getEntityIndicatorsFile } from "@/lib/data/entity-indicators";

// ISR rather than force-static: Amplify applies tag revalidation only to ISR entries.
export const revalidate = 604800;

export async function GET() {
  return Response.json(await getEntityIndicatorsFile());
}
