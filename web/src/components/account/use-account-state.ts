"use client";

import { useEffect, useState } from "react";
import type { Lang } from "@/i18n/lang";
import { type AccountUser, getAccount, mayBeSignedIn } from "@/lib/account/account";

export type AccountState =
  | { status: "loading" }
  | { status: "signed-out" }
  // The browser kept a session that couldn't be checked. Pages that work without an account treat it as signed out.
  | { status: "unavailable" }
  | { status: "signed-in"; user: AccountUser };

// Each new attempt checks again.
export function useAccountState(lang: Lang, attempt = 0): AccountState {
  const [state, setState] = useState<AccountState>({ status: "loading" });

  useEffect(() => {
    let live = true;
    const settle = (next: AccountState) => {
      if (live) setState(next);
    };
    if (!mayBeSignedIn()) settle({ status: "signed-out" });
    else
      getAccount(lang)
        .then((account) => account.currentUser())
        .then(
          (user) => settle(user ? { status: "signed-in", user } : { status: "signed-out" }),
          () => settle({ status: "unavailable" }),
        );
    return () => {
      live = false;
    };
  }, [lang, attempt]);

  return state;
}
