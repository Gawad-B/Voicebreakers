/** The voice model is too large a file for some static hosts, so setup writes it in parts. The library joins them here. */

/** The library names its stored copy after this address, so it stays as it was when the file was whole. */
export const MODEL_URL = '/vendor/models/vosk-ja.tar.gz';

/** Tells the page how many bytes of the model are still to come. The library passes over an `event` it does not know. */
export interface BytesMessage { event: 'bytes'; left: number }

interface Scope {
  fetch: typeof fetch;
  postMessage(message: BytesMessage): void;
  location: { href: string };
}

/**
 * Makes a fetch of `modelUrl` answer with the joined parts. It is written into the worker as text,
 * so it must not use anything outside itself.
 */
export function joinParts(scope: Scope, modelUrl: string): void {
  const plain = scope.fetch;
  const base = scope.location.href.replace(/^blob:/, '');
  const address = new URL(modelUrl, base).href;
  const stem = address.replace(/\.tar\.gz$/, '');

  async function get(url: string): Promise<Response> {
    const response = await plain.call(scope, url);
    if (!response.ok) throw new Error(`voice model: the server answered ${response.status} for ${url}`);
    return response;
  }

  async function join(): Promise<Response> {
    // A static host may answer a missing file with a page and status 200: it does not read as JSON.
    const { size, parts } = await (await get(`${stem}.json`)).json() as { size: number; parts: number[] };
    if (!Array.isArray(parts) || !parts.every((n) => Number.isInteger(n) && n > 0)
      || parts.reduce((sum, n) => sum + n, 0) !== size || !(size > 0)) {
      throw new Error('voice model: the list of its parts is damaged');
    }
    let next = 0;
    let left = 0;
    let missing = size;
    let told = 0;
    // At most once a second, but always at the end.
    const tell = () => {
      if (missing > 0 && Date.now() - told < 1000) return;
      told = Date.now();
      scope.postMessage({ event: 'bytes', left: missing });
    };
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    // One part at a time, handed on as it arrives.
    const body = new ReadableStream<Uint8Array>({
      async pull(out) {
        for (;;) {
          if (!reader) {
            if (next === parts.length) return out.close();
            reader = (await get(`${stem}.part${next}`)).body!.getReader();
            left = parts[next++]!;
          }
          const { done, value } = await reader.read();
          left -= value?.length ?? 0;
          if (left < 0 || (done && left > 0)) {
            // Or the rest of a part that is too long would still be downloaded.
            reader.cancel().catch(() => {});
            throw new Error(`voice model: part ${next - 1} has the wrong length`);
          }
          if (!done) {
            missing -= value.length;
            tell();
            return out.enqueue(value);
          }
          reader = undefined;
        }
      },
      cancel: () => reader?.cancel(),
    });
    return new Response(body, { status: 200, headers: { 'Content-Length': String(size) } });
  }

  scope.fetch = (input, options) =>
    new URL(input instanceof Request ? input.url : input, base).href === address ? join() : plain.call(scope, input, options);
}

/**
 * Runs `make`, and every worker it starts while it runs reads the model from its parts.
 * Call `release` once those workers have run their script.
 */
export function readingParts<T>(make: () => T): { made: T; release(): void } {
  const Plain = globalThis.Worker;
  const urls: string[] = [];
  const release = () => urls.forEach((url) => URL.revokeObjectURL(url));
  globalThis.Worker = function (script: string | URL, options?: WorkerOptions) {
    const text = `(${joinParts})(self, ${JSON.stringify(MODEL_URL)});\nimportScripts(${JSON.stringify(String(script))});`;
    const url = URL.createObjectURL(new Blob([text], { type: 'application/javascript' }));
    urls.push(url);
    return new Plain(url, options);
  } as unknown as typeof Worker;
  try {
    return { made: make(), release };
  } catch (error) {
    release();
    throw error;
  } finally {
    globalThis.Worker = Plain;
  }
}
