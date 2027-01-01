// Words of a line or of a transcript, folded so that writing differences do not count as
// misses: case, accents, apostrophe shapes, English contractions and small numbers.
import { segmentLine } from "../segment";

/** One word as it can be written; two tokens match when they share a spelling. */
export interface SpokenToken {
  readonly spellings: readonly string[];
  /** Has a digit: transcripts write numbers in too many ways to judge a miss fairly. */
  readonly numeric: boolean;
}

const APOSTROPHES = /[\u2019\u02bc\u2018`\u00b4]/g;
const MARKS = /\p{M}/gu;
const DIGIT = /\p{Nd}/u;

/** Lowercase, no accents, one apostrophe shape. */
export function foldWord(word: string): string {
  return word.normalize("NFKD").replace(MARKS, "").toLowerCase().replace(APOSTROPHES, "'");
}

const WHOLE_EN: Record<string, string[][]> = {
  "can't": [["can"], ["not"]],
  cannot: [["can"], ["not"]],
  "won't": [["will"], ["not"]],
  "shan't": [["shall"], ["not"]],
  "ain't": [["ain't", "is", "am", "are"], ["not"]],
  "let's": [["let"], ["us", "s"]],
  gonna: [["gonna", "going"], ["to"]],
  wanna: [["wanna", "want"], ["to"]],
  gotta: [["gotta", "got"], ["to"]],
};

const SUFFIX_EN: [string, string[]][] = [
  ["n't", ["not"]],
  ["'re", ["are"]],
  ["'m", ["am"]],
  ["'ll", ["will"]],
  ["'ve", ["have"]],
  ["'d", ["would", "had", "d"]],
  ["'s", ["is", "has", "s"]],
];

/** "don't" → do + not, "it's" → it + is/has/s (either side may be written out). */
function expandEnglish(word: string): string[][] {
  const whole = WHOLE_EN[word];
  if (whole) return whole;
  for (const [suffix, meanings] of SUFFIX_EN) {
    if (word.length > suffix.length && word.endsWith(suffix)) {
      return [[word.slice(0, -suffix.length)], meanings];
    }
  }
  return [[word]];
}

const NUMBERS: Record<string, readonly string[]> = {
  en: ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"],
  es: ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez"],
  fr: ["zero", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix"],
  de: ["null", "eins", "zwei", "drei", "vier", "funf", "sechs", "sieben", "acht", "neun", "zehn"],
  it: ["zero", "uno", "due", "tre", "quattro", "cinque", "sei", "sette", "otto", "nove", "dieci"],
  pt: ["zero", "um", "dois", "tres", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez"],
};

/** "3" also reads "three" and "three" also reads "3" (0–10, languages with a table). */
function withNumber(spellings: string[], numbers: readonly string[] | undefined): string[] {
  if (!numbers) return spellings;
  const more = [...spellings];
  for (const spelling of spellings) {
    const asWord = numbers[Number(spelling)];
    if (/^\d{1,2}$/.test(spelling) && asWord) more.push(asWord);
    const asDigit = numbers.indexOf(spelling);
    if (asDigit >= 0) more.push(String(asDigit));
  }
  return more;
}

/** French "peut-être" is one word, but transcripts may write its parts apart. */
const splitJoined = (word: string, base: string): string[][] =>
  (base === "fr" ? word.split("-") : [word]).filter((part) => part !== "").map((part) => [part]);

const bare = (spelling: string) => spelling.replace(/'/g, "");

/** The tokens one written word stands for ("don't" is two). */
export function tokensOfWord(word: string, lang: string): SpokenToken[] {
  const base = (lang.split("-")[0] ?? "").toLowerCase();
  const folded = foldWord(word);
  const parts = base === "en" ? expandEnglish(folded) : splitJoined(folded, base);
  return parts.map((spellings) => {
    const all = withNumber(spellings.map(bare), NUMBERS[base]);
    return { spellings: [...new Set(all)], numeric: DIGIT.test(folded) };
  });
}

/** Every word of `text` in order, as tokens; punctuation and spaces are dropped. */
export function spokenTokens(text: string, lang: string): SpokenToken[] {
  return segmentLine(text, lang)
    .filter((part) => part.isWord)
    .flatMap((part) => tokensOfWord(part.text, lang));
}
