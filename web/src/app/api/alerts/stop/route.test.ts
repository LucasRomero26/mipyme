import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { write } from "@/lib/data/source";
import { GET, POST } from "./route";

vi.mock("@/lib/data/source", () => ({ write: vi.fn() }));

const LINK = "cuenta=user-1&firma=MvOOYiJy5_zVOVWGgwCShwYIHz9yngrkxnVy6u-9Bwc";
const request = (search: string) => new NextRequest(`https://app.example/api/alerts/stop?${search}`, { method: "POST" });

beforeEach(() => {
  vi.stubEnv("UNSUBSCRIBE_SECRET", "0123456789abcdef0123456789abcdef");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.mocked(write).mockReset();
});

describe("POST /api/alerts/stop", () => {
  it("turns off the alerts of the account the link was signed for", async () => {
    expect((await POST(request(`${LINK}&idioma=en`))).status).toBe(204);
    expect(vi.mocked(write).mock.calls.map(([, values]) => values)).toEqual([["user-1"]]);
  });

  it("changes nothing for a link that is not signed for its account", async () => {
    for (const search of [LINK.replace("user-1", "user-2"), `${LINK}x`, "cuenta=user-1", ""]) {
      expect((await POST(request(search))).status).toBe(400);
    }
    expect(write).not.toHaveBeenCalled();
  });

  it("fails, and says why in the log, without the secret or the database", async () => {
    vi.mocked(write).mockRejectedValue(new Error("no database to write to"));
    expect((await POST(request(LINK))).status).toBe(502);
    vi.stubEnv("UNSUBSCRIBE_SECRET", "");
    expect((await POST(request(LINK))).status).toBe(503);
    expect(console.error).toHaveBeenCalledTimes(2);
  });
});

describe("GET /api/alerts/stop", () => {
  it("only opens the page that asks", () => {
    const response = GET(request(`${LINK}&idioma=en`));
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(`/en/dejar-alertas?${LINK}`);
    expect(write).not.toHaveBeenCalled();
  });
});
