import { afterEach, describe, expect, it, vi } from 'vitest';
import { joinParts, MODEL_URL, readingParts } from '../../src/ultimate/voiceParts';

const HOST = 'http://game.test';
const MODEL = `${HOST}${MODEL_URL}`;
const STEM = `${HOST}/vendor/models/vosk-ja`;
const PAGE = '<!doctype html><title>Voicebreakers</title>';

const manifest = (size: number, ...parts: number[]) => JSON.stringify({ size, parts });
const good = () => ({ [`${STEM}.json`]: manifest(9, 4, 4, 1), [`${STEM}.part0`]: 'abcd', [`${STEM}.part1`]: 'efgh', [`${STEM}.part2`]: 'i' });

/** A worker's scope on a static host, which answers a missing file with the page. */
function worker(files: Record<string, string>) {
  const asked: string[] = [];
  const plain = vi.fn(async (input: RequestInfo | URL, _options?: RequestInit) => {
    asked.push(String(input));
    return new Response(files[String(input)] ?? PAGE);
  });
  const postMessage = vi.fn();
  const scope = { fetch: plain as typeof fetch, postMessage, location: { href: `blob:${HOST}/1234` } };
  joinParts(scope, MODEL_URL);
  return { scope, plain, asked, postMessage };
}

describe('the fetch of the model inside the worker', () => {
  it('joins the parts in order into one answer with the whole length', async () => {
    const { scope, asked } = worker(good());
    const response = await scope.fetch(MODEL);
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Length')).toBe('9');
    expect(await response.text()).toBe('abcdefghi');
    expect(asked).toEqual([`${STEM}.json`, `${STEM}.part0`, `${STEM}.part1`, `${STEM}.part2`]);
  });

  it('says at most once a second how much is left, and always when nothing is', async () => {
    let now = 5000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    try {
      const { scope, plain, postMessage } = worker(good());
      plain.mockImplementationOnce(async () => new Response(manifest(5, 5)));
      plain.mockImplementationOnce(async () => new Response(new ReadableStream({
        pull(out) {
          now += 400;
          out.enqueue(new Uint8Array(1));
        },
      }, { highWaterMark: 0 })));
      const reader = (await scope.fetch(MODEL)).body!.getReader();
      for (let i = 0; i < 5; i++) await reader.read();
      expect(postMessage.mock.calls).toEqual([4, 1, 0].map((left) => [{ event: 'bytes', left }]));
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('stops the download of a part that is too long', async () => {
    const { scope, plain } = worker(good());
    const cancel = vi.fn();
    plain.mockImplementationOnce(async () => new Response(manifest(4, 4)));
    plain.mockImplementationOnce(async () => new Response(new ReadableStream({
      pull: (out) => out.enqueue(new Uint8Array(5)),
      cancel,
    }, { highWaterMark: 0 })));
    await expect((await scope.fetch(MODEL)).text()).rejects.toThrow('wrong length');
    expect(cancel).toHaveBeenCalled();
  });

  it('asks for a part only when the one before has been read', async () => {
    const { scope, asked } = worker(good());
    const reader = (await scope.fetch(MODEL)).body!.getReader();
    await reader.read();
    expect(asked).not.toContain(`${STEM}.part2`);
    await reader.cancel();
  });

  const short: Record<string, string> = { 'a part that is too short': 'efg', 'a part that is too long': 'efghx', 'a missing part': PAGE };
  for (const [what, body] of Object.entries(short)) {
    it(`fails on ${what}`, async () => {
      const { scope } = worker({ ...good(), [`${STEM}.part1`]: body });
      await expect((await scope.fetch(MODEL)).text()).rejects.toThrow('wrong length');
    });
  }

  it('fails when a part is refused', async () => {
    const { scope, plain } = worker(good());
    plain.mockImplementationOnce(async () => new Response(manifest(9, 9)));
    plain.mockImplementationOnce(async () => new Response('', { status: 404 }));
    await expect((await scope.fetch(MODEL)).text()).rejects.toThrow('404');
  });

  const bad: Record<string, string> = { 'a page': PAGE, 'the wrong sum': manifest(9, 4), 'no parts': manifest(0), 'no list': '{}' };
  for (const [what, body] of Object.entries(bad)) {
    it(`fails on a manifest that is ${what}`, async () => {
      const { scope } = worker({ ...good(), [`${STEM}.json`]: body });
      await expect(scope.fetch(MODEL)).rejects.toThrow();
    });
  }

  it('leaves every other address alone', async () => {
    const { scope, plain } = worker(good());
    const options = { credentials: 'same-origin' } as const;
    for (const address of ['data:text/plain,x', `${HOST}/vendor/models/other.tar.gz`, `${MODEL}?v=2`]) {
      await scope.fetch(address, options);
      expect(plain).toHaveBeenLastCalledWith(address, options);
    }
  });
});

describe('the worker the library starts', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('installs the joining before the library script, and only while the model is made', async () => {
    const started: string[] = [];
    class Plain {
      constructor(url: string) {
        started.push(url);
      }
    }
    vi.stubGlobal('Worker', Plain);
    const blobs: Blob[] = [];
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => `blob:${HOST}/${blobs.push(blob as Blob)}`);
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    const { release } = readingParts(() => new Worker('blob:library'));
    expect(globalThis.Worker).toBe(Plain);
    expect(started).toEqual([`blob:${HOST}/1`]);

    // The text must work on its own, as it does in the worker.
    const plain = vi.fn(async () => new Response(manifest(1, 1)));
    const scope = { fetch: plain as typeof fetch, postMessage: () => {}, location: { href: `blob:${HOST}/1` } };
    const imported: string[] = [];
    new Function('self', 'importScripts', await blobs[0]!.text())(scope, (url: string) => {
      expect(scope.fetch).not.toBe(plain);
      imported.push(url);
    });
    expect(imported).toEqual(['blob:library']);
    expect((await scope.fetch(MODEL)).headers.get('Content-Length')).toBe('1');

    expect(revoke).not.toHaveBeenCalled();
    release();
    expect(revoke).toHaveBeenCalledWith(`blob:${HOST}/1`);
  });

  it('puts Worker back when making the model fails', () => {
    const Plain = class {};
    vi.stubGlobal('Worker', Plain);
    expect(() => readingParts(() => {
      throw new Error('no');
    })).toThrow('no');
    expect(globalThis.Worker).toBe(Plain);
  });
});
