// Tab sound for the offset search (M8-T4), inside the offscreen document only. Batches the 128-frame
// render quanta into mono blocks for the document's speech detector. Nothing is stored or sent.
class TabCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.block = new Float32Array(2048);
    this.filled = 0;
  }

  process(inputs) {
    const input = inputs[0];
    const left = input?.[0];
    if (!left) return true;
    const right = input[1];
    for (let i = 0; i < left.length; i++) {
      this.block[this.filled++] = right ? (left[i] + right[i]) / 2 : left[i];
      if (this.filled === this.block.length) {
        const out = this.block;
        this.block = new Float32Array(out.length);
        this.filled = 0;
        this.port.postMessage(out, [out.buffer]);
      }
    }
    return true;
  }
}

registerProcessor("tab-capture", TabCapture);
