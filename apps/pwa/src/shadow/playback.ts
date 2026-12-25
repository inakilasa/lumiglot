import { ENGINE_SAMPLE_RATE } from "@lumiglot/sync";
import { resampleLinear } from "./pcm";

/**
 * Plays the in-memory recording through a fresh audio context (created by the tap, after the
 * microphone was released, so iOS plays it on the speaker at normal volume). Returns `stop`;
 * `onEnd` runs once when it ends or is stopped.
 */
export function playRecording(pcm: Float32Array, onEnd: () => void): () => void {
  const context = new AudioContext();
  const samples = resampleLinear(pcm, ENGINE_SAMPLE_RATE, context.sampleRate);
  const buffer = context.createBuffer(1, samples.length, context.sampleRate);
  buffer.copyToChannel(samples, 0);
  const node = context.createBufferSource();
  node.buffer = buffer;
  node.connect(context.destination);
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    node.onended = null;
    try {
      node.stop();
    } catch {
      // never started or already stopped
    }
    void context.close().catch(() => undefined);
    onEnd();
  };
  node.onended = finish;
  node.start();
  void context.resume().catch(finish);
  return finish;
}
