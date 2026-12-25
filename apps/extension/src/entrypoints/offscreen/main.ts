// Offscreen document (Chrome, M8-T4): opens the tab's sound from the stream id the background got
// after the user's press, plays it back so the user keeps hearing the film, and turns it into speech
// activity (0..1 per 20 ms) with the shared detector. Only those values leave this document; the
// sound is never stored, sent or logged. Closed by the background whenever listening ends.
import { ENGINE_SAMPLE_RATE, SpeechDetector, StreamResampler } from "@lumiglot/sync";
import { browser } from "wxt/browser";
import { captureLagMs } from "../../audio/capture-lag";
import { type CaptureCommand, captureCommandSchema } from "../../shared/audio-messages";

const FRAMES_PER_MESSAGE = 25; // half a second
const WORKLET = "/capture-worklet.js";

interface Capture {
  session: string;
  release(): void;
}
let current: Capture | null = null;

// The wall clock, shared with the page: `performance.timeOrigin + now()` drifts between documents
// made before and after the computer slept (its monotonic part stops during sleep).
const wallNow = () => Date.now();

function report(message: object): void {
  void browser.runtime.sendMessage(message).catch(() => current?.release());
}

async function openStream(streamId: string | null): Promise<MediaStream> {
  if (streamId === null) {
    // E2E build only (a fake microphone); compiled out of real builds, which never open a microphone.
    if (!__FAKE_CAPTURE__) throw new Error("no tab stream");
    return navigator.mediaDevices.getUserMedia({ audio: true });
  }
  // Chrome's tab-capture constraints (not in the standard types).
  const constraints = {
    audio: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: streamId } },
    video: false,
  } as unknown as MediaStreamConstraints;
  return navigator.mediaDevices.getUserMedia(constraints);
}

async function start(session: string, streamId: string | null): Promise<void> {
  current?.release();
  const media = await openStream(streamId);
  const context = new AudioContext({ latencyHint: "interactive" });
  const release = () => {
    for (const track of media.getTracks()) track.stop();
    void context.close().catch(() => undefined);
    if (current?.session === session) current = null;
  };
  current = { session, release };
  try {
    const source = context.createMediaStreamSource(media);
    // Tab capture mutes the tab: send the sound on to the speakers, unchanged.
    if (streamId !== null) source.connect(context.destination);
    await context.audioWorklet.addModule(browser.runtime.getURL(WORKLET));
    const node = new AudioWorkletNode(context, "tab-capture");
    const silent = context.createGain();
    silent.gain.value = 0;
    source.connect(node);
    node.connect(silent).connect(context.destination);
    const resampler = new StreamResampler(context.sampleRate, ENGINE_SAMPLE_RATE);
    const vad = new SpeechDetector(ENGINE_SAMPLE_RATE);
    let batch: number[] = [];
    node.port.onmessage = (event: MessageEvent<Float32Array>) => {
      batch.push(...vad.push(resampler.push(event.data)));
      if (batch.length < FRAMES_PER_MESSAGE) return;
      const lag = captureLagMs({
        contextRate: context.sampleRate,
        detectorRate: ENGINE_SAMPLE_RATE,
        pendingDetectorSamples: vad.pendingSamples,
      });
      report({ type: "capture-frames", session, endWallMs: wallNow() - lag, values: batch });
      batch = [];
    };
    for (const track of media.getAudioTracks())
      track.addEventListener("ended", () => {
        release();
        report({ type: "capture-ended", session });
      });
    await context.resume();
  } catch (error) {
    release();
    throw error;
  }
}

function handle(command: CaptureCommand): Promise<{ ok: boolean }> {
  if (command.type === "capture-stop") {
    current?.release();
    return Promise.resolve({ ok: true });
  }
  return start(command.session, command.streamId).then(
    () => ({ ok: true }),
    () => ({ ok: false }),
  );
}

browser.runtime.onMessage.addListener((raw, sender, respond) => {
  // Only the extension's own service worker gives orders (never a tab).
  if (sender.id !== browser.runtime.id || sender.tab !== undefined) return false;
  const command = captureCommandSchema.safeParse(raw);
  if (!command.success) return false;
  handle(command.data).then(respond);
  return true;
});

addEventListener("pagehide", () => current?.release());
