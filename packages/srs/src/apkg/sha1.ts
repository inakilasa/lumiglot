// Tiny synchronous SHA-1 (Anki's note checksum and guids; not used for security).
const encoder = new TextEncoder();
const rotl = (value: number, bits: number) => (value << bits) | (value >>> (32 - bits));

export function sha1(text: string): Uint8Array {
  const data = encoder.encode(text);
  const padded = new Uint8Array(Math.ceil((data.length + 9) / 64) * 64);
  padded.set(data);
  padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor((data.length * 8) / 2 ** 32));
  view.setUint32(padded.length - 4, (data.length * 8) >>> 0);
  const state = new Uint32Array([0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0]);
  const w = new Uint32Array(80);
  for (let block = 0; block < padded.length; block += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(block + i * 4);
    for (let i = 16; i < 80; i++)
      w[i] = rotl(Number(w[i - 3]) ^ Number(w[i - 8]) ^ Number(w[i - 14]) ^ Number(w[i - 16]), 1);
    let a = Number(state[0]);
    let b = Number(state[1]);
    let c = Number(state[2]);
    let d = Number(state[3]);
    let e = Number(state[4]);
    for (let i = 0; i < 80; i++) {
      let f: number;
      let k: number;
      if (i < 20) [f, k] = [(b & c) | (~b & d), 0x5a827999];
      else if (i < 40) [f, k] = [b ^ c ^ d, 0x6ed9eba1];
      else if (i < 60) [f, k] = [(b & c) | (b & d) | (c & d), 0x8f1bbcdc];
      else [f, k] = [b ^ c ^ d, 0xca62c1d6];
      const temp = (rotl(a, 5) + f + e + k + Number(w[i])) | 0;
      e = d;
      d = c;
      c = rotl(b, 30);
      b = a;
      a = temp;
    }
    [a, b, c, d, e].forEach((value, index) => {
      state[index] = Number(state[index]) + value;
    });
  }
  const out = new Uint8Array(20);
  const outView = new DataView(out.buffer);
  state.forEach((word, index) => {
    outView.setUint32(index * 4, word);
  });
  return out;
}
