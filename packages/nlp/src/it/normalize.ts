// Normal form of an Italian word: the key for lemmas and lookups.

/** Written with an apostrophe of their own: cut words ("un po'") and short orders ("va' via"). */
const CUT_WORDS: ReadonlySet<string> = new Set(
  "po' mo' be' va' da' di' fa' sta' to' te' ca' vabbe' so' pe' co' fra' ve' de' ne' a' e' i'".split(
    " ",
  ),
);
/** Words whose last "e" is closed: "perchè" and "perche'" are "perché". */
const CLOSED_E = /(?:ch|^n|^s|^tr|ntitr|^vicer)e$/;
const GRAVE: Readonly<Record<string, string>> = { a: "à", e: "è", i: "ì", o: "ò", u: "ù" };

/** Signs left out in quick subtitles. Only words that mean nothing without them. */
const ALIASES: ReadonlyMap<string, string> = new Map(
  `perche perché|poiche poiché|finche finché|affinche affinché|benche benché|purche purché
   anziche anziché|cosi così|piu più|puo può|gia già|cioe cioè|pero però|citta città|verita verità
   liberta libertà|universita università|possibilita possibilità|lunedi lunedì|martedi martedì
   mercoledi mercoledì|giovedi giovedì|venerdi venerdì|sicche sicché|giu giù|lassu lassù
   laggiu laggiù|e' è|si' sì|cos cos'|dov dov'|com com'|dell dell'|nell nell'|all all'|sull sull'
   dall dall'|qual' qual|pò po'|và va'|stà sta'|fà fa'|dò do|quì qui|quà qua|sù su|caffe caffè|diro dirò|saro sarò|dovro dovrò|dovra dovrà|potro potrò|potra potrà|avro avrò
   avra avrà|andro andrò|andra andrà|verro verrò|verra verrà|vorro vorrò|vorra vorrà|sapro saprò|fara farà`
    .split(/[|\n]/)
    .map((pair) => pair.trim().split(" ") as [string, string]),
);

/** "citta'" → "città", "perche'" → "perché": an apostrophe typed for the accent. */
function accentFromApostrophe(word: string): string {
  const letter = /^\p{L}+([aeiou])'$/u.exec(word)?.[1];
  if (letter === undefined || CUT_WORDS.has(word)) return word;
  const bare = word.slice(0, -1);
  const accent = CLOSED_E.test(bare) ? "é" : GRAVE[letter];
  return `${bare.slice(0, -1)}${accent}`;
}

/** Lowercase, straight apostrophes, composed accents, and the accent the word really has. */
export function normalizeIt(word: string): string {
  // Most words have no loose accents, and the Jellyfin engine may not know how to join them.
  const composed = /\p{M}/u.test(word) ? word.normalize("NFC") : word;
  const plain = composed.toLowerCase().replace(/[’ʼ`´]/g, "'");
  const alias = ALIASES.get(plain);
  if (alias !== undefined) return alias;
  return accentFromApostrophe(plain.replace(/chè$/, "ché"));
}
