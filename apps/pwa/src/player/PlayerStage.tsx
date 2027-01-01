import type { Cue, Profile, StoredTrack } from "@lumiglot/core";
import type { Selection } from "@lumiglot/nlp";
import type { Translate } from "../i18n/i18n";
import { BlindGlossary } from "./BlindGlossary";
import type { DisplaySettings } from "./DisplayPrefs";
import { GlossaryStrip } from "./GlossaryStrip";
import { SubtitleView } from "./SubtitleView";
import type { useBlind } from "./useBlind";
import type { useHardWords } from "./useHardWords";
import type { useSubtitleMode } from "./useSubtitleMode";

interface Props {
  track: StoredTrack;
  profile: Profile;
  display: DisplaySettings;
  nativeLines: ReadonlyMap<string, string>;
  timeMs: number;
  save: (picked: Selection, cue: Cue) => Promise<void>;
  hard: ReturnType<typeof useHardWords>;
  modeState: ReturnType<typeof useSubtitleMode>;
  blind: ReturnType<typeof useBlind>;
  setSlot: (slot: HTMLElement | null) => void;
  t: Translate;
}

/** The subtitle (and, by mode, my language and the hard words translated). Shown in the black view too. */
export function PlayerStage({
  track,
  profile,
  display,
  nativeLines,
  timeMs,
  save,
  hard,
  modeState,
  blind,
  setSlot,
  t,
}: Props) {
  const { frequency, pack, isHard, marksIn, level, autoMode } = hard;
  const { layers, dictionary, notice } = modeState;
  const revealed = blind.view.revealed === null ? undefined : track.cues[blind.view.revealed];
  return (
    <div className="stage-wrap">
      <div className="search-slot" ref={setSlot} />
      <div className="stage">
        <SubtitleView
          key={track.id}
          cues={track.cues}
          lang={track.lang}
          timeMs={timeMs}
          t={t}
          marksIn={frequency && display.highlight ? marksIn : undefined}
          showPrevious={display.previousLine}
          fontScale={display.fontScale}
          native={nativeLines}
          nativeLang={track.native?.lang ?? "und"}
          nativeMode={layers.nativeLine ? display.nativeMode : "off"}
          autoMode={autoMode}
          pack={pack}
          learnerLang={profile.nativeLang}
          onSave={save}
          blind={display.blind ? blind.view : undefined}
        />
        {layers.wordGlosses && !display.blind && (
          <GlossaryStrip
            key={`glossary-${track.id}`}
            cues={track.cues}
            lang={track.lang}
            timeMs={timeMs}
            pack={pack}
            dictionary={dictionary}
            notice={notice}
            isHard={frequency ? isHard : undefined}
            level={level}
            t={t}
          />
        )}
        {display.blind && layers.wordGlosses && frequency && (
          <BlindGlossary
            cue={revealed}
            lang={track.lang}
            dictionary={dictionary}
            pack={pack}
            notice={notice}
            isHard={isHard}
            level={level}
            t={t}
          />
        )}
      </div>
    </div>
  );
}
