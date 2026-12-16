import { formatClock, type SavedItem } from "@lumiglot/core";

/** Anki text import header: tab separated, HTML allowed in fields, Cloze note type, tags in column 3. */
const HEADER = ["#separator:tab", "#html:true", "#notetype:Cloze", "#tags column:3"].join("\n");
const FORMULA_START = /^[=+\-@\t\r]/;
const ZERO_WIDTH_SPACE = "&#8203;";

/** Escapes HTML plus braces, so untrusted text can never form or close a cloze marker. */
function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("{", "&#123;")
    .replaceAll("}", "&#125;");
}

/** One quoted field; a leading formula character gets an invisible HTML prefix (spreadsheets). */
export function csvField(value: string): string {
  const flat = value.replace(/\r\n|\r|\n/g, " ");
  const safe = FORMULA_START.test(flat) ? `${ZERO_WIDTH_SPACE}${flat}` : flat;
  return `"${safe.replaceAll('"', '""')}"`;
}

/** Index of `word` in `sentence`, ignoring case; -1 when absent or when lowercasing shifts offsets. */
function indexOfIgnoreCase(sentence: string, word: string): number {
  const lower = sentence.toLowerCase();
  if (word === "" || lower.length !== sentence.length) return -1;
  return lower.indexOf(word.toLowerCase());
}

/** Sentence as an Anki cloze note; when the word is not in the line, the cloze is added below it. */
export function clozeField(item: SavedItem): string {
  const { sentence, text: word } = item;
  const index = indexOfIgnoreCase(sentence, word);
  const hidden = (value: string) => `{{c1::${escapeHtml(value).replaceAll(":", "&#58;")}}}`;
  if (index < 0) return `${escapeHtml(sentence)}<br>${hidden(word)}`;
  const end = index + word.length;
  return `${escapeHtml(sentence.slice(0, index))}${hidden(sentence.slice(index, end))}${escapeHtml(sentence.slice(end))}`;
}

function sourceField(item: SavedItem): string {
  const parts = [
    item.titleRef?.title,
    item.timestampMs === undefined ? undefined : formatClock(item.timestampMs),
  ].filter((part): part is string => part !== undefined && part !== "");
  return escapeHtml(parts.join(" · "));
}

function tagOf(item: SavedItem): string {
  return `lumiglot ${item.lang.replace(/[^A-Za-z0-9_-]/g, "")}`.trim();
}

/** The Cloze note of a saved item: HTML-escaped fields ready for Anki, plus its tags. */
export function ankiNote(item: SavedItem): { text: string; backExtra: string; tags: string } {
  const back = [`<b>${escapeHtml(item.text)}</b>`, escapeHtml(item.note ?? ""), sourceField(item)];
  return {
    text: clozeField(item),
    backExtra: back.filter((part) => part !== "").join("<br>"),
    tags: tagOf(item),
  };
}

/**
 * Saved items as an Anki-importable text file (Cloze note type). Columns: cloze sentence (Text),
 * back extra (word, note, source), tags. Subtitle text is untrusted: HTML-escaped for Anki and
 * formula-neutralised for spreadsheets.
 */
export function savedItemsToAnkiCsv(items: readonly SavedItem[]): string {
  const rows = items.map((item) => {
    const note = ankiNote(item);
    return [csvField(note.text), csvField(note.backExtra), csvField(note.tags)].join("\t");
  });
  return `${[HEADER, ...rows].join("\n")}\n`;
}
