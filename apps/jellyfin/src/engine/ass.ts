// The learner's subtitles as an ASS file: colour, sizes and places that plain subtitles cannot
// have. Apps that cannot draw it get it from Jellyfin already painted on the picture.
import { lineParts } from "../shared/lines";
import type { Line } from "../shared/schemas";
import type { Translation } from "../shared/translation-cards";
import { type WordCard, wordCards } from "../shared/word-cards";
import { layOut } from "./lay-out";
import { shownRows, tvTranslations } from "./translations";

const KNOWN: ReadonlySet<string> = new Set();
/** ASS writes colours as blue-green-red. */
const YELLOW = "&H5CD3FF&";
const WHITE = "&HFFFFFF&";
const LEFT = 115;
/** Above the room for four lines of subtitles. */
const CARDS_BOTTOM = 735;
const CARD_HEIGHT = 62;
const MAX_CARD_TEXT = 60;

const HEADER = `[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Line,Arial,58,&H00FFFFFF,&H00FFFFFF,&H00101010,&H80000000,-1,0,0,0,100,100,0,0,1,3.5,1.5,2,115,115,70,1
Style: Word,Arial,48,&H00FFFFFF,&H00FFFFFF,&H00101010,&H80000000,0,0,0,0,100,100,0,0,1,3.5,1.5,1,115,115,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

/** Subtitle text is untrusted: without braces and backslashes it can give no orders. */
const plain = (text: string) =>
  text
    // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what it removes.
    .replace(/[\u0000-\u0009\u000b\u000c\u000e-\u001f]/g, " ")
    .replaceAll("{", "(")
    .replaceAll("}", ")")
    .replaceAll("\\", "/")
    .replace(/\s*[\r\n]+\s*/g, "\\N");

const colour = (text: string, value: string) => `{\\c${value}}${text}{\\c${WHITE}}`;

function time(ms: number): string {
  const hundredths = Math.max(0, Math.round(ms / 10));
  const two = (value: number) => String(Math.floor(value)).padStart(2, "0");
  const hours = Math.floor(hundredths / 360_000);
  const minutes = two((hundredths / 6_000) % 60);
  return `${hours}:${minutes}:${two((hundredths / 100) % 60)}.${two(hundredths % 100)}`;
}

const event = (
  style: string,
  { startMs, endMs }: { startMs: number; endMs: number },
  text: string,
) => `Dialogue: 0,${time(startMs)},${time(endMs)},${style},,0,0,0,,${text}`;

function original(line: Line): string {
  const text = { ...line, text: line.text.trim() };
  return lineParts(text, KNOWN)
    .map((part) => (part.hard ? colour(plain(part.text), YELLOW) : plain(part.text)))
    .join("");
}

function card(word: WordCard): string {
  const y = CARDS_BOTTOM - word.place * CARD_HEIGHT;
  const gloss = [...word.gloss].slice(0, MAX_CARD_TEXT).join("");
  const text = `${colour(`{\\b1}${plain(word.surface)}{\\b0}`, YELLOW)}  ${plain(gloss)}`;
  return event("Word", word, `{\\q2\\pos(${LEFT},${y})\\fad(150,400)}${text}`);
}

const isLine = (item: Line | Translation): item is Line => "native" in item;

/** Lines may overlap: all of those said at one moment go together, over their translations. */
function withTranslations(lines: readonly Line[]) {
  const all = [...lines, ...tvTranslations(lines)].sort((a, b) => a.startMs - b.startMs);
  return layOut([], all, (_, shown) => {
    const now = shown.flatMap((item) => (isLine(item) ? [original(item)] : []));
    const rows = shownRows(shown.filter((item) => !isLine(item))).map(plain);
    const below = rows.length > 0 ? `{\\fs48\\b0}${rows.join("\\N")}` : "";
    const gap = now.length > 0 && below ? "\\N{\\fs24}\\h\\N" : "";
    return `${now.join("\\N")}${gap}${below}`;
  });
}

/** The whole file; with the translations under the lines when asked. */
export function serializeAss(lines: readonly Line[], withNative: boolean): string {
  const spoken = lines.filter((line) => line.text.trim() !== "");
  const said = withNative
    ? withTranslations(spoken).map((piece) => event("Line", piece, piece.text))
    : spoken.map((line) => event("Line", line, original(line)));
  return `${HEADER}${[...said, ...wordCards(lines).map(card)].join("\n")}\n`;
}
