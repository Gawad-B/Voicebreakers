import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  checkEntries, download, isInPlace, isVoiceListing, ITEMS, setUp, splitFile, unsafeEntry, unzip,
} from '../../scripts/setup-assets.mjs';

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

  it('removes an unfinished download beside a good file', async () => {
    writeFileSync(path.join(DIR, 'file.bin'), BODY);
    writeFileSync(path.join(DIR, 'file.bin.part'), 'voice');
    expect(await setUp(item, DIR)).toBe(false);
    expect(existsSync(path.join(DIR, 'file.bin.part'))).toBe(false);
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

describe('the voice model in parts', () => {
  const item = { kind: 'voice', path: 'vosk-ja.json' };
  const folder = path.join(DIR, 'voice');
  const at = (name) => path.join(folder, name);
  const listed = () => readdirSync(folder).sort();
  let whole;

  beforeAll(() => {
    const model = path.join(DIR, 'pack', 'vosk-model-small-ja-0.22', 'am');
    mkdirSync(model, { recursive: true });
    writeFileSync(path.join(model, 'final.mdl'), randomBytes(5000));
    execFileSync('tar', ['-czf', 'model.tar.gz', 'vosk-model-small-ja-0.22'], { cwd: path.join(DIR, 'pack') });
    whole = readFileSync(path.join(DIR, 'pack', 'model.tar.gz'));
  });

  async function split(bytes = whole, partBytes = 2000) {
    rmSync(folder, { recursive: true, force: true });
    mkdirSync(folder);
    writeFileSync(at('vosk-ja.tar.gz'), bytes);
    await splitFile(at('vosk-ja.tar.gz'), at('vosk-ja.json'), partBytes);
  }

  const joined = () => {
    const { parts } = JSON.parse(readFileSync(at('vosk-ja.json'), 'utf8'));
    return Buffer.concat(parts.map((_, i) => readFileSync(at(`vosk-ja.part${i}`))));
  };

  it('is cut and joins to the same bytes, without the whole file', async () => {
    await split();
    expect(listed()).toEqual(['vosk-ja.json', 'vosk-ja.part0', 'vosk-ja.part1', 'vosk-ja.part2']);
    expect(joined().equals(whole)).toBe(true);
    const { size, parts } = JSON.parse(readFileSync(at('vosk-ja.json'), 'utf8'));
    expect(size).toBe(whole.length);
    expect(parts).toEqual([2000, 2000, whole.length - 4000]);
    expect(await isInPlace(item, folder)).toBe(true);
  });

  it('leaves no part of an older cut', async () => {
    await split(whole, 1000);
    writeFileSync(at('vosk-ja.tar.gz'), whole);
    await splitFile(at('vosk-ja.tar.gz'), at('vosk-ja.json'), 4000);
    expect(listed()).toEqual(['vosk-ja.json', 'vosk-ja.part0', 'vosk-ja.part1']);
  });

  const flipped = () => {
    const bytes = readFileSync(at('vosk-ja.part1'));
    bytes[100] ^= 0xff;
    writeFileSync(at('vosk-ja.part1'), bytes);
  };
  const damage = {
    'no manifest': () => rmSync(at('vosk-ja.json')),
    'a manifest that is not JSON': () => writeFileSync(at('vosk-ja.json'), '<!doctype html>'),
    'a manifest with the wrong sum': () => writeFileSync(at('vosk-ja.json'), '{"size":1,"parts":[2000]}'),
    'a manifest with no parts': () => writeFileSync(at('vosk-ja.json'), '{"size":0,"parts":[]}'),
    'a missing part': () => rmSync(at('vosk-ja.part2')),
    'a short part': () => writeFileSync(at('vosk-ja.part0'), 'x'),
    'a changed byte': flipped,
    'a whole file beside the parts': () => writeFileSync(at('vosk-ja.tar.gz'), whole),
  };
  for (const [what, harm] of Object.entries(damage)) {
    it(`is redone after ${what}`, async () => {
      await split();
      harm();
      expect(await isInPlace(item, folder)).toBe(false);
    });
  }

  it('loses what a killed setup left beside it, and stays', async () => {
    await split();
    const complete = listed();
    mkdirSync(at('.vosk-build-abc/out'), { recursive: true });
    writeFileSync(at('.vosk-build-abc/model.zip'), BODY);
    for (const name of ['vosk-ja.tar.gz.part', 'vosk-ja.json.tmp']) writeFileSync(at(name), BODY);
    expect(await setUp(item, folder)).toBe(false);
    expect(listed()).toEqual(complete);
  });

  it('is redone when the parts hold something else', async () => {
    await split(whole.subarray(0, whole.length - 100));
    expect(await isInPlace(item, folder)).toBe(false);
  });
});

/** A zip with one entry per file; `deflated` ones are compressed. */
function zipOf(files, { crc } = {}) {
  const locals = [];
  const central = [];
  let offset = 0;
  for (const [name, text, deflated] of files) {
    const data = Buffer.from(text);
    const packed = deflated ? deflateRawSync(data) : data;
    const fields = Buffer.alloc(26);
    fields.writeUInt16LE(deflated ? 8 : 0, 4);
    fields.writeUInt32LE(crc ?? crc32(data), 10);
    fields.writeUInt32LE(packed.length, 14);
    fields.writeUInt32LE(data.length, 18);
    fields.writeUInt16LE(Buffer.byteLength(name), 22);
    const local = Buffer.concat([Buffer.from('PK\x03\x04'), fields, Buffer.from(name), packed]);
    const entry = Buffer.alloc(46);
    entry.write('PK\x01\x02');
    fields.copy(entry, 6);
    entry.writeUInt32LE(offset, 42);
    locals.push(local);
    central.push(entry, Buffer.from(name));
    offset += local.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06');
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

describe('unzip', () => {
  const out = path.join(DIR, 'unzipped');
  async function unpack(zip) {
    rmSync(out, { recursive: true, force: true });
    writeFileSync(path.join(DIR, 'a.zip'), zip);
    await unzip(path.join(DIR, 'a.zip'), out);
  }

  it('writes folders, stored files and deflated files', async () => {
    await unpack(zipOf([['top/', ''], ['top/stored', BODY], ['top/sub/deflated', BODY.repeat(50), true], ['top/empty', '']]));
    expect(readFileSync(path.join(out, 'top/stored'), 'utf8')).toBe(BODY);
    expect(readFileSync(path.join(out, 'top/sub/deflated'), 'utf8')).toBe(BODY.repeat(50));
    expect(readFileSync(path.join(out, 'top/empty'), 'utf8')).toBe('');
  });

  it('writes nothing when any name is unsafe', async () => {
    await expect(unpack(zipOf([['fine', BODY], ['../outside', BODY]]))).rejects.toThrow('unsafe');
    expect(existsSync(out)).toBe(false);
    expect(existsSync(path.join(DIR, 'outside'))).toBe(false);
  });

  it('refuses a wrong checksum', async () => {
    await expect(unpack(zipOf([['a', BODY, true]], { crc: 1 }))).rejects.toThrow('damaged');
  });

  it('refuses zip64 and what is no zip', async () => {
    const zip = zipOf([['a', BODY]]);
    zip.writeUInt32LE(0xffffffff, zip.length - 6);
    await expect(unpack(zip)).rejects.toThrow('zip64');
    await expect(unpack(Buffer.from(BODY))).rejects.toThrow('not a zip');
  });
});
