import type { Cue, Profile, StoredTrack } from "@lumiglot/core";
import { type Selection, trackDifficulty } from "@lumiglot/nlp";
import { type ReactNode, useMemo, useState } from "react";
import { studyDb } from "../data/db";
import type { ProfilePatch } from "../data/profile";
import type { Translate } from "../i18n/i18n";
import { LinkStatusLine } from "../link/LinkStatusLine";
import { useLinkService, useLinkSnapshot } from "../link/useLinkService";
import type { ListenPhase } from "../mic/mic-session";
import { saveItem } from "../saved/store";
import { useBlindStats } from "../stats/useBlindStats";
import { DifficultyBadge } from "./DifficultyBadge";
import { displayWithDefaults } from "./DisplayPrefs";
import { FocusControls, isInteractive } from "./FocusControls";
import { nativeByCue } from "./nativeLines";
import { PlayerControls } from "./PlayerControls";
import { PlayerHead, type SyncState } from "./PlayerHead";
import { PlayerStage } from "./PlayerStage";
import { useBlind } from "./useBlind";
import type { PlayerClock } from "./useClock";
import { useFocusControls } from "./useFocusControls";
import { useHardWords } from "./useHardWords";
import { useSubtitleMode } from "./useSubtitleMode";
import { useWakeLock } from "./useWakeLock";

export interface PlayerProps {
  track: StoredTrack;
  clock: PlayerClock;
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
  t: Translate;
}

/** The player: the subtitle first; under it the mode, Sync and one row of quick actions. */
export function PlayerScreen(props: PlayerProps) {
  const { track, clock, profile, onProfile, held = false, t } = props;
  useWakeLock(clock.running);
  const display = displayWithDefaults(profile.display);
  const nativeLines = useMemo(() => nativeByCue(track.native), [track.native]);
  const modeState = useSubtitleMode(profile, track.lang, nativeLines.size > 0, onProfile);
  const hard = useHardWords(track.lang, profile.cefr);
  const difficulty = useMemo(
    () => (hard.pack === null ? undefined : trackDifficulty(track.cues, hard.pack, hard.isHard)),
    [track.cues, hard.pack, hard.isHard],
  );
  const save = async (picked: Selection, cue: Cue) => {
    await saveItem(studyDb(), {
      lang: track.lang,
      kind: picked.kind,
      text: picked.text,
      sentence: cue.text,
      title: track.title,
      timestampMs: cue.startMs,
    });
  };
  const [focus, setFocus] = useState(false);
  const focusControls = useFocusControls(focus);
  const { hidden, reveal, hide } = focusControls;
  const toggleFocus = () => {
    hide();
    setFocus((on) => !on);
  };
  const linked = useLinkSnapshot(useLinkService())?.phase === "linked";
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const blind = useBlind(track.cues, clock.timeMs, held, display.blind);
  useBlindStats(blind.counts, track.lang);
  const [listenPhase, setListenPhase] = useState<ListenPhase>("idle");
  const state: SyncState =
    listenPhase !== "idle"
      ? "listening"
      : clock.running
        ? "running"
        : clock.timeMs > 0
          ? "paused"
          : "idle";
  const shared = { track, profile, display, onProfile, save, hard, modeState, blind, linked, t };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: tapping empty space is a pointer shortcut; the controls are always reachable by keyboard and screen reader.
    <section
      className={focus ? "player focus" : "player"}
      aria-labelledby="player-title"
      onClick={(event) => {
        if (focus && !isInteractive(event.target)) reveal();
      }}
      onKeyDown={(event) => {
        if (focus && event.key === "Escape") hide();
      }}
    >
      <FocusControls enabled={focus} hidden={hidden} reveal={reveal}>
        <PlayerHead
          title={track.title ?? t("player.title")}
          timeMs={clock.timeMs}
          state={state}
          listenPhase={listenPhase}
          t={t}
        />
        {/* Where the time comes from and what a linked screen is doing: always in sight. */}
        {props.sourceLine}
        <LinkStatusLine t={t} held={held} cuesRefused={props.cuesRefused ?? false} />
      </FocusControls>
      <PlayerStage {...shared} nativeLines={nativeLines} timeMs={clock.timeMs} setSlot={setSlot} />
      <FocusControls enabled={focus} hidden={hidden} reveal={reveal}>
        <PlayerControls
          {...shared}
          props={props}
          focus={focus}
          onToggleFocus={toggleFocus}
          focusControls={focusControls}
          slot={slot}
          onListenPhase={setListenPhase}
          hasNative={nativeLines.size > 0}
          difficulty={difficulty && <DifficultyBadge difficulty={difficulty} t={t} />}
        />
      </FocusControls>
    </section>
  );
}
