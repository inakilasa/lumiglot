import { useEffect, useRef, useState } from "react";
import { t } from "../shared/i18n";
import { type Word, wordsSchema } from "../shared/schemas";
import { setView } from "./commands";
import type { FilmProps, Picked } from "./film-props";
import { canSpeak, speak } from "./speak";

interface Props extends FilmProps {
  picked: Picked;
  order: (work: Promise<unknown>) => void;
  onClose: () => void;
}

/** Meanings of the tapped word; null while they are being looked up. */
function useMeanings({ server, picked }: Pick<Props, "server" | "picked">): Word[] | null {
  const [found, setFound] = useState<Word[] | null>(null);
  const { part, line } = picked;
  useEffect(() => {
    let stale = false;
    const body = { line: line.text, index: part.index };
    server.post("Lumiglot/Lookup", body, wordsSchema).then(
      (words) => !stale && setFound(words),
      () => !stale && setFound([]),
    );
    return () => {
      stale = true;
    };
  }, [server, part, line]);
  const hard = part.hard;
  if (!hard) return found;
  return [hard, ...(found ?? []).filter((word) => word.key !== hard.key)];
}

export function WordSheet(props: Props) {
  const { server, playing, words, picked, order, onClose } = props;
  const { screen } = playing;
  const dialog = useRef<HTMLDialogElement>(null);
  const meanings = useMeanings(props);
  useEffect(() => dialog.current?.showModal(), []);
  const main = meanings?.[0];
  const text = main?.key.includes(" ") ? main.key : picked.part.text;
  const { startMs, text: sentence } = picked.line;
  const saved = words.list.saved.some(
    (word) => word.text.toLowerCase() === text.toLowerCase() && word.title === screen.title,
  );
  const save = () => {
    const meaning = main?.gloss ?? "";
    const timestampMs = Math.round(startMs);
    order(words.save({ text, meaning, sentence, title: screen.title, timestampMs }));
  };
  const finish = () => {
    if (onTv) order(setView(server, screen, { mode: screen.mode ?? "off" }));
    onClose();
  };
  const isKnown = main !== undefined && words.known.has(main.key);
  const [onTv, setOnTv] = useState(false);
  const show = () => {
    const mode = screen.mode ?? "off";
    const word = onTv ? {} : { word: text, meaning: main?.gloss ?? "" };
    setOnTv(!onTv);
    order(setView(server, screen, { mode, ...word }));
  };
  return (
    <dialog ref={dialog} className="sheet" aria-labelledby="picked-word" onClose={finish}>
      <h2 id="picked-word">{text}</h2>
      {meanings === null && <p role="status">{t.looking}</p>}
      {meanings?.length === 0 && <p>{t.noMeaning}</p>}
      <ul>
        {meanings?.map((word) => (
          <li key={word.key}>
            {word.key !== text && <strong>{word.key} </strong>}
            {word.gloss}
          </li>
        ))}
      </ul>
      <div className="sheet-actions">
        <button type="button" className="main-action" disabled={saved} onClick={save}>
          {saved ? t.saved : t.save}
        </button>
        {canSpeak && (
          <button type="button" onClick={() => speak(text, screen.lang)}>
            {t.listen}
          </button>
        )}
        {main && (
          <button
            type="button"
            aria-pressed={isKnown}
            onClick={() => order(words.setKnown(main.key, !isKnown))}
          >
            {t.known}
          </button>
        )}
        {screen.hasLayer && main && (
          <button type="button" aria-pressed={onTv} onClick={show}>
            {onTv ? t.shownOnTv : t.showOnTv}
          </button>
        )}
        <button type="button" onClick={() => dialog.current?.close()}>
          {t.close}
        </button>
      </div>
      {main && <p className="source">{t.dictionary}</p>}
    </dialog>
  );
}
