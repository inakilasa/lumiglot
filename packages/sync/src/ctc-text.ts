/**
 * The text of a CTC speech model (Citrinet, ADR-0022). Such a model gives one score per word
 * piece for every 80 ms of audio; the text is the best piece of each step, with repeats merged
 * and the "blank" (nothing said) removed. It cannot write more than it is given audio for, so it
 * has none of Whisper's or Moonshine's loops.
 */

/** The model's word pieces, one per line; the blank is the id after the last one. */
export function parsePieces(file: string): string[] {
  const pieces = file.replace(/\n$/, "").split("\n");
  if (pieces.length < 2 || pieces.some((piece) => piece === "")) {
    throw new Error("Bad word-piece list");
  }
  return pieces;
}

const WORD_START = /▁/g;
const UNKNOWN = "<unk>";

/** `scores`: steps × (pieces + 1) values, step after step. */
export function ctcText(scores: Float32Array, pieces: readonly string[]): string {
  const classes = pieces.length + 1;
  if (scores.length % classes !== 0) throw new Error("Scores do not match the word pieces");
  let text = "";
  let last = pieces.length;
  for (let at = 0; at < scores.length; at += classes) {
    let best = 0;
    for (let k = 1; k < classes; k++) {
      if ((scores[at + k] ?? 0) > (scores[at + best] ?? 0)) best = k;
    }
    const piece = pieces[best];
    if (best !== last && piece !== undefined && piece !== UNKNOWN) text += piece;
    last = best;
  }
  return text.replace(WORD_START, " ").trim();
}
