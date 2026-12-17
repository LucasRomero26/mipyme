// PROTOTYPE (spike branch, never merged). Provisional, minimal UI.
import { getProcesses } from "@/lib/spike-processes";
import { ProcessFilter } from "./process-filter";

// ISR, not plain static: Amplify only applies tag revalidation to ISR entries.
export const revalidate = 604800;

export default async function Home() {
  const processes = await getProcesses();
  return (
    <main style={{ padding: 24, fontFamily: "system-ui" }}>
      <h1>mipyme-spike</h1>
      <p>Rendered at {new Date().toISOString()}</p>
      <ProcessFilter processes={processes} />
    </main>
  );
}
