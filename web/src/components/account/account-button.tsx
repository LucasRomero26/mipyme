"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type MouseEvent, type ToggleEvent, useId, useRef, useState } from "react";
import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { type AccountUser, signOut } from "@/lib/account/account";
import { opportunitiesPath } from "@/lib/account/my-opportunities";
import { isSignInPath, profilePath, signInPath } from "@/lib/account/return-to";
import { UserIcon } from "../icons";
import { useAccountState } from "./use-account-state";

export function AccountButton({ lang }: { lang: Lang }) {
  const t = translator(lang);
  const pathname = usePathname();
  const state = useAccountState(lang);

  if (state.status === "signed-in") return <AccountMenu lang={lang} user={state.user} />;
  if (isSignInPath(pathname)) return null;

  // Comes back to this exact page, query included, after signing in.
  const remember = (event: MouseEvent<HTMLAnchorElement>) => {
    event.currentTarget.href = signInPath(lang, location.pathname + location.search);
  };

  return (
    <a
      className="btn sm light account-link"
      href={signInPath(lang, pathname)}
      onClick={remember}
      data-pending={state.status === "loading" || undefined}
    >
      <UserIcon />
      <span>{t("accSignIn")}</span>
    </a>
  );
}

function AccountMenu({ lang, user }: { lang: Lang; user: AccountUser }) {
  const t = translator(lang);
  const menuId = useId();
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" className="menu-btn" popoverTarget={menuId} aria-expanded={open}>
        <span className="avatar" aria-hidden="true">
          {user.email.charAt(0).toUpperCase()}
        </span>
        <span className="menu-label">{t("accMenu")}</span>
      </button>
      <div
        ref={menu}
        id={menuId}
        popover="auto"
        className="account-menu"
        onToggle={(event: ToggleEvent<HTMLDivElement>) => setOpen(event.newState === "open")}
      >
        <p className="who">{user.email}</p>
        {/* From the search itself the page stays, so the menu has to be closed by hand. */}
        <Link href={opportunitiesPath(lang)} onClick={() => menu.current?.hidePopover()}>
          {t("oppSee")}
        </Link>
        <Link href={profilePath(lang)}>{t("accMyProfile")}</Link>
        <button type="button" onClick={() => signOut(lang)}>
          {t("accSignOut")}
        </button>
      </div>
    </>
  );
}
