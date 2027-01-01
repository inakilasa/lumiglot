// French words inside a written run: "l'homme" is two words, "donne-le-moi" three, "peut-être" one.
import type { Segment } from "../segment";

/** One word in spite of its apostrophe or its last part. */
const WHOLE = new Set(
  "aujourd'hui quelqu'un quelqu'une c'est-à-dire rendez-vous m'sieur m'dame".split(" "),
);
const ELISION = /^(?:jusqu|lorsqu|puisqu|quoiqu|qu|[cdjlmnst])['’](?=\p{L})/iu;
const ALONE = /^(?:jusqu|lorsqu|puisqu|quoiqu|qu|[cdjlmnst])['’]$/iu;
/** Pronouns and particles joined to a verb or noun with a hyphen. */
const JOINED = new Set(
  "je tu il elle on nous vous ils elles ce moi toi lui leur le la les y en ci là m' t' l'".split(
    " ",
  ),
);
const HYPHEN = /^[-‐‑]$/;
/** The "t" of "a-t-il" has no meaning: it is shown, never offered as a word. */
const LINKING_T = /^t$/i;
const MAX_RUN = 64;

const plain = (text: string) => text.toLowerCase().replaceAll("’", "'");

/** Hyphenated parts that belong together ("grand", "père") and the pronouns after them. */
function groupParts(parts: readonly string[]): string[] {
  let head = parts.length;
  while (head > 1) {
    const part = plain(parts[head - 1] ?? "");
    const isLink = LINKING_T.test(part) && head < parts.length;
    if (!isLink && !JOINED.has(part)) break;
    head -= 1;
  }
  return [parts.slice(0, head).join("-"), ...parts.slice(head)];
}

/** Word and separator texts of one run without spaces; joined, they give the run back. */
function splitRun(run: string): { text: string; isWord: boolean }[] {
  if (run.length > MAX_RUN || WHOLE.has(plain(run))) return [{ text: run, isWord: true }];
  const elided = ELISION.exec(run)?.[0];
  if (elided !== undefined) {
    return [{ text: elided, isWord: true }, ...splitRun(run.slice(elided.length))];
  }
  // "va-t'en": the elided pronoun in the middle is a part of its own.
  const parts = run.split(/[-‐‑]|(?<=-[mtl]['’])(?=\p{L})/u);
  const out: { text: string; isWord: boolean }[] = [];
  let at = 0;
  groupParts(parts).forEach((text, i) => {
    const isLink = i > 0 && LINKING_T.test(text);
    const gap = run.startsWith(text, at) ? 0 : 1;
    if (gap > 0) out.push({ text: run.slice(at, at + gap), isWord: false });
    // `slice` keeps the hyphen as it was typed.
    out.push({ text: run.slice(at + gap, at + gap + text.length), isWord: !isLink });
    at += gap + text.length;
  });
  return out;
}

/** Joins words the general segmenter cut at a hyphen, then splits every run the French way. */
export function segmentFrench(parts: readonly Segment[]): Segment[] {
  const out: Segment[] = [];
  let i = 0;
  while (i < parts.length) {
    const first = parts[i] as Segment;
    i += 1;
    if (!first.isWord) {
      out.push(first);
      continue;
    }
    let run = first.text;
    while (HYPHEN.test(parts[i]?.text ?? "") && parts[i + 1]?.isWord) {
      run += `${parts[i]?.text}${parts[i + 1]?.text}`;
      i += 2;
    }
    // "l'" on its own: the general segmenter cuts its apostrophe off.
    const alone = `${run}${parts[i]?.text ?? ""}`;
    if (ALONE.test(alone)) {
      out.push({ text: alone, isWord: true, index: first.index });
      i += 1;
      continue;
    }
    let index = first.index;
    for (const piece of splitRun(run)) {
      out.push({ ...piece, index });
      index += piece.text.length;
    }
  }
  return out;
}
