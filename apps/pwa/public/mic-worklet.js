// Microphone capture for the sync engine (AudioWorklet, same-origin file: the CSP allows it).
// Batches the 128-frame render quanta into larger mono blocks and posts them to the page, which
// resamples to 16 kHz. Audio only ever goes to the page's own processing: nothing is sent anywhere.
class MicCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.block = new Float32Array(2048);
    this.filled = 0;
  }

  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    for (let i = 0; i < channel.length; i++) {
      this.block[this.filled++] = channel[i];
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

registerProcessor("mic-capture", MicCapture);
