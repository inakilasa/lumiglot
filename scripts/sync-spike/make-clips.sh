#!/usr/bin/env bash
# Regenerates the M5-T1 spike fixtures in packages/sync/fixtures/spike (deterministic):
# film.en.srt + clips.json + 3 synthetic clips, encoded to Opus (mono, 16 kHz, 24 kbit/s).
# Needs ffmpeg with libopus. See packages/sync/fixtures/spike/SOURCE.md.
set -euo pipefail
cd "$(dirname "$0")/../.."
dir=packages/sync/fixtures/spike
LUMIGLOT_WRITE_CLIPS=1 pnpm exec vitest run packages/sync/src/testing/fixtures.test.ts
for wav in "$dir"/wav/*.wav; do
  name=$(basename "$wav" .wav)
  ffmpeg -hide_banner -loglevel error -y -i "$wav" -ac 1 -ar 16000 -c:a libopus -b:a 24k \
    -map_metadata -1 -fflags +bitexact -flags:a +bitexact "$dir/$name.ogg"
done
rm -r "$dir/wav"
ls -l "$dir"
