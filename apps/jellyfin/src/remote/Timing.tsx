import { useState } from "react";
import { t, uiLanguage } from "../shared/i18n";
import type { Film, Line } from "../shared/schemas";
import { offsetFrom } from "./timing-offset";
import type { Playing } from "./useScreens";
import type { SubtitleActions } from "./useSubtitles";

const STEP_MS = 500;
const AROUND_MS = 90_000;

interface Props {
  playing: Playing;
  film: Film;
  savedMs: number;
  actions: SubtitleActions;
}

type Heard = (line: Line) => void;

const seconds = (ms: number) =>
  (Math.abs(ms) / 1000).toLocaleString(uiLanguage, { maximumFractionDigits: 1 });

const describe = (ms: number) =>
  ms === 0 ? t.asWritten : `${seconds(ms)} s ${ms > 0 ? t.later : t.earlier}`;

/** The lines around now; the one tapped is the one being heard. */
function ByEar({ film, now, onHeard }: { film: Film; now: () => number; onHeard: Heard }) {
  // A still list: with the lines moving, the finger would land on another one.
  const [near, setNear] = useState<Line[] | null>(null);
  const open = () => {
    const at = now();
    setNear(film.lines.filter((line) => Math.abs(line.startMs - at) < AROUND_MS));
  };
  if (near === null) {
    return (
      <button type="button" onClick={open}>
        {t.byEar}
      </button>
    );
  }
  return (
    <>
      <p>{near.length > 0 ? t.byEarText : t.noLinesNear}</p>
      <ul className="near-lines">
        {near.map((line) => (
          <li key={line.startMs}>
            <button type="button" onClick={() => onHeard(line)}>
              {line.text}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

/** For subtitles made for another copy of the film: moves all the lines. */
export function Timing({ playing, film, savedMs, actions }: Props) {
  // What the lines on this phone have now; the saved one may be a second ahead.
  const placedMs = playing.screen.offsetMs;
  const [round, setRound] = useState(0);
  const move = (to: number) => {
    setRound(round + 1);
    void actions.change("Offset", { offsetMs: to });
  };
  return (
    <fieldset className="timing" disabled={actions.busy}>
      <h3>{t.timingTitle}</h3>
      <p role="status">{describe(savedMs)}</p>
      <div className="row">
        <button type="button" onClick={() => move(offsetFrom(savedMs, STEP_MS, 0))}>
          {t.sooner}
        </button>
        <button type="button" onClick={() => move(offsetFrom(savedMs, 0, STEP_MS))}>
          {t.slower}
        </button>
        {savedMs !== 0 && (
          <button type="button" className="quiet" onClick={() => move(0)}>
            {t.asWrittenAction}
          </button>
        )}
      </div>
      {placedMs === savedMs && (
        <ByEar
          key={round}
          film={film}
          now={playing.now}
          onHeard={(line) => move(offsetFrom(placedMs, line.startMs, playing.now()))}
        />
      )}
    </fieldset>
  );
}
