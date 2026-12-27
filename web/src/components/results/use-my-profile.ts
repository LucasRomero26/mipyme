import { useEffect, useState } from "react";
import type { Lang } from "@/i18n/lang";
import { knownProfile, type ProfileResult, readProfile } from "@/lib/account/account";
import type { SearchProfile } from "@/lib/account/search-profile";
import { useAccountState } from "../account/use-account-state";

export type MyProfile =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "error" }
  | { status: "ready"; profile: SearchProfile | null };

// The signed-in account's profile. Anonymous visits never ask for one (ADR 0008).
export function useMyProfile(lang: Lang): MyProfile & { retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const account = useAccountState(lang, attempt);
  const [result, setResult] = useState<ProfileResult | null>(() => {
    const profile = knownProfile();
    return profile === undefined ? null : { ok: true, profile };
  });
  const signedIn = account.status === "signed-in";
  const known = !!result?.ok;

  useEffect(() => {
    if (!signedIn || known) return;
    let live = true;
    readProfile(lang).then((next) => live && setResult(next));
    return () => {
      live = false;
    };
  }, [lang, signedIn, known, attempt]);

  // Until the new attempt answers, the failure stays on screen.
  const retry = () => setAttempt((n) => n + 1);

  if (account.status === "signed-out") return { status: "signed-out", retry };
  if (result?.ok) return { status: "ready", profile: result.profile, retry };
  if (result || account.status === "unavailable") return { status: "error", retry };
  return { status: "loading", retry };
}
