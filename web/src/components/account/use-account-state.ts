"use client";

import { useEffect, useState } from "react";
import type { Lang } from "@/i18n/lang";
import { type AccountUser, getAccount, mayBeSignedIn } from "@/lib/account/account";

export type AccountState = { status: "loading" } | { status: "signed-out" } | { status: "signed-in"; user: AccountUser };

// A failed session read counts as signed out: the pages work the same without an account.
export function useAccountState(lang: Lang): AccountState {
  const [state, setState] = useState<AccountState>({ status: "loading" });

  useEffect(() => {
    let live = true;
    const settle = (user: AccountUser | null) => {
      if (live) setState(user ? { status: "signed-in", user } : { status: "signed-out" });
    };
    if (!mayBeSignedIn()) settle(null);
    else
      getAccount(lang)
        .then((account) => account.currentUser())
        .then(settle, () => settle(null));
    return () => {
      live = false;
    };
  }, [lang]);

  return state;
}
