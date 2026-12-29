// Fills public/vendor with the files the game loads. Run with `npm run setup`; --force rebuilds everything.
import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, rmSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { crc32, inflateRaw } from 'node:zlib';

const run = promisify(execFile);
const inflate = promisify(inflateRaw);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STALL_MS = 60_000;
/** Some static hosts refuse a file over 25 MiB, so the voice model is kept in parts. */
const PART_BYTES = 20_000_000;

const VOICE_FOLDER = 'vosk-model-small-ja-0.22';
const MOTION = 'https://raw.githubusercontent.com/J-Ponzo/gltf-universal-animation-library/e24c23cf2a1323488a3faa226ea7ea21f644b73e/glTF';

export const ITEMS = [
  {
    kind: 'download', path: 'models/hand_landmarker.task',
    url: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
    size: 7_819_105, sha256: 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1',
  },
  {
    kind: 'voice', path: 'models/vosk-ja.json',
    url: `https://alphacephei.com/vosk/models/${VOICE_FOLDER}.zip`,
    size: 49_704_573, sha256: 'efa092d280153a77615e9e0c7d7283e93e600de3d19d3bec686c57ef19d52eac',
  },
  {
    kind: 'download', path: 'motion/AnimationLibrary_Godot_Standard.gltf',
    url: `${MOTION}/AnimationLibrary_Godot_Standard.gltf`,
    size: 2_459_987, sha256: '0ff075c7ad6855c5c2c37a171592ee8f0d6ab2f58259e2be77a9b63dd8027765',
  },
  {
    kind: 'download', path: 'motion/AnimationLibrary_Godot_Standard.bin',
    url: `${MOTION}/AnimationLibrary_Godot_Standard.bin`,
    size: 1_587_224, sha256: '6e65377d81558333c4093dbb144a48fd19019343d82b1a3a7992a98ec0e0543c',
  },
  ...[
    'LICENSE', 'NOTICE', 'vision_bundle.mjs',
    'wasm/vision_wasm_internal.js', 'wasm/vision_wasm_internal.wasm',
    'wasm/vision_wasm_module_internal.js', 'wasm/vision_wasm_module_internal.wasm',
  ].map((file) => ({ kind: 'copy', path: `mediapipe/${file}`, from: `node_modules/@mediapipe/tasks-vision/${file}` })),
];

export function unsafeEntry(name) {
  return /^([/\\]|[a-z]:)/i.test(name) || name.split(/[/\\]/).includes('..');
}

export function checkEntries(names) {
  const bad = names.find(unsafeEntry);
  if (bad !== undefined) throw new Error(`the archive holds an unsafe path: ${bad}`);
}

export function isVoiceListing(names) {
  return !names.some(unsafeEntry) && names.every((name) => name.startsWith(`${VOICE_FOLDER}/`))
    && names.includes(`${VOICE_FOLDER}/am/final.mdl`);
}

export function mismatch(found, wanted) {
  if (found.size !== wanted.size) return `it is ${found.size} bytes, expected ${wanted.size}`;
  return found.sha256 === wanted.sha256 ? null : 'its sha256 does not match';
}

export function formatProgress(name, done, total) {
  const mb = (bytes) => (bytes / 1e6).toFixed(1);
  return `${name}  ${mb(done)} / ${mb(total)} MB  ${Math.min(100, Math.floor((done / total) * 100))}%`;
}

const sizeOf = async (file) => (await stat(file).then((s) => (s.isFile() ? s.size : 0), () => 0));

