import type { ReactNode } from "react";
import { InfoIcon } from "../icons";

type Props = { children: ReactNode; retry?: { label: string; run: () => void } };

// Why a card has no figures, set apart from the subtitle that says what the card shows.
export function EmptyNote({ children, retry }: Props) {
  return (
    <div className="empty-note">
      <InfoIcon />
      <div>
        <p>{children}</p>
        {retry && (
          <button className="btn light sm" type="button" onClick={retry.run}>
            {retry.label}
          </button>
        )}
      </div>
    </div>
  );
}
