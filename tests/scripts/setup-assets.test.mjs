import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkEntries, download, isInPlace, isVoiceListing, ITEMS, unsafeEntry } from '../../scripts/setup-assets.mjs';

const DIR = path.resolve('node_modules/.cache/setup-test');
const BODY = 'voicebreakers';
const GOOD = { size: BODY.length, sha256: createHash('sha256').update(BODY).digest('hex') };
const fetcher = async () => new Response(BODY);

beforeAll(() => {
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(DIR, { recursive: true });
});
afterAll(() => rmSync(DIR, { recursive: true, force: true }));

describe('archive entries', () => {
  it('refuses absolute paths and ..', () => {
    for (const name of ['/etc/passwd', '../x', 'a/../../x', 'a\\..\\x', 'C:\\x']) expect(unsafeEntry(name)).toBe(true);
    expect(() => checkEntries(['a/b', '../x'])).toThrow('unsafe');
    expect(() => checkEntries(['a/b', 'a/c..d'])).not.toThrow();
  });

  it('wants the model folder and its acoustic model', () => {
    const top = 'vosk-model-small-ja-0.22/';
    expect(isVoiceListing([top, `${top}am/final.mdl`])).toBe(true);
    expect(isVoiceListing([top, `${top}conf/model.conf`])).toBe(false);
    expect(isVoiceListing([`${top}am/final.mdl`, 'other/file'])).toBe(false);
  });
});

describe('what is skipped', () => {
  const item = { kind: 'download', path: 'file.bin', ...GOOD };

  it('keeps only a file with the right hash', async () => {
    expect(await isInPlace(item, DIR)).toBe(false);
    writeFileSync(path.join(DIR, 'file.bin'), BODY.toUpperCase());
    expect(await isInPlace(item, DIR)).toBe(false);
    writeFileSync(path.join(DIR, 'file.bin'), BODY);
    expect(await isInPlace(item, DIR)).toBe(true);
  });

  it('redoes a copy that is empty or differs in size', async () => {
    const copy = { kind: 'copy', path: 'copy.js', from: 'source.js' };
    writeFileSync(path.join(DIR, 'source.js'), BODY);
    writeFileSync(path.join(DIR, 'copy.js'), '');
    expect(await isInPlace(copy, DIR, DIR)).toBe(false);
    writeFileSync(path.join(DIR, 'copy.js'), 'old');
    expect(await isInPlace(copy, DIR, DIR)).toBe(false);
    writeFileSync(path.join(DIR, 'copy.js'), BODY);
    expect(await isInPlace(copy, DIR, DIR)).toBe(true);
  });

  it('redoes a damaged copy of the right size', async () => {
    const copy = { kind: 'copy', path: 'damaged.js', from: 'whole.js' };
    writeFileSync(path.join(DIR, 'whole.js'), BODY);
    writeFileSync(path.join(DIR, 'damaged.js'), BODY.toUpperCase());
    expect(await isInPlace(copy, DIR, DIR)).toBe(false);
  });

  it('keeps a copy whose package is not installed', async () => {
    writeFileSync(path.join(DIR, 'kept.js'), BODY);
    expect(await isInPlace({ kind: 'copy', path: 'kept.js', from: 'nowhere.js' }, DIR, DIR)).toBe(true);
  });
});

describe('what is set up', () => {
  it('includes the licence and the notice of the hand library', () => {
    expect(ITEMS.map((item) => item.path)).toEqual(expect.arrayContaining(['mediapipe/LICENSE', 'mediapipe/NOTICE']));
  });
});

describe('download', () => {
  it('refuses a wrong hash and leaves nothing behind', async () => {
    const out = path.join(DIR, 'refused');
    const wanted = { size: GOOD.size, sha256: '0'.repeat(64) };
    await expect(download('http://test', path.join(out, 'a'), wanted, { fetcher })).rejects.toThrow('sha256');
    expect(readdirSync(out)).toEqual([]);
  });

  it('places a good file under its final name', async () => {
    const out = path.join(DIR, 'placed');
    await download('http://test', path.join(out, 'a'), GOOD, { fetcher });
    expect(readdirSync(out)).toEqual(['a']);
  });
});
