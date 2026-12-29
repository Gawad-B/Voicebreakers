import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { stayLocal } from '../../public/workers/stay-local.js';

const HOME = 'http://localhost:5173';
const ELSEWHERE = [
  'https://example.com/v1/log', '//example.com/a', 'http://localhost:9999/a', 'https://localhost:5173/a', 'blob:https://example.com/1',
];
const WAYS_OUT = ['WebSocket', 'WebSocketStream', 'WebTransport', 'EventSource', 'Worker', 'SharedWorker', 'FontFace'];

/** A worker's global scope after the guard has been set up in it. */
function guarded(extra = {}) {
  const fetch = vi.fn(async () => 'answer');
  const open = vi.fn();
  class XMLHttpRequest {}
  XMLHttpRequest.prototype.open = open;
  const scope = { fetch, XMLHttpRequest, location: { href: `${HOME}/workers/hand-worker.js`, origin: HOME }, ...extra };
  stayLocal(scope);
  return { scope, fetch, open };
}

describe('the hand worker', () => {
  it('still loads its own files', async () => {
    const { scope, fetch, open } = guarded();
    const own = [
      '/vendor/models/hand_landmarker.task', `${HOME}/vendor/a.wasm`, `blob:${HOME}/1234`, 'data:text/plain,hi',
      new URL(`${HOME}/a`), { url: `${HOME}/b` },
    ];
    for (const address of own) expect(await scope.fetch(address, { method: 'GET' })).toBe('answer');
    expect(fetch.mock.calls).toEqual(own.map((address) => [address, { method: 'GET' }]));

    const request = new scope.XMLHttpRequest();
    request.open('GET', '/vendor/a.wasm');
    // An undefined third argument would make the request a synchronous one.
    request.open('GET', '/vendor/a.wasm', true);
    expect(open.mock.calls).toEqual([['GET', '/vendor/a.wasm'], ['GET', '/vendor/a.wasm', true]]);
  });

  it('sends nothing anywhere else, and fails like a lost connection', async () => {
    const { scope, fetch, open } = guarded();
    for (const address of ELSEWHERE) {
      await expect(scope.fetch(address, { method: 'POST' })).rejects.toThrow('blocked');
      expect(() => new scope.XMLHttpRequest().open('POST', address)).toThrow('blocked');
    }
    await expect(scope.fetch({ url: ELSEWHERE[0] })).rejects.toThrow('blocked');
    expect(fetch).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });

  it('has no other way out', () => {
    class Cache {
      add() {}
      addAll() {}
    }
    const sendBeacon = vi.fn(() => true);
    const { scope } = guarded({ Cache, navigator: { sendBeacon }, ...Object.fromEntries(WAYS_OUT.map((name) => [name, class {}])) });
    for (const name of WAYS_OUT) expect(() => new scope[name](ELSEWHERE[0])).toThrow('blocked');
    expect(() => new scope.Cache().add(ELSEWHERE[0])).toThrow('blocked');
    expect(() => new scope.Cache().addAll([ELSEWHERE[0]])).toThrow('blocked');
    expect(scope.navigator.sendBeacon(ELSEWHERE[0], 'x')).toBe(false);
    expect(sendBeacon).not.toHaveBeenCalled();
  });

  it('is not given what it never had', () => {
    const { scope } = guarded();
    for (const name of WAYS_OUT) expect(name in scope).toBe(false);
  });

  it('sets the guard up before the library is loaded', () => {
    const source = readFileSync('public/workers/hand-worker.js', 'utf8');
    // Static imports run before the first line of the worker.
    expect(source.match(/^import\b.*$/gm)).toEqual(["import { stayLocal } from './stay-local.js';"]);
    const guard = source.indexOf('\nstayLocal(self);');
    expect(guard).toBeGreaterThan(0);
    expect(source.indexOf("await import('/vendor/mediapipe/vision_bundle.mjs')")).toBeGreaterThan(guard);
  });
});
