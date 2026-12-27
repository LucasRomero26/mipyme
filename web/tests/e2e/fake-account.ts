import type { Page } from "@playwright/test";
import { SESSION_MARKER } from "../../src/lib/account/account";
import { FAKE_ACCOUNT_KEY as STATE_KEY, type FakeState } from "../../src/lib/account/fake-account";
import type { SearchProfile } from "../../src/lib/account/search-profile";

// The fixture build signs in against the in-memory account (lib/account/fake-account.ts), which keeps its state in
// local storage: tests seed accounts there and read the emails it "sent" from it.
export const EMAIL = "ana@empresa.co";
export const PASSWORD = "secreta-123";

type Seed = { verified?: boolean; signedIn?: boolean; profile?: SearchProfile };

// Seeds once per test: the init script runs on every page load but leaves state the pages have written alone.
export async function seedAccount(page: Page, { verified = true, signedIn = false, profile }: Seed = {}) {
  const state: FakeState = {
    users: { [EMAIL]: { id: "user-1", password: PASSWORD, verified } },
    session: signedIn ? EMAIL : null,
    outbox: [],
    codes: {},
    resets: {},
    profiles: profile ? { [EMAIL]: profile } : {},
  };
  await page.addInitScript(
    ([key, marker, value, session]) => {
      if (localStorage.getItem(key) !== null) return;
      localStorage.setItem(key, value);
      if (session) localStorage.setItem(marker, "fake");
    },
    [STATE_KEY, SESSION_MARKER, JSON.stringify(state), signedIn ? "1" : ""] as const,
  );
}

export async function readAccountState(page: Page): Promise<Partial<FakeState>> {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "{}"), STATE_KEY);
}
