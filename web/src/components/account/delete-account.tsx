"use client";

import { useRef, useState } from "react";
import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { deleteAccount } from "@/lib/account/account";

export function DeleteAccount({ lang }: { lang: Lang }) {
  const t = translator(lang);
  const dialog = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState<"idle" | "deleting" | "failed">("idle");
  const deleting = status === "deleting";

  const open = () => {
    if (!deleting) setStatus("idle");
    dialog.current?.showModal();
  };

  // On success the page is left, so the dialog stays busy until then.
  const confirm = async () => {
    if (deleting) return;
    setStatus("deleting");
    const result = await deleteAccount(lang);
    if (result.ok) return;
    // The session ended elsewhere: the profile page sends the business to sign in again.
    if (result.error === "signed-out") location.reload();
    else setStatus("failed");
  };

  return (
    <>
      <button type="button" className="btn sm danger" onClick={open}>
        {t("delButton")}
      </button>
      <dialog
        ref={dialog}
        className="confirm-dialog"
        aria-labelledby="delete-title"
        aria-describedby="delete-text"
        closedby={deleting ? "none" : "closerequest"}
        onCancel={(event) => deleting && event.preventDefault()}
      >
        <h2 id="delete-title">{t("delTitle")}</h2>
        <p id="delete-text">{t("delText")}</p>
        {status === "failed" && (
          <p className="form-error" role="alert">
            {t("delError")}
          </p>
        )}
        <div className="account-actions">
          {/* First, so that the dialog opens with the safe choice focused. */}
          <button type="button" className="btn sm light" disabled={deleting} onClick={() => dialog.current?.close()}>
            {t("delCancel")}
          </button>
          <button type="button" className="btn sm danger solid" aria-disabled={deleting || undefined} onClick={confirm}>
            {t(deleting ? "delDeleting" : "delConfirm")}
          </button>
        </div>
      </dialog>
    </>
  );
}
