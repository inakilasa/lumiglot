// Our own test material for M8-T4 (no third-party audio or text): a 90 s speech-like WAV made with the
// sync package's synthetic film, and subtitle files for it, one 3 s early (the file the extension must
// fix by listening), one that matches, and one of another part of the film. Written to
// apps/extension/test-page/generated (not in git).
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { formatTimestamp } from "../packages/subtitles/src/timestamp";
import { CLIP_RATE, syntheticFilm } from "../packages/sync/src/testing/clips";
import { setLevel } from "../packages/sync/src/testing/room";
import { renderSpeech } from "../packages/sync/src/testing/speech";
import { encodeWav } from "../packages/sync/src/testing/wav";

export const OWN_DIR = resolve("apps/extension/test-page/generated");
/** Film position the clip starts at (video time 0). */
const FROM_MS = 1_200_000;
export const CLIP_MS = 90_000;
/** The "wrong" file shows each line this much too early. */
export const EARLY_MS = 3_000;

function srt(cues: Array<{ startMs: number; endMs: number; text: string }>): string {
  const time = (ms: number) => formatTimestamp(ms, ",");
  return cues
    .map((c, i) => `${i + 1}\n${time(c.startMs)} --> ${time(c.endMs)}\n${c.text}\n`)
    .join("\n");
}

export function writeOwnAudioFixtures(): void {
  mkdirSync(OWN_DIR, { recursive: true });
  const film = syntheticFilm();
  const samples = setLevel(
    renderSpeech(film.speech, CLIP_RATE, FROM_MS, (CLIP_MS * CLIP_RATE) / 1000),
    -20,
  );
  writeFileSync(resolve(OWN_DIR, "speech.wav"), encodeWav(samples, CLIP_RATE));
  const cues = film.cues
    .filter((c) => c.startMs >= FROM_MS && c.endMs <= FROM_MS + CLIP_MS)
    .map((c) => ({ startMs: c.startMs - FROM_MS, endMs: c.endMs - FROM_MS, text: c.text }));
  writeFileSync(resolve(OWN_DIR, "match.srt"), srt(cues));
  const early = cues
    .map((c) => ({ ...c, startMs: c.startMs - EARLY_MS, endMs: c.endMs - EARLY_MS }))
    .filter((c) => c.startMs >= 0);
  writeFileSync(resolve(OWN_DIR, "early.srt"), srt(early));
  // Lines of another part of the film: listening must not find an offset for it.
  const OTHER_MS = 3_000_000;
  const other = film.cues
    .filter((c) => c.startMs >= OTHER_MS && c.endMs <= OTHER_MS + CLIP_MS)
    .map((c) => ({ startMs: c.startMs - OTHER_MS, endMs: c.endMs - OTHER_MS, text: c.text }));
  writeFileSync(resolve(OWN_DIR, "other.srt"), srt(other));
}
