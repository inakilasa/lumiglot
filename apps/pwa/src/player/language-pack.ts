// The words of each language the app can teach: fetched only when a film or test needs them.
import { buildPack, type StudyLang, type WordLists } from "@lumiglot/nlp";

export type LoadedPack = ReturnType<typeof buildPack>;

// CC BY-SA, see SOURCE.md in data/en, data/fr, data/it and data/es.
const LISTS: Readonly<Record<StudyLang, () => Promise<WordLists>>> = {
  en: async () => {
    const frequency = await import("../../../../data/en/frequency-25k.txt?raw");
    return { frequency: frequency.default, lemmas: "" };
  },
  fr: async () => {
    const [frequency, lemmas] = await Promise.all([
      import("../../../../data/fr/frequency-25k.txt?raw"),
      import("../../../../data/fr/lemmas.txt?raw"),
    ]);
    return { frequency: frequency.default, lemmas: lemmas.default };
  },
  it: async () => {
    const [frequency, lemmas] = await Promise.all([
      import("../../../../data/it/frequency-25k.txt?raw"),
      import("../../../../data/it/lemmas.txt?raw"),
    ]);
    return { frequency: frequency.default, lemmas: lemmas.default };
  },
  es: async () => {
    const [frequency, lemmas] = await Promise.all([
      import("../../../../data/es/frequency-25k.txt?raw"),
      import("../../../../data/es/lemmas.txt?raw"),
    ]);
    return { frequency: frequency.default, lemmas: lemmas.default };
  },
};

const loading = new Map<StudyLang, Promise<LoadedPack>>();

export function loadLanguagePack(
  lang: StudyLang,
  lists: () => Promise<WordLists> = LISTS[lang],
): Promise<LoadedPack> {
  const started = loading.get(lang);
  if (started) return started;
  const pack = lists()
    .then((texts) => buildPack(lang, texts))
    .catch((error: unknown) => {
      loading.delete(lang); // let a later visit retry, e.g. after coming back online
      throw error;
    });
  loading.set(lang, pack);
  return pack;
}
