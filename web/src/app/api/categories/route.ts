import { getCategoriesFile } from "@/lib/data/categories";

// ISR rather than force-static: Amplify applies tag revalidation only to ISR entries.
export const revalidate = 604800;

export async function GET() {
  return Response.json(await getCategoriesFile());
}
