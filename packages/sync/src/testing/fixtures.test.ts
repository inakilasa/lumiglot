import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseSubtitles, serializeSrt } from "@lumiglot/subtitles";
import { describe, expect, it } from "vitest";
import { CLIP_RATE, CLIPS, renderClip, syntheticFilm } from "./clips";
import { encodeWav } from "./wav";

// The spike fixtures are generated, never hand-edited: `scripts/sync-spike/make-clips.sh`.
const dir = join(import.meta.dirname, "..", "..", "fixtures", "spike");
const manifest = () =>
  CLIPS.map(({ id, mediaStartMs, durationMs, conditions }) => ({
    id,
    mediaStartMs,
    durationMs,
    conditions,
  }));

if (process.env.LUMIGLOT_WRITE_CLIPS === "1") {
  const film = syntheticFilm();
  mkdirSync(join(dir, "wav"), { recursive: true });
  writeFileSync(join(dir, "film.en.srt"), serializeSrt(film.cues));
  writeFileSync(join(dir, "clips.json"), `${JSON.stringify(manifest(), null, 2)}\n`);
  for (const spec of CLIPS)
    writeFileSync(join(dir, "wav", `${spec.id}.wav`), encodeWav(renderClip(film, spec), CLIP_RATE));
}

describe("spike fixtures are reproducible", () => {
  it("film.en.srt is exactly the synthetic film's cues", () => {
    const { cues } = parseSubtitles(readFileSync(join(dir, "film.en.srt"), "utf8"));
    expect(cues).toEqual(syntheticFilm().cues);
  });

  it("clips.json matches the clip specs", () => {
    const committed: unknown = JSON.parse(readFileSync(join(dir, "clips.json"), "utf8"));
    expect(committed).toEqual(manifest());
  });

  it("renders identical audio on every run", () => {
    const film = syntheticFilm();
    const spec = { ...(CLIPS[1] ?? CLIPS[0]), durationMs: 2_000 } as (typeof CLIPS)[number];
    expect(renderClip(film, spec)).toEqual(renderClip(film, spec));
  });
});
