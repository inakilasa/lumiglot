// Italian words inside a written run: "l'uomo" is two words, "un po'" keeps its apostrophe, and a
// verb with its pronouns ("dimmelo") is one, as it is read.
import type { Segment } from "../token";

const APOSTROPHE = /^['’]$/;
/** Written with a final apostrophe: articles and prepositions cut before a vowel, and short words. */
const CUT =
  /^(?:l|un|d|c|n|s|m|t|v|gl|dell|all|dall|nell|sull|coll|quell|quest|bell|sant|buon|grand|nessun|qualcun|ciascun|alcun|tutt|mezz|anch|neanch|nient|senz|com|cos|dov|quand|quant|po|mo|be|va|da|di|fa|sta|to|te|vabbe|dev|pover|brav|e|piu|puo|perche|cosi|gia|si|poiche|finche|pe|co|so|\p{L}{2,}t[aà]|\p{L}{3,}r[aàoò])$/iu;
/** Words cut at the front: "'sto", "'ndo", "'sera". */
const CUT_FRONT = /^(?:sto|sta|sti|ste|ndo|notte|sera|giorno|na|no|nvece|ndrangheta|o|a|cazzo)$/iu;
const ELISION = /^\p{L}{1,10}['’](?=\p{L})/u;
const MAX_RUN = 64;

/** "dell'altr'anno" → "dell'", "altr'", "anno": in Italian an inner apostrophe always splits. */
function splitRun(run: string): string[] {
  const elided = run.length > MAX_RUN ? undefined : ELISION.exec(run)?.[0];
  return elided === undefined ? [run] : [elided, ...splitRun(run.slice(elided.length))];
}

/** Gives words the apostrophes the general segmenter cuts off, and splits the ones it joins. */
export function segmentItalian(parts: readonly Segment[]): Segment[] {
  const out: Segment[] = [];
  let isQuoted = false; // after an opening quote, the next apostrophe closes it
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i] as Segment;
    const next = parts[i + 1];
    if (!part.isWord) {
      const isFront =
        APOSTROPHE.test(part.text) &&
        out.at(-1)?.isWord !== true &&
        CUT_FRONT.test(next?.text ?? "") &&
        !APOSTROPHE.test(parts[i + 2]?.text ?? "");
      if (!isFront || !next) {
        if (APOSTROPHE.test(part.text)) isQuoted = !isQuoted;
        out.push(part);
        continue;
      }
      out.push({ text: `${part.text}${next.text}`, isWord: true, index: part.index });
      i += 1;
      continue;
    }
    let index = part.index;
    const pieces = splitRun(part.text);
    pieces.forEach((piece, at) => {
      const isCut =
        !isQuoted &&
        at === pieces.length - 1 &&
        APOSTROPHE.test(next?.text ?? "") &&
        CUT.test(piece);
      const text = isCut ? `${piece}${next?.text}` : piece;
      if (isCut) i += 1;
      out.push({ text, isWord: true, index });
      index += text.length;
    });
  }
  return out;
}
