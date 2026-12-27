import { type NextRequest, NextResponse } from "next/server";
import { readStopLink, stopAlertsPath } from "@/lib/account/stop-alerts";
import { isStopLinkSigned } from "@/lib/account/stop-link";
import { write } from "@/lib/data/source";

const answer = (status: number) => new Response(null, { status, headers: { "cache-control": "no-store" } });

// Turns an account's alerts off. The page's button and the email client's own unsubscribe button (RFC 8058) both POST
// here, with everything they need in the address.
export async function POST(request: NextRequest) {
  const secret = process.env.UNSUBSCRIBE_SECRET;
  if (!secret) {
    console.error("stopping alerts failed: UNSUBSCRIBE_SECRET is not set");
    return answer(503);
  }
  const link = readStopLink(request.nextUrl.searchParams);
  if (!link || !isStopLinkSigned(link.account, link.signature, secret)) return answer(400);
  try {
    await write("update public.search_profiles set alerts = false where account_id = $1 and alerts", [link.account]);
  } catch (error) {
    console.error(`stopping alerts failed: ${(error as { code?: string }).code ?? (error as Error).message}`);
    return answer(502);
  }
  return answer(204);
}

// Email clients without one-click unsubscribing open the same address, as link scanners do: they get the page that
// asks first.
export function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const link = readStopLink(searchParams) ?? { account: "", signature: "" };
  const path = stopAlertsPath(searchParams.get("idioma") === "en" ? "en" : "es", link);
  return new NextResponse(null, { status: 303, headers: { location: path, "cache-control": "no-store" } });
}
