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
  actions: SubtitleActions;
}

const seconds = (ms: number) =>
  (Math.abs(ms) / 1000).toLocaleString(uiLanguage, { maximumFractionDigits: 1 });

const describe = (ms: number) =>
  ms === 0 ? t.asWritten : `${seconds(ms)} s ${ms > 0 ? t.later : t.earlier}`;

/** For subtitles made for another copy of the film: moves all the lines. */
export function Timing({ playing, film, actions }: Props) {
  const { offsetMs } = playing.screen;
  const [near, setNear] = useState<Line[] | null>(null);
  const move = (to: number) => void actions.change("Offset", { offsetMs: to });
  // A still list: with the lines moving, the finger would land on another one.
  const open = () => {
    const now = playing.now();
    setNear(film.lines.filter((line) => Math.abs(line.startMs - now) < AROUND_MS));
  };
  const heard = (line: Line) => {
    setNear(null);
    move(offsetFrom(offsetMs, line.startMs, playing.now()));
  };
  return (
    <fieldset className="timing" disabled={actions.busy}>
      <h3>{t.timingTitle}</h3>
      <p role="status">{describe(offsetMs)}</p>
      <div className="row">
        <button type="button" onClick={() => move(offsetFrom(offsetMs, STEP_MS, 0))}>
          {t.sooner}
        </button>
        <button type="button" onClick={() => move(offsetFrom(offsetMs, 0, STEP_MS))}>
          {t.slower}
        </button>
        {offsetMs !== 0 && (
          <button type="button" className="quiet" onClick={() => move(0)}>
            {t.asWrittenAction}
          </button>
        )}
      </div>
      {near === null ? (
        <button type="button" onClick={open}>
          {t.byEar}
        </button>
      ) : (
        <>
          <p>{near.length > 0 ? t.byEarText : t.noLinesNear}</p>
          <ul className="near-lines">
            {near.map((line) => (
              <li key={line.startMs}>
                <button type="button" onClick={() => heard(line)}>
                  {line.text}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </fieldset>
  );
}
