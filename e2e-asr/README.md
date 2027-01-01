# Real speech-model checks (not in CI)

`main-thread.spec.ts` (M7b-T7) runs the production build with the real Whisper model and runtime,
a fake microphone playing a speech file, and measures the longest gap between animation frames
while the model transcribes. It needs ~120 MB of model files that are never committed.

```sh
pnpm --filter @lumiglot/pwa build                     # without VITE_FAKE_ASR
node scripts/fetch-asr-model.mjs apps/pwa/dist         # verified mirror into dist/asr/
# test film: scripts/asr-spike/README.md ("Run it headless"), e.g. /tmp/testdata
docker run --rm --network host -v "$PWD":/work -v /tmp/testdata:/data:ro -w /work \
  -e ASR_SPEECH_WAV=/data/film-clean.wav -e ASR_SPEECH_SRT=/data/film.srt \
  mcr.microsoft.com/playwright:v1.66.0-noble \
  bash -c "npx -y pnpm@12.29.0 exec playwright test -c playwright.asr.config.ts --trace off"
```

Options: `ASR_WINDOWS` (transcriptions to wait for, default 2), `ASR_WAIT_MS`, and
`ASR_WEBGPU=1` (SwiftShader's CPU-emulated WebGPU adapter, with the user's WebGPU opt-in set: the
probe then runs only at an idle moment after the session; its timings say nothing about real GPUs). Delete `apps/pwa/dist/asr` and the test data
afterwards.

`memory.spec.ts` (iPhone hotfix) runs the same setup and logs the renderer's RSS per step (blank
page, open player, first load + window, session, stop) plus the worker's JS heap and buffers over
CDP. `ASR_SESSION_MS` (default 5 min), `ASR_OPEN_WAIT_MS` (30 s), `ASR_JS_FLAGS` (V8 flags), `ASR_MODEL` (`moonshine`, the default for English films since ADR-0007, or `whisper`: installed from a Spanish film first, then used on the English one). Not iOS
Safari: compare versions with it, not budgets.

`languages.spec.ts` (ADR-0022) checks the French, Italian and Spanish models for real: offered with an iPhone's user agent,
downloaded, and the film found by its words. `ASR_LANG=fr`, `it` or `es`; `ASR_LANG_DIR` holds `<lang>/film-clean.wav`
and `<lang>/film.srt`, made like the English test film from recordings in that language (Google FLEURS was used).
