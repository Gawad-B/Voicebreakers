/** Numbers that say whether a sound is healthy. */
export interface Metrics {
  seconds: number;
  peak: number;
  rms: number;
  dcOffset: number;
  /** -1 if nothing is audible. */
  firstAudibleMs: number;
}

/** -40 dBFS. */
const AUDIBLE = 0.01;

export function measure(channels: readonly Float32Array[], sampleRate: number): Metrics {
  const length = channels[0]!.length;
  let squares = 0;
  let dcOffset = 0;
  let first = -1;
  let peak = 0;
  for (const data of channels) {
    let sum = 0;
    for (let i = 0; i < data.length; i++) {
      const v = data[i]!;
      sum += v;
      peak = Math.max(peak, Math.abs(v));
      squares += v * v;
      if (Math.abs(v) > AUDIBLE && (first < 0 || i < first)) first = i;
    }
    dcOffset = Math.max(dcOffset, Math.abs(sum / length));
  }
  return {
    seconds: length / sampleRate,
    peak,
    rms: Math.sqrt(squares / (length * channels.length)),
    dcOffset,
    firstAudibleMs: first < 0 ? -1 : (first / sampleRate) * 1000,
  };
}
