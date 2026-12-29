// Fills public/vendor with the files the game loads. Run with `npm run setup`; --force rebuilds everything.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, rmSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readdir, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STALL_MS = 60_000;

const VOICE_FOLDER = 'vosk-model-small-ja-0.22';
const MOTION = 'https://raw.githubusercontent.com/J-Ponzo/gltf-universal-animation-library/e24c23cf2a1323488a3faa226ea7ea21f644b73e/glTF';

export const ITEMS = [
  {
    kind: 'download', path: 'models/hand_landmarker.task',
    url: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
    size: 7_819_105, sha256: 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1',
  },
  {
    kind: 'voice', path: 'models/vosk-ja.tar.gz',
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

const lines = (text) => text.split('\n').filter(Boolean);

async function listTar(file) {
  const { stdout } = await run('tar', ['-tzf', path.basename(file)], { cwd: path.dirname(file) });
  return lines(stdout);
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
  try {
    return isVoiceListing(await listTar(dest));
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error('the program "tar" was not found. Install it and run this again.');
    return false;
  }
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

async function needTools() {
  for (const [tool, flag] of [['unzip', '-v'], ['tar', '--version']]) {
    try {
      await run(tool, [flag]);
    } catch {
      throw new Error(`the program "${tool}" was not found or does not run. Install it and run this again.`);
    }
  }
}

/** The model comes as a zip; the game wants the same folder as a gzipped tar. */
async function buildVoice(item, dest) {
  await needTools();
  const folder = path.dirname(dest);
  await mkdir(folder, { recursive: true });
  for (const name of await readdir(folder)) {
    if (name.startsWith('.vosk-build-')) await rm(path.join(folder, name), { recursive: true, force: true });
  }
  const work = track(await mkdtemp(path.join(folder, '.vosk-build-')));
  const part = track(`${dest}.part`);
  try {
    await fetchShowing(item, path.join(work, 'model.zip'));
    console.log(`packing ${path.basename(dest)}`);
    const { stdout } = await run('unzip', ['-Z1', 'model.zip'], { cwd: work });
    checkEntries(lines(stdout));
    await run('unzip', ['-q', 'model.zip', '-d', 'out'], { cwd: work });
    await run('tar', ['-czf', path.join('..', '..', path.basename(part)), VOICE_FOLDER], { cwd: path.join(work, 'out') });
    if (!isVoiceListing(await listTar(part))) throw new Error('the packed model is not laid out as the game expects');
    await rename(part, dest);
    temporary.delete(part);
  } finally {
    await discard(part);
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
      if (!force && (await isInPlace(item, vendor))) {
        console.log(`ok       ${item.path}`);
        continue;
      }
      await MAKE[item.kind](item, path.join(vendor, item.path));
      console.log(`done     ${item.path}`);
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
