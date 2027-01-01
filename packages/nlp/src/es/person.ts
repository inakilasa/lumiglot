// Who does what a verb form says, read from its ending: Spanish seldom writes the subject.

/** Old pasts of the first person that end like a third one: "me puse", "me vine". */
const IRREGULAR_FIRST = /^(?:\p{L}*(?:uve|upe|use|ude|ice|ise|ine|ije|aje)|fui|vi|di|he)$/u;
/** "se puso", "vino": the third person of those pasts ends like "I". */
const IRREGULAR_THIRD = /(?:uvo|upo|uso|udo|izo|iso|ino|ijo|ajo)$/u;
/** In order: the first ending that fits. */
const ENDINGS: readonly (readonly [RegExp, readonly string[]])[] = [
  [/mos$/, ["1p"]],
  [/(?:[áé]is|[^aeiou]ís|steis|[aeií]d)$/, ["2p"]],
  [/(?:stes?|s)$/, ["2s"]],
  [/n$/, ["3p"]],
  [/(?:[oéí]|oy)$/, ["1s"]],
  // "me llamaba", "me iría": also "he called me", but oneself is the usual reading.
  [/(?:ía|ba)$/, ["1s"]],
];

/** "1s", "2s", "1p", "2p" or "3p"; empty for the third person singular. */
export function personsOf(form: string): ReadonlySet<string> {
  if (IRREGULAR_THIRD.test(form)) return new Set();
  if (IRREGULAR_FIRST.test(form)) return new Set(["1s"]);
  return new Set(ENDINGS.find(([ending]) => ending.test(form))?.[1] ?? []);
}
