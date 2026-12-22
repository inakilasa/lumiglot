/** Mono PCM16 WAV → float samples (test data from make-testdata.py; checked, not trusted). */
export function readWav16(bytes: Uint8Array): { rate: number; samples: Float32Array } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") throw new Error("not a WAV file");
  let rate = 0;
  for (let at = 12; at + 8 <= bytes.length; ) {
    const size = view.getUint32(at + 4, true);
    if (tag(at) === "fmt ") {
      if (view.getUint16(at + 8, true) !== 1 || view.getUint16(at + 10, true) !== 1)
        throw new Error("only mono PCM");
      if (view.getUint16(at + 22, true) !== 16) throw new Error("only 16-bit");
      rate = view.getUint32(at + 12, true);
    }
    if (tag(at) === "data") {
      const n = Math.floor(Math.min(size, bytes.length - at - 8) / 2);
      const samples = new Float32Array(n);
      for (let i = 0; i < n; i++) samples[i] = view.getInt16(at + 8 + 2 * i, true) / 32_768;
      return { rate, samples };
    }
    at += 8 + size + (size % 2);
  }
  throw new Error("no data chunk");
}
