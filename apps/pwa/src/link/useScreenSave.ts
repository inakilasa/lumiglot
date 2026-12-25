import type { Cue } from "@lumiglot/core";
import type { Selection } from "@lumiglot/nlp";
import { studyDb } from "../data/db";
import { saveItem } from "../saved/store";
import type { LinkSnapshot } from "./link-service";

/**
 * Saving on a subtitle screen (M8-T5a): only when the source is a player that shows its own
 * subtitles (a browser tab), so this device is the remote. Next to a phone that listens to a TV,
 * the phone saves and this screen only looks words up (M7c-T5).
 */
export function useScreenSave(
  snapshot: LinkSnapshot | null,
): ((picked: Selection, cue: Cue) => Promise<void>) | undefined {
  const film = snapshot?.film;
  if (!snapshot?.remote?.saveHere || !film) return undefined;
  return async (picked, cue) => {
    await saveItem(studyDb(), {
      lang: film.lang,
      kind: picked.kind,
      text: picked.text,
      sentence: cue.text,
      title: film.title,
      timestampMs: cue.startMs,
    });
  };
}
