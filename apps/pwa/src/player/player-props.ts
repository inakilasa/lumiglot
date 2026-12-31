import type { Profile, StoredTrack } from "@lumiglot/core";
import type { ReactNode } from "react";
import type { ProfilePatch } from "../data/profile";
import type { Translate } from "../i18n/i18n";
import type { PlayerClock } from "./useClock";

/** What the player screen is given (its own file so its parts can name it without a cycle). */
export interface PlayerProps {
  track: StoredTrack;
  clock: PlayerClock;
  locale: string;
  profile: Profile;
  onProfile: (patch: ProfilePatch) => void;
  /** The subtitles are held while a new lock is searched (linked screens hold too). */
  onHold?: (held: boolean) => void;
  /** The subtitles are held now (a linked screen waits too). */
  held?: boolean;
  /** This film is too large to send to a linked screen. */
  cuesRefused?: boolean;
  /** Which subtitles are in use and a way to pick others (M7d-T1); the black view never shows it. */
  subtitleName?: string;
  onChangeSubtitles?: (() => void) | undefined;
  /** Where the film time comes from when it is not this phone (a Jellyfin session, ADR-0017). */
  sourceLine?: ReactNode;
  /** Out of the film, back to Watch (it stays open in the film bar). */
  onBack?: (() => void) | undefined;
  /** The ten words of this film, and the short review of what was saved from it. */
  onPrepare?: (() => void) | undefined;
  onQuiz?: (() => void) | undefined;
  t: Translate;
}
