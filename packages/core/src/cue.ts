/** One subtitle cue. Times are milliseconds from the start of the media; `text` is plain text. */
export interface Cue {
  id: string;
  startMs: number;
  endMs: number;
  text: string;
}
