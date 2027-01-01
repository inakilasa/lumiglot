// Normal form of a Spanish word: the key for lemmas and lookups.

/** Spellings that changed (RAE 2010) or that subtitles often get wrong, where only one word fits. */
const ALIASES: ReadonlyMap<string, string> = new Map(
  `sólo solo|éste este|ésta esta|éstos estos|éstas estas|ése ese|ésa esa|ésos esos|ésas esas
   aquél aquel|aquélla aquella|aquéllos aquellos|aquéllas aquellas|ésto esto|éso eso|mio mío|mios míos|fué fue|fuí fui|dió dio|vió vio
   tí ti|guión guion|crió crio|mas más|aqui aquí|ahi ahí|alli allí|alla allá|asi así|tambien también
   despues después|quizas quizás|quiza quizá|ademas además|detras detrás|jamas jamás|adios adiós
   dificil difícil|facil fácil|ultimo último|unico único|rapido rápido|telefono teléfono
   policia policía|dia día|dias días|mama mamá|podria podría|deberia debería
   estan están|estaras estarás|habia había|habian habían|tenia tenía|tenian tenían
   queria quería|razon razón|corazon corazón|atencion atención|informacion información
   situacion situación|habitacion habitación|algun algún|ningun ningún|segun según`
    .split(/[|\n]/)
    .map((pair) => pair.trim().split(" ") as [string, string]),
);

/** Lowercase, straight apostrophes, composed accents, and one spelling per word. */
export function normalizeEs(word: string): string {
  // Most words have no loose accents, and the Jellyfin engine may not know how to join them.
  const composed = /\p{M}/u.test(word) ? word.normalize("NFC") : word;
  const plain = composed.toLowerCase().replace(/[’ʼ`´]/g, "'");
  return ALIASES.get(plain) ?? plain;
}

const PLAIN: Readonly<Record<string, string>> = { á: "a", é: "e", í: "i", ó: "o", ú: "u" };
/** "diciéndo" → "diciendo": pronouns joined to a verb make it write an accent. */
export const withoutAccents = (word: string) =>
  word.replace(/[áéíóú]/g, (letter) => PLAIN[letter] ?? letter);
