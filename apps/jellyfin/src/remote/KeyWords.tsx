import { t } from "../shared/i18n";
import type { Film } from "../shared/schemas";
import type { FilmProps } from "./film-props";

/** Words worth knowing before the film starts. */
export function KeyWords({ playing, words, film }: FilmProps & { film: Film | null }) {
  const { title } = playing.screen;
  const list = film?.keyWords.filter((word) => !words.known.has(word.key)) ?? [];
  const isSaved = (key: string) =>
    words.list.saved.some((w) => w.text === key && w.title === title);
  return (
    <section className="list">
      <h2>{t.beforeTitle}</h2>
      {film?.difficulty && <p>{t[film.difficulty]}</p>}
      {list.length === 0 && <p>{t.beforeNone}</p>}
      <ul>
        {list.map(({ key, gloss, sentence, startMs }) => (
          <li key={key}>
            <div>
              <strong>{key}</strong> {gloss}
              <p>{sentence}</p>
            </div>
            <button
              type="button"
              disabled={isSaved(key)}
              onClick={() =>
                void words
                  .save({ text: key, meaning: gloss, sentence, title, timestampMs: startMs })
                  .catch(() => undefined)
              }
            >
              {isSaved(key) ? t.saved : t.save}
            </button>
          </li>
        ))}
      </ul>
      {list.length > 0 && <p className="source">{t.dictionary}</p>}
    </section>
  );
}
