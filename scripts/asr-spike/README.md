# M5-T2 spike — Whisper on device (benchmark harness)

Throw-away benchmark behind [ADR-0004](../../docs/adr/0004-whisper-on-device.md). It is **not part
of the pnpm workspace**: it has its own `package.json`, lockfile and `pnpm-workspace.yaml`, so the
app and CI do not install transformers.js. Nothing here ships in the PWA.

- `src/engine.ts` loads a Whisper model with transformers.js (WASM or WebGPU) and times it.
- `src/film.ts` runs the M5-T3 use case: transcribe a short window (5/8/12 s), then
  `matchTranscript` (in `@lumiglot/sync`) picks the true position among 5 candidates
  (the true start + 4 wrong starts > 30 s away). Also measures WER on whole utterances.
- `src/main.ts` the page: a phone UI (mic) and `globalThis.asrBench` for the headless run.
- `make-testdata.py` builds a 10-minute "film" (speech + SRT, 3 room conditions) from the
  LibriSpeech dummy set. **Downloaded at run time, never committed** (LibriSpeech is CC BY 4.0,
  Panayotov et al. 2015).
- `bench-browser.mjs` drives the page in headless Chromium (Playwright docker image).

Model weights are fetched by the browser from huggingface.co (`Xenova/whisper-*`, Apache-2.0
conversions of OpenAI's MIT weights) and cached in the browser's Cache Storage. They are never
committed. The onnxruntime WASM is served from the page's own origin (`dist/ort/`), not a CDN.

## Run it on a phone (maintainer)
WebGPU, the microphone and the model cache all need a **secure context** (HTTPS or `localhost`).
Multi-threaded WASM also needs cross-origin isolation (COOP/COEP headers).

```sh
pnpm --dir scripts/asr-spike install        # ~200 MB, browser runtime only (see pnpm-workspace.yaml)
pnpm --dir scripts/asr-spike build          # → scripts/asr-spike/dist (static, ~28 MB)
pnpm --dir scripts/asr-spike preview         # serves dist with COOP/COEP on localhost:4173
```

- **Android (Chrome)**: USB debugging on, then `adb reverse tcp:4173 tcp:4173` and open
  `http://localhost:4173/` on the phone (localhost counts as secure, headers included).
- **iPhone (Safari)**: needs HTTPS. Any HTTPS reverse proxy to the preview port works
  (e.g. `tailscale serve 4173` on the dev machine, open the `https://<machine>.<tailnet>.ts.net/`
  URL on the iPhone with Tailscale on). Static hosts without COOP/COEP also work, single-thread.
  (`preview --host` would expose the page to the whole LAN; not needed with either option.)

On the page: pick a config, press **Run**, read the sentence aloud (12 s), wait, press
**Copy result** and paste the JSON into the PR / PROGRESS.md. Run on Wi-Fi: each config
downloads 66–140 MB once. Suggested order per phone: `tiny-fp32enc-wasm`, `base-fp32enc-wasm`,
then on WebGPU (Android Chrome; iOS 26+ Safari) `tiny-fp32enc-webgpu`, `tiny-webgpu`,
`base-webgpu` (ADR-0004 "Device run must confirm"). Close other tabs; plug the
phone in or note the battery level.

What the result means: `coldLoadMs` (download + compile), `warmLoadMs` (from cache, what users
see after the first time), `windows[].medianMs` (time to transcribe 5/8/12 s of audio; Whisper
always encodes a 30 s frame, so short windows are not proportionally cheaper), `werReadAloud`
(word error rate on the sentence, rough: depends on reading it fully).

## Run it headless (agent / CI-less)
```sh
python3 -m venv /tmp/v && /tmp/v/bin/pip install numpy pyarrow soundfile
curl -L -o /tmp/val.parquet https://huggingface.co/datasets/hf-internal-testing/librispeech_asr_dummy/resolve/main/clean/validation-00000-of-00001.parquet
mkdir -p /tmp/testdata && /tmp/v/bin/python -I scripts/asr-spike/make-testdata.py /tmp/val.parquet /tmp/testdata
pnpm --dir scripts/asr-spike build && ln -s /tmp/testdata scripts/asr-spike/dist/testdata
pnpm --dir scripts/asr-spike preview --port 4317 &   # then, in the Playwright image:
node scripts/asr-spike/bench-browser.mjs http://localhost:4317/ tiny-q8-wasm base-q8-wasm > results.json
```
`ASR_THREADS` (default 4) and `ASR_POSITIONS` (windows per size and condition, default 10).

## Text-first locate bench (M7b-T6, ADR-0006)
The Node bench in `packages/sync/src/testing/text-bench` replays the engine on the test film
above, against a 2 h script built from public-domain plays (Project Gutenberg `pg844`, `pg885`,
`pg790` saved as `tune.txt`, `holdout.txt`, `fresh.txt` next to the test data). It lists the
windows it needs in `needed.json`. `bench-windows.mjs` transcribes them with real Whisper tiny
(same served page, in the Playwright image):
```sh
node scripts/asr-spike/bench-windows.mjs http://localhost:4317/ /tmp/testdata/needed.json /tmp/testdata/transcripts-2.json
```
Then run the bench again (it reads every `transcripts*.json`). Full steps in ADR-0006.
Typecheck: `pnpm exec tsc -p scripts/asr-spike/tsconfig.json` (after the install above).
