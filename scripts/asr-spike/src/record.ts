// Records N seconds from the mic, decoded to 16 kHz mono. Stays in the tab (never uploaded).
import { decode16k } from "./engine";

export async function recordSeconds(seconds: number): Promise<Float32Array> {
  // Raw signal, like the app will want when listening to a TV (no voice-call processing).
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  try {
    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    recorder.addEventListener("dataavailable", (event) => chunks.push(event.data));
    const stopped = new Promise<void>((resolve) =>
      recorder.addEventListener("stop", () => resolve()),
    );
    recorder.start();
    await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
    recorder.stop();
    await stopped;
    return decode16k(await new Blob(chunks).arrayBuffer());
  } finally {
    for (const track of stream.getTracks()) track.stop();
  }
}
