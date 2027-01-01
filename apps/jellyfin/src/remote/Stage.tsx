import { t } from "../shared/i18n";
import { type LinePart, lineParts } from "../shared/lines";
import type { Line } from "../shared/schemas";
import type { FilmState } from "./useFilm";

interface Props {
  state: FilmState;
  index: number;
  known: ReadonlySet<string>;
  onPick: (part: LinePart, line: Line) => void;
  onSubtitles: () => void;
}

/** The line being said, big, with its translation and its hard words. The last one stays in silences. */
export function Stage({ state, index, known, onPick, onSubtitles }: Props) {
  if (state.status !== "ready") {
    const text = { loading: t.preparing, noSubtitles: t.noSubtitles, failed: t.failed };
    return (
      <section className="stage">
        <p className="stage-note" role="status">
          {text[state.status]}
        </p>
        {state.status !== "loading" && (
          <button type="button" className="main-action" onClick={onSubtitles}>
            {t.chooseSubtitles}
          </button>
        )}
      </section>
    );
  }
  const { lines } = state.film;
  const line = lines[index];
  if (!line) {
    return (
      <section className="stage">
        <p className="stage-note">{t.waitingLine}</p>
      </section>
    );
  }
  const words = line.words.filter((word) => !known.has(word.key));
  return (
    <section className="stage">
      <p className="previous-line">{lines[index - 1]?.text}</p>
      <p className="current-line">
        {lineParts(line, known).map((part) =>
          part.isWord ? (
            <button
              key={part.index}
              type="button"
              className={part.hard ? "word hard" : "word"}
              onClick={() => onPick(part, line)}
            >
              {part.text}
            </button>
          ) : (
            part.text
          ),
        )}
      </p>
      {line.native && <p className="native-line">{line.native}</p>}
      {words.length > 0 && (
        <dl className="glossary">
          {words.map((word) => (
            <div key={word.key}>
              <dt>{word.surface}</dt>
              <dd>{word.gloss}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
