// Collects the mic's first channel into chunks of about 100 ms and hands them to the page.
class MicChunks extends AudioWorkletProcessor {
  chunk = new Float32Array(Math.round(sampleRate * 0.1));
  filled = 0;

  process(inputs) {
    const input = inputs[0]?.[0];
    if (!input) return true;
    for (let at = 0; at < input.length;) {
      const take = Math.min(input.length - at, this.chunk.length - this.filled);
      this.chunk.set(input.subarray(at, at + take), this.filled);
      at += take;
      this.filled += take;
      if (this.filled === this.chunk.length) {
        this.port.postMessage(this.chunk, [this.chunk.buffer]);
        this.chunk = new Float32Array(Math.round(sampleRate * 0.1));
        this.filled = 0;
      }
    }
    return true;
  }
}

registerProcessor('mic-chunks', MicChunks);
