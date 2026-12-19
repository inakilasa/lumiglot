import { type AudioSource, ChunkQueue, ENGINE_SAMPLE_RATE, StreamResampler } from "@lumiglot/sync";

/** Why the microphone could not be used; the UI maps it to a message. */
export type MicProblem = "denied" | "unavailable";

export class MicError extends Error {
  constructor(
    readonly problem: MicProblem,
    cause?: unknown,
  ) {
    super(`Microphone ${problem}`, { cause });
    this.name = "MicError";
  }
}

export const micProblem = (error: unknown): MicProblem =>
  error instanceof MicError ? error.problem : "unavailable";

const WORKLET_URL = `${import.meta.env.BASE_URL}mic-worklet.js`;

// Processing off: the TV's dialogue is the signal, and echo cancellation would eat it.
const CONSTRAINTS: MediaStreamConstraints = {
  audio: {
    channelCount: 1,
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
  },
};

async function openStream(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw new MicError("unavailable");
  try {
    return await navigator.mediaDevices.getUserMedia(CONSTRAINTS);
  } catch (error) {
    const name = error instanceof DOMException ? error.name : "";
    throw new MicError(
      name === "NotAllowedError" || name === "SecurityError" ? "denied" : "unavailable",
      error,
    );
  }
}

/** Browser microphone as an engine `AudioSource` (16 kHz mono). Opens on `stream`, releases on abort. */
export const browserAudioSource: AudioSource = {
  sampleRate: ENGINE_SAMPLE_RATE,
  async *stream(signal: AbortSignal) {
    signal.throwIfAborted();
    // Created first, still inside the tap's user-gesture window (iOS keeps it suspended otherwise).
    const context = new AudioContext({ latencyHint: "balanced" });
    const media = await openStream().catch((error) => {
      void context.close().catch(() => undefined);
      throw error;
    });
    const queue = new ChunkQueue<Float32Array>();
    const release = () => {
      for (const track of media.getTracks()) track.stop();
      void context.close().catch(() => undefined);
      queue.close();
    };
    signal.addEventListener("abort", release, { once: true });
    try {
      if (signal.aborted) return;
      await context.audioWorklet.addModule(WORKLET_URL);
      const node = new AudioWorkletNode(context, "mic-capture", { channelCount: 1 });
      const resampler = new StreamResampler(context.sampleRate, ENGINE_SAMPLE_RATE);
      node.port.onmessage = (message: MessageEvent<Float32Array>) =>
        queue.push(resampler.push(message.data));
      for (const track of media.getAudioTracks())
        track.addEventListener("ended", () => queue.close());
      const silent = context.createGain();
      silent.gain.value = 0;
      context.createMediaStreamSource(media).connect(node);
      node.connect(silent).connect(context.destination); // pulls the graph; outputs nothing
      await context.resume();
      if (context.state !== "running") throw new MicError("unavailable"); // e.g. iOS refused
      yield* queue;
    } catch (error) {
      if (!signal.aborted)
        throw error instanceof MicError ? error : new MicError("unavailable", error);
    } finally {
      signal.removeEventListener("abort", release);
      release();
    }
  },
};
