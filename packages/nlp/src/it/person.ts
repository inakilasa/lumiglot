// Who does what a verb form says, read from its ending: Italian seldom writes the subject.

const IRREGULAR: ReadonlyMap<string, readonly string[]> = new Map(
  Object.entries({
    ho: ["1s"],
    do: ["1s"],
    sto: ["1s"],
    vado: ["1s"],
    so: ["1s"],
    ero: ["1s"],
    sono: ["1s", "3p"],
    hai: ["2s"],
    sei: ["2s"],
    stai: ["2s"],
    vai: ["2s"],
    dai: ["2s"],
    fai: ["2s"],
    sai: ["2s"],
    fui: ["1s"],
  }),
);
/** In order: the first ending that fits. */
const ENDINGS: readonly (readonly [RegExp, readonly string[]])[] = [
  [/mo$/, ["1p"]],
  [/(?:s|[aei])te$/, ["2p"]],
  [/sti$/, ["2s"]],
  [/rai$/, ["2s"]],
  [/rò$/, ["1s"]],
  [/rei$/, ["1s"]],
  // "mi sedetti", "mi misi": the old past, or "you".
  [/(?:tt|nn|bb|pp|ss|rs|[aeiou]s)i$/, ["1s", "2s"]],
  [/(?:ai|ei|ii)$/, ["1s"]],
  [/(?:no|ero)$/, ["3p"]],
  [/o$/, ["1s"]],
  [/i$/, ["2s"]],
];

/** "1s", "2s", "1p", "2p" or "3p"; empty for the third person singular. */
export function personsOf(form: string, lemma: string): ReadonlySet<string> {
  const irregular = IRREGULAR.get(form);
  if (irregular !== undefined) return new Set(irregular);
  // "spero", "abbandono": the ending of "they", but it is the verb's own.
  if (form.endsWith("o") && lemma.slice(0, -3) === form.slice(0, -1)) return new Set(["1s"]);
  return new Set(ENDINGS.find(([ending]) => ending.test(form))?.[1] ?? []);
}
