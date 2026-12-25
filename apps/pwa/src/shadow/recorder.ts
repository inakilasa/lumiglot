import type { AudioSource } from "@lumiglot/sync";
import { createBrowserAudioSource } from "../mic/browser-mic";
import { joinChunks, limitSamples } from "./pcm";

/**
 * Records the learner's voice into memory until `stop` aborts or the 15 s limit (`hitLimit`). The microphone
 * is released as soon as either happens (the source closes its tracks on abort). Must be called
 * from the tap itself (iOS starts the audio context only inside a user gesture).
 */
export async function recordVoice(
  stop: AbortSignal,
  onProgress: (samples: number) => void,
  source: AudioSource = createBrowserAudioSource(),
): Promise<{ pcm: Float32Array; hitLimit: boolean }> {
  const max = limitSamples(source.sampleRate);
  const chunks: Float32Array[] = [];
  let total = 0;
  let hitLimit = false;
  const inner = new AbortController();
  const forward = () => inner.abort();
  stop.addEventListener("abort", forward, { once: true });
  if (stop.aborted) inner.abort();
  try {
    for await (const chunk of source.stream(inner.signal)) {
      chunks.push(chunk);
      total += chunk.length;
      onProgress(Math.min(total, max));
      if (inner.signal.aborted) break;
      if (total >= max) {
        hitLimit = true;
        break;
      }
    }
  } finally {
    stop.removeEventListener("abort", forward);
    inner.abort(); // ends the stream: the microphone is free at once
  }
  return { pcm: joinChunks(chunks, max), hitLimit };
}
