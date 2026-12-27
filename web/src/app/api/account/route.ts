import { createServerAdmin } from "@aws-amplifygen3/auth-js/server";
import { callerId } from "@/lib/account/caller";

// The backend's only mark of an account that is already gone, as when an earlier answer got lost on its way back. A
// wrong address answers 404 too, so the status alone proves nothing.
const ALREADY_GONE = "user not found";

const answer = (status: number) => new Response(null, { status, headers: { "cache-control": "no-store" } });

// Deletes the caller's own account: the backend's browser client can't, and only the token says whose it is. The
// search profile goes with it, by the table's cascade.
export async function DELETE(request: Request) {
  const backendUrl = process.env.AMPLIFY_BACKEND_URL;
  if (!backendUrl) return answer(503);
  const userId = await callerId(request, backendUrl);
  if (!userId) return answer(401);
  const { error } = await createServerAdmin({ baseUrl: `${backendUrl}/auth` }).deleteUser({ userId });
  if (error && error.message.toLowerCase() !== ALREADY_GONE) {
    console.error(`account deletion failed: ${error.status} ${error.code}`);
    return answer(502);
  }
  return answer(204);
}
