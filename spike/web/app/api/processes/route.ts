// PROTOTYPE (spike branch, never merged).
import { getProcesses } from "@/lib/spike-processes";

// ISR, not plain static: Amplify only applies tag revalidation to ISR entries.
export const revalidate = 604800;

export async function GET() {
  const processes = await getProcesses();
  return Response.json({ generatedAt: new Date().toISOString(), processes });
}
