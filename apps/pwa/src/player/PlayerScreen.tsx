import type { Cue } from "@lumiglot/core";
import { type Selection, trackDifficulty } from "@lumiglot/nlp";
import { useEffect, useMemo, useState } from "react";
import { studyDb } from "../data/db";
import { levelFor } from "../data/level";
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
import type { PlayerProps } from "./player-props";
import { useBlind } from "./useBlind";
import { useFocusControls } from "./useFocusControls";
import { useHardWords } from "./useHardWords";
import { usePlayerSheets } from "./usePlayerSheets";
import { useSubtitleMode } from "./useSubtitleMode";
import { useWakeLock } from "./useWakeLock";

export type { PlayerProps } from "./player-props";

/** The player: the subtitle on the colour of its film, and three controls under it. */
export function PlayerScreen(props: PlayerProps) {
  const { track, clock, profile, onProfile, held = false, t } = props;
  useWakeLock(clock.running);
  const display = displayWithDefaults(profile.display);
  const nativeLines = useMemo(() => nativeByCue(track.native), [track.native]);
  const modeState = useSubtitleMode(profile, track.lang, nativeLines.size > 0, onProfile);
  const hard = useHardWords(track.lang, levelFor(profile, track.lang));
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
  const [listenPhase, setListenPhase] = useState<ListenPhase>("idle");
  const sheets = usePlayerSheets(setListenPhase);
  const [focus, setFocus] = useState(false);
  const focusControls = useFocusControls(focus);
  const { hidden, reveal, hide } = focusControls;
  const { sheet, close: closeSheet } = sheets;
  useEffect(() => {
    // Hidden controls take the link panel with them: no camera or code goes on unseen.
    if (hidden && sheet === "link") closeSheet();
  }, [hidden, sheet, closeSheet]);
  const toggleFocus = () => {
    sheets.close();
    hide();
    setFocus((on) => !on);
  };
  const linked = useLinkSnapshot(useLinkService())?.phase === "linked";
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const blind = useBlind(track.cues, clock.timeMs, held, display.blind);
  useBlindStats(blind.counts, track.lang);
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
          onBack={props.onBack}
          linkOpen={sheets.sheet === "link"}
          onLink={() => sheets.toggle("link")}
          moreOpen={sheets.sheet === "more"}
          onMore={() => sheets.toggle("more")}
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
          sheets={sheets}
          hasNative={nativeLines.size > 0}
          difficulty={difficulty && <DifficultyBadge difficulty={difficulty} t={t} />}
        />
      </FocusControls>
    </section>
  );
}
