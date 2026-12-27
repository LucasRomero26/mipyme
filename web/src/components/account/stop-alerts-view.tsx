"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { type MessageKey, translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { stopAlerts } from "@/lib/account/account";
import { profilePath } from "@/lib/account/return-to";
import { readStopLink, type StopLink } from "@/lib/account/stop-alerts";

const subscribeToNothing = () => () => {};

export function StopAlertsView({ lang }: { lang: Lang }) {
  const search = useSyncExternalStore(subscribeToNothing, () => location.search, () => null);
  if (search === null) {
    return (
      <p className="auth-card" role="status">
        {translator(lang)("stopLoading")}
      </p>
    );
  }
  const link = readStopLink(new URLSearchParams(search));
  return link ? <AskFirst lang={lang} link={link} /> : <Outcome lang={lang} title="stopInvalidTitle" text="stopInvalidText" />;
}

function AskFirst({ lang, link }: { lang: Lang; link: StopLink }) {
  const t = translator(lang);
  const [status, setStatus] = useState<"idle" | "stopping" | "stopped" | "invalid" | "failed">("idle");
  const stopping = status === "stopping";

  async function stop() {
    if (stopping) return;
    setStatus("stopping");
    const result = await stopAlerts(lang, link);
    if (result.ok) return setStatus("stopped");
    setStatus(result.error === "invalid-link" ? "invalid" : "failed");
  }

  if (status === "stopped") return <Outcome lang={lang} title="stopDoneTitle" text="stopDoneText" focused />;
  if (status === "invalid") return <Outcome lang={lang} title="stopInvalidTitle" text="stopInvalidText" focused />;
  return (
    <div className="auth-card">
      <h1>{t("stopTitle")}</h1>
      <p className="lead">{t("stopLead")}</p>
      {status === "failed" && (
        <p className="form-error" role="alert">
          {t("stopError")}
        </p>
      )}
      <div className="check-actions">
        <button
          type="button"
          className="btn block"
          onClick={stop}
          aria-disabled={stopping || undefined}
          aria-busy={stopping || undefined}
        >
          {t(stopping ? "stopBusy" : "stopButton")}
        </button>
      </div>
    </div>
  );
}

type OutcomeProps = { lang: Lang; title: MessageKey; text: MessageKey; focused?: boolean };

// focused: the button that was pressed is gone, so focus moves to what replaced it.
function Outcome({ lang, title, text, focused = false }: OutcomeProps) {
  const t = translator(lang);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focused) heading.current?.focus();
  }, [focused]);
  return (
    <div className="auth-card">
      <h1 ref={heading} tabIndex={-1}>
        {t(title)}
      </h1>
      <p className="lead">{t(text)}</p>
      <div className="check-actions">
        <Link className="btn light block" href={profilePath(lang)}>
          {t("stopToProfile")}
        </Link>
      </div>
    </div>
  );
}
