import type { Profile, StoredTrack } from "@lumiglot/core";
import { useState } from "react";
import type { Translate } from "../i18n/i18n";
import { TvExportForm } from "./TvExportForm";

interface Props {
  track: StoredTrack;
  profile: Profile;
  t: Translate;
}

/** One place to save a subtitle file for a TV. Closed by default: nothing loads or runs until it is opened. */
export function TvExportPanel({ track, profile, t }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <details className="tv-export" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{t("tv.title")}</summary>
      {open && <TvExportForm track={track} profile={profile} t={t} />}
    </details>
  );
}
