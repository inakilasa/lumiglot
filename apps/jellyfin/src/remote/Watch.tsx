import { useEffect, useMemo, useState } from "react";
import { t } from "../shared/i18n";
import { type LinePart, startedLine } from "../shared/lines";
import type { Line } from "../shared/schemas";
import { playPause, setView } from "./commands";
import { Dock } from "./Dock";
import type { FilmProps, Picked } from "./film-props";
import { ModePicker } from "./ModePicker";
import { Stage } from "./Stage";
import type { FilmState } from "./useFilm";
import { WordSheet } from "./WordSheet";

const TICK_MS = 150;
const NO_LINES: Line[] = [];

/** Index of the current line; only draws again when the line changes. */
function useLine(lines: readonly Line[], now: () => number): number {
  const [index, setIndex] = useState(-1);
  useEffect(() => {
    const look = () => setIndex(startedLine(lines, now()));
    look();
    const timer = window.setInterval(look, TICK_MS);
    return () => window.clearInterval(timer);
  }, [lines, now]);
  return index;
}

export function Watch({ state, ...props }: FilmProps & { state: FilmState }) {
  const { server, playing, words } = props;
  const lines = state.film?.lines ?? NO_LINES;
  const index = useLine(lines, playing.now);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [resume, setResume] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const order = useMemo(
    () => (work: Promise<unknown>) =>
      void work.then(
        () => setProblem(null),
        () => setProblem(t.commandFailed),
      ),
    [],
  );
  const pick = (part: LinePart, line: Line) => {
    // The film waits while a word is looked at, and goes on by itself afterwards.
    if (!playing.paused && playing.screen.canControl) {
      setResume(true);
      playing.expect({ paused: true });
      order(playPause(server, playing.screen, false));
    }
    setPicked({ part, line });
  };
  const close = () => {
    const { mode, word, hasLayer } = playing.screen;
    if (hasLayer && word) order(setView(server, playing.screen, { mode: mode ?? "off" }));
    if (resume) {
      playing.expect({ paused: false });
      order(playPause(server, playing.screen, true));
    }
    setResume(false);
    setPicked(null);
  };
  return (
    <>
      <Stage state={state} index={index} known={words.known} onPick={pick} />
      {problem && <p role="alert">{problem}</p>}
      <ModePicker server={server} playing={playing} film={state.film} />
      <Dock server={server} playing={playing} lines={lines} order={order} />
      {picked && <WordSheet {...props} picked={picked} order={order} onClose={close} />}
    </>
  );
}