async function sha256Of(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

/** The names in a gzipped tar that lies in one or more files. Throws if it is not sound. */
async function listTar(files) {
  const tar = spawn('tar', ['-tzf', '-']);
  let names = '';
  tar.stdout.setEncoding('utf8').on('data', (text) => (names += text));
  tar.stderr.resume();
  const code = new Promise((resolve, reject) => tar.on('error', reject).on('close', resolve));
  const joined = async function* () {
    for (const file of files) yield* createReadStream(file);
  };
  const [ended, fed] = await Promise.allSettled([code, pipeline(joined, tar.stdin)]);
  if (ended.status === 'rejected') throw ended.reason;
  // tar may close its input early. Then its exit code says whether that was fine.
  if (fed.status === 'rejected' && fed.reason.code !== 'EPIPE') throw fed.reason;
  if (ended.value !== 0) throw new Error('the archive is damaged');
  return names.split('\n').filter(Boolean);
}

async function isVoiceArchive(files) {
  try {
    return isVoiceListing(await listTar(files));
  } catch (error) {
    if (error.syscall === 'spawn tar') throw new Error('the program "tar" was not found. Install it and run this again.');
    return false;
  }
}

/** `manifest` is the .json beside the parts; the parts and the whole file share its name. */
const stemOf = (manifest) => manifest.replace(/\.json$/, '');

/** The part files, if the manifest is good and each of them has its size. Otherwise null. */
async function partsOf(manifest) {
  const isSize = (n) => Number.isInteger(n) && n > 0 && n <= PART_BYTES;
  const { size, parts } = (await readFile(manifest, 'utf8').then(JSON.parse).catch(() => null)) ?? {};
  if (!Array.isArray(parts) || parts.length === 0 || !parts.every(isSize)) return null;
  if (parts.reduce((sum, n) => sum + n, 0) !== size) return null;
  const files = parts.map((_, i) => `${stemOf(manifest)}.part${i}`);
  const found = await Promise.all(files.map(sizeOf));
  return found.every((n, i) => n === parts[i]) ? files : null;
}

/** Cuts `whole` into parts and removes it. The manifest goes first and comes back last, so a stop leaves no set that counts. */
export async function splitFile(whole, manifest, partBytes = PART_BYTES) {
  const stem = stemOf(manifest);
  await rm(manifest, { force: true });
  const old = new RegExp(`^${path.basename(stem)}\\.part\\d+$`);
  for (const name of await readdir(path.dirname(stem))) {
    if (old.test(name)) await rm(path.join(path.dirname(stem), name));
  }
  const size = await sizeOf(whole);
  const parts = [];
  for (let start = 0; start < size; start += partBytes) {
    const range = { start, end: Math.min(size, start + partBytes) - 1 };
    await pipeline(createReadStream(whole, range), createWriteStream(`${stem}.part${parts.length}`));
    parts.push(range.end - range.start + 1);
  }
  const written = track(`${manifest}.tmp`);
  await writeFile(written, JSON.stringify({ size, parts }));
  await rename(written, manifest);
  temporary.delete(written);
  await rm(whole);
}

/** Unpacks a zip into `into`. Every name is checked before anything is written. */
export async function unzip(file, into) {
  const zip = await readFile(file);
  const end = zip.lastIndexOf('PK\x05\x06', undefined, 'latin1');
  if (end < 0) throw new Error('this is not a zip archive');
  const count = zip.readUInt16LE(end + 10);
  let at = zip.readUInt32LE(end + 16);
  const zip64 = () => new Error('the archive is in the zip64 format, which this cannot read');
  if (count === 0xffff || at === 0xffffffff) throw zip64();
  const entries = [];
  for (let i = 0; i < count; i++) {
    if (zip.readUInt32LE(at) !== 0x02014b50) throw new Error('the zip directory is damaged');
    const [flags, method, crc] = [zip.readUInt16LE(at + 8), zip.readUInt16LE(at + 10), zip.readUInt32LE(at + 16)];
    const [packed, size, local] = [zip.readUInt32LE(at + 20), zip.readUInt32LE(at + 24), zip.readUInt32LE(at + 42)];
    const [nameLength, extra, comment] = [28, 30, 32].map((field) => zip.readUInt16LE(at + field));
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength);
    if ([packed, size, local].includes(0xffffffff)) throw zip64();
    if (flags & 1 || (method !== 0 && method !== 8)) throw new Error(`the archive packs ${name} in a way this cannot read`);
    entries.push({ name, method, crc, packed, size, local });
    at += 46 + nameLength + extra + comment;
  }
  checkEntries(entries.map((entry) => entry.name));
  for (const { name, method, crc, packed, size, local } of entries) {
    const dest = path.join(into, name);
    if (name.endsWith('/')) {
      await mkdir(dest, { recursive: true });
      continue;
    }
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const stored = zip.subarray(start, start + packed);
    const bytes = method === 0 ? stored : await inflate(stored, { maxOutputLength: Math.max(size, 1) });
    if (bytes.length !== size || crc32(bytes) !== crc) throw new Error(`${name} in the archive is damaged`);
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, bytes);
  }
}

export async function isInPlace(item, vendor, root = ROOT) {
  const dest = path.join(vendor, item.path);
  const size = await sizeOf(dest);
  if (size === 0) return false;
  if (item.kind === 'download') return size === item.size && (await sha256Of(dest)) === item.sha256;
  if (item.kind === 'copy') {
    const source = path.join(root, item.from);
    const wanted = await sizeOf(source);
    // Without the package there is nothing to compare the copy with, or to replace it from.
    return wanted === 0 || (wanted === size && (await sha256Of(source)) === (await sha256Of(dest)));
  }
  // A whole file still lying here would be served and uploaded with the parts.
  if ((await sizeOf(`${stemOf(dest)}.tar.gz`)) > 0) return false;
  const files = await partsOf(dest);
  return files !== null && isVoiceArchive(files);
}

const temporary = new Set();

function track(file) {
  temporary.add(file);
  return file;
}

async function discard(file) {
  await rm(file, { recursive: true, force: true });
  temporary.delete(file);
}

