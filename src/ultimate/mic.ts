/** Turns a mic stream into 100 ms chunks, keeping the last half second for a shout that starts early. */

export interface MicCapture {
  readonly sampleRate: number;
  /** The last 500 ms, oldest first. Held in memory only. */
  preRoll(): readonly Float32Array[];
  resume(): void;
  dispose(): void;
}

const PRE_ROLL_CHUNKS = 5;

async function connect(context: AudioContext, stream: MediaStream): Promise<[AudioContext, MediaStreamAudioSourceNode]> {
  try {
    return [context, context.createMediaStreamSource(stream)];
  } catch {
    // Some browsers cannot resample a mic stream, so fall back to the device's own rate.
    await context.close();
    const native = new AudioContext();
    return [native, native.createMediaStreamSource(stream)];
  }
}

export async function captureMic(stream: MediaStream, onChunk: (chunk: Float32Array) => void): Promise<MicCapture> {
  const [context, source] = await connect(new AudioContext({ sampleRate: 16_000 }), stream);
  const ring: Float32Array[] = [];
  try {
    await context.audioWorklet.addModule('/workers/mic-worklet.js');
    const node = new AudioWorkletNode(context, 'mic-chunks', { numberOfOutputs: 0 });
    node.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
      onChunk(data);
      ring.push(data);
      if (ring.length > PRE_ROLL_CHUNKS) ring.shift();
    };
    source.connect(node);
  } catch (error) {
    await context.close();
    throw error;
  }
  // Not awaited: without a user gesture this stays pending until one arrives.
  const resume = () => { void context.resume().catch(() => {}); };
  resume();
  return {
    sampleRate: context.sampleRate,
    preRoll: () => ring,
    resume,
    dispose() {
      ring.length = 0;
      void context.close().catch(() => {});
    },
  };
}
