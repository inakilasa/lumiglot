import { t } from "../shared/i18n";
import { seek } from "./commands";
import { downloadWords } from "./export-words";
import type { FilmProps } from "./film-props";
import { disconnect, hasOwnToken } from "./session";

/** Saved words, newest first, and the way to take them to the app for its spaced review. */
export function SavedList({ server, playing, words }: FilmProps) {
  const { screen } = playing;
  const saved = [...words.list.saved].sort((a, b) => b.createdAt - a.createdAt);
  const go = (ms: number) => {
    playing.expect({ positionMs: ms });
    seek(server, screen, ms).catch(() => undefined);
  };
  return (
    <section className="list">
      <h2>{t.tabSaved}</h2>
      {saved.length === 0 && <p>{t.savedNone}</p>}
      <ul>
        {saved.map((word) => (
          <li key={word.id}>
            <div>
              <strong>{word.text}</strong> {word.meaning}
              <p>{word.sentence}</p>
              {word.title === screen.title && screen.canSeek && (
                <button
                  type="button"
                  className="inline-action"
                  onClick={() => go(word.timestampMs)}
                >
                  {t.goThere}
                </button>
              )}
            </div>
            <button type="button" onClick={() => void words.remove(word.id).catch(() => undefined)}>
              {t.forget}
            </button>
          </li>
        ))}
      </ul>
      {saved.length > 0 && (
        <>
          <button type="button" className="main-action" onClick={() => downloadWords(saved)}>
            {t.exportWords}
          </button>
          <p>{t.exportText}</p>
        </>
      )}
      {hasOwnToken() && (
        <button type="button" className="quiet" onClick={() => void disconnect(server)}>
          {t.signOut}
        </button>
      )}
    </section>
  );
}
