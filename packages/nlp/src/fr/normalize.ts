// Normal form of a French word: the key for lemmas and lookups.

/** Spellings with a missing or wrong sign, common in subtitles ("ca", "voila"). */
const ALIASES: ReadonlyMap<string, string> = new Map([
  ["ca", "ça"],
  ["voila", "voilà"],
  ["boite", "boîte"],
  ["trés", "très"],
  ["aprés", "après"],
  ["meme", "même"],
  ["foetus", "fœtus"],
  ["oedipe", "œdipe"],
  ["oesophage", "œsophage"],
]);

/** Lowercase, straight apostrophes, composed accents, "œ" as one letter ("coeur" → "cœur"). */
export function normalizeFr(word: string): string {
  // Most words have no loose accents, and the Jellyfin engine may not know how to join them.
  const composed = /\p{M}/u.test(word) ? word.normalize("NFC") : word;
  const plain = composed
    .toLowerCase()
    .replace(/[’ʼ]/g, "'")
    .replace(/oe(?=u|il)/g, "œ");
  return ALIASES.get(plain) ?? plain;
}