/** Streams `url` to `dest`. The final name only appears once size and hash are right. */
export async function download(url, dest, wanted, { fetcher = fetch, onProgress = () => {} } = {}) {
  const part = track(`${dest}.part`);
  const abort = new AbortController();
  const stalled = () => abort.abort(new Error(`nothing arrived for ${STALL_MS / 1000} seconds`));
  let timer = setTimeout(stalled, STALL_MS);
  try {
    await mkdir(path.dirname(dest), { recursive: true });
    const response = await fetcher(url, { signal: abort.signal });
    if (!response.ok || !response.body) throw new Error(`the server answered ${response.status}`);
    const hash = createHash('sha256');
    let size = 0;
    const meter = new Transform({
      transform(chunk, _encoding, done) {
        clearTimeout(timer);
        timer = setTimeout(stalled, STALL_MS);
        hash.update(chunk);
        size += chunk.length;
        onProgress(size);
        done(null, chunk);
      },
    });
    await pipeline(Readable.fromWeb(response.body), meter, createWriteStream(part), { signal: abort.signal });
    const problem = mismatch({ size, sha256: hash.digest('hex') }, wanted);
    if (problem) throw new Error(`the download is wrong: ${problem}`);
    await rename(part, dest);
    temporary.delete(part);
  } catch (error) {
    await discard(part);
    throw abort.signal.aborted ? abort.signal.reason : error;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchShowing(item, dest) {
  const name = path.basename(dest);
  const live = process.stdout.isTTY;
  let shown = 0;
  if (!live) console.log(`downloading ${name} (${(item.size / 1e6).toFixed(1)} MB)`);
  try {
    await download(item.url, dest, item, {
      onProgress(done) {
        if (!live || (done < item.size && Date.now() - shown < 200)) return;
        shown = Date.now();
        process.stdout.write(`\r${formatProgress(name, done, item.size)}`);
      },
    });
  } finally {
    if (live && shown) process.stdout.write('\n');
  }
}

async function needTar() {
  try {
    await run('tar', ['--version']);
  } catch {
    throw new Error('the program "tar" was not found or does not run. Install it and run this again.');
  }
}

/** The model comes as a zip; the game wants the same folder as a gzipped tar, in parts. */
async function buildVoice(item, manifest, force) {
  await needTar();
  const folder = path.dirname(manifest);
  const whole = `${stemOf(manifest)}.tar.gz`;
  await mkdir(folder, { recursive: true });
  // A sound whole file from an earlier setup only needs cutting up.
  if (!force && (await sizeOf(whole)) > 0 && (await isVoiceArchive([whole]))) return splitFile(whole, manifest);
  const work = track(await mkdtemp(path.join(folder, '.vosk-build-')));
  try {
    await fetchShowing(item, path.join(work, 'model.zip'));
    console.log(`packing ${path.basename(whole)}`);
    await unzip(path.join(work, 'model.zip'), path.join(work, 'out'));
    await run('tar', ['-czf', path.join('..', 'model.tar.gz'), VOICE_FOLDER], { cwd: path.join(work, 'out') });
    const packed = path.join(work, 'model.tar.gz');
    if (!isVoiceListing(await listTar([packed]))) throw new Error('the packed model is not laid out as the game expects');
    await splitFile(packed, manifest);
    await rm(whole, { force: true });
  } finally {
    await discard(work);
  }
}

async function copyPackageFile(item, dest) {
  const source = path.join(ROOT, item.from);
  if ((await sizeOf(source)) === 0) throw new Error(`${item.from} is missing or empty`);
  const part = track(`${dest}.part`);
  try {
    await mkdir(path.dirname(dest), { recursive: true });
    await copyFile(source, part);
    await rename(part, dest);
    temporary.delete(part);
  } finally {
    await discard(part);
  }
}

const MAKE = { download: fetchShowing, voice: buildVoice, copy: copyPackageFile };

/** Removes what a killed setup left beside `dest`. The build would copy it into the finished game. */
async function clearLeftovers(item, dest) {
  for (const ending of ['.part', '.tmp']) await rm(`${dest}${ending}`, { force: true });
  if (item.kind !== 'voice') return;
  const folder = path.dirname(dest);
  for (const name of await readdir(folder).catch(() => [])) {
    if (name.startsWith('.vosk-build-') || name === `${path.basename(stemOf(dest))}.tar.gz.part`) {
      await rm(path.join(folder, name), { recursive: true, force: true });
    }
  }
}

/** Says whether the item had to be made. */
export async function setUp(item, vendor, force = false) {
  const dest = path.join(vendor, item.path);
  await clearLeftovers(item, dest);
  if (!force && (await isInPlace(item, vendor))) return false;
  await MAKE[item.kind](item, dest, force);
  return true;
}

const ADVICE = {
  download: 'Check the internet connection and the free disk space, then run `npm run setup` again.',
  voice: 'Check the internet connection and the free disk space, then run `npm run setup` again.',
  copy: 'Run `npm install`, then `npm run setup` again.',
};

async function main(args) {
  const force = args.includes('--force');
  const vendor = path.join(ROOT, 'public', 'vendor');
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => {
      for (const file of temporary) rmSync(file, { recursive: true, force: true });
      console.error('\nStopped. Run `npm run setup` again to finish.');
      process.exit(1);
    });
  }
  for (const item of ITEMS) {
    try {
      const made = await setUp(item, vendor, force);
      console.log(`${made ? 'done' : 'ok  '}     ${item.path}`);
    } catch (error) {
      const why = error.cause?.message ? `${error.message} (${error.cause.message})` : error.message;
      console.error(`\nSetup failed on public/vendor/${item.path}: ${why}\n${ADVICE[item.kind]}`);
      process.exitCode = 1;
      return;
    }
  }
  console.log('Setup complete.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
