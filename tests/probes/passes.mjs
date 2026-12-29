// Where the graphics chip's time goes in one picture of a real fight, step by step. Needs a dev server (BASE).
// Usage: node tests/probes/passes.mjs [high high,glow:off,resolution:0.8 ...] [draws] [swaps=file.json]   env SIZE the window.
// Each word is a preset with settings changed. `draws` times every draw call too, dearest first.
// `high+a+b` draws with shader text replaced in this page only, to learn what a part costs: the file holds { "a": [["from", "to"]] }.
// `ult` ends each view with the other side's ultimate, which changes the arena, and says whether a program had to be built for it.
// `pace` first lets both sides fight for ten seconds with no stopwatch running, and says how evenly the frames came.
// `+aniso2` caps how sharply slanted pictures are read.
// `brief=text` prints one line a view: what the draws whose name holds that text take, held against the first view.
// Everything else is taken to cost the same in every view, which takes the wandering clock out of it.
// With DEBUG=pw:browser INTEL_DEBUG=fs MESA_SHADER_CACHE_DISABLE=true in front, the longest programs too, as the
// driver built them: how many pixels at once (SIMD8, 16 or 32), instructions, cycles, values that did not fit (spills).
// It names whoever else on the laptop keeps the chip busy: with a video or a game open elsewhere, frame rates say nothing.
// All steps are timed in the same frames, so their shares hold whatever clock the chip runs at. The milliseconds do not.
import { readdirSync, readFileSync } from 'node:fs';
import { launch } from '../helpers/browser.mjs';
import { refuseDevices } from '../helpers/fake-feeds.mjs';
import { PRESETS, store } from '../helpers/presets.mjs';

const base = process.env.BASE ?? 'http://localhost:5174';
const [width, height] = (process.env.SIZE ?? '1920x1080').split('x').map(Number);
const words = process.argv.slice(2);
const byDraw = words.includes('draws');
const swapFile = words.find((w) => w.startsWith('swaps='))?.slice(6);
const swaps = swapFile ? JSON.parse(readFileSync(swapFile, 'utf8')) : {};
const brief = words.find((w) => w.startsWith('brief='))?.slice(6);
const ult = words.includes('ult'), pace = words.includes('pace');
const views = words.filter((w) => w !== 'draws' && w !== 'ult' && w !== 'pace' && !w.startsWith('swaps=') && !w.startsWith('brief='));
if (!views.length) views.push('high');
const clock = () => { try { return Number(readFileSync('/sys/class/drm/card1/gt_act_freq_mhz', 'utf8')); } catch { return NaN; } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? NaN;

/** Nanoseconds the chip has worked for every program so far, but for the browser that is measured. */
function chipUse() {
  const use = new Map();
  for (const pid of readdirSync('/proc').filter((name) => /^\d+$/.test(name))) {
    try {
      const name = readFileSync(`/proc/${pid}/comm`, 'utf8').trim();
      if (/^(chrom|headless)/.test(name)) continue;
      for (const fd of readdirSync(`/proc/${pid}/fdinfo`)) {
        const text = readFileSync(`/proc/${pid}/fdinfo/${fd}`, 'utf8'), ns = /drm-engine-render:\s*(\d+)/.exec(text)?.[1];
        // One client can hold several files.
        if (ns) use.set(`${name} ${/drm-client-id:\s*(\d+)/.exec(text)?.[1]}`, Number(ns));
      }
    } catch { /* gone, or not ours to read */ }
  }
  return use;
}
/** Who used more than a twentieth of it since then. */
function others(before, since) {
  const shares = {};
  for (const [key, ns] of chipUse()) { const name = key.split(' ')[0]; shares[name] = (shares[name] ?? 0) + (ns - (before.get(key) ?? ns)) / 1e6 / (Date.now() - since); }
  return Object.entries(shares).filter(([, x]) => x > 0.05).map(([name, x]) => `${name} ${Math.round(x * 100)} %`).join(', ');
}

/** `high,glow:off,resolution:0.8` as the settings the game keeps, the resolution held still. */
function settings(text) {
  const [preset, ...changes] = text.split('+')[0].split(',');
  const graphics = { ...PRESETS[preset], adaptive: false };
  for (const [key, value] of changes.map((x) => x.split(':'))) graphics[key] = key === 'resolution' ? Number(value) : value === 'true' ? true : value === 'false' ? false : value;
  return JSON.stringify({ preset: 'custom', graphics, showFps: true, sfx: 0 });
}

/** Runs in the page before its own code. Puts a stopwatch on the chip around every step, or every draw call. */
function spy({ swaps, aniso, watch }) {
  const TIME_ELAPSED = 0x88bf, FRAMEBUFFER = 0x8d40, DRAW_FRAMEBUFFER = 0x8ca9;
  const gl = WebGL2RenderingContext.prototype;
  const real = Object.fromEntries(['getExtension', 'shaderSource', 'attachShader', 'useProgram', 'bindFramebuffer', 'viewport', 'clear', 'blitFramebuffer', 'generateMipmap', 'drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'].map((n) => [n, gl[n]]));
  // Only one stopwatch can run at a time, so the game has to do without its own.
  // Asking for it switches it on, even though the game is told that there is none.
  gl.getExtension = function (name) { const found = real.getExtension.call(this, name); return name === 'EXT_disjoint_timer_query_webgl2' ? null : found; };
  const source = new WeakMap(), label = new WeakMap();
  const swapped = (window.__swapped = {});
  gl.shaderSource = function (shader, text) {
    let now = text;
    for (const [from, to] of swaps) if (now.includes(from)) { now = now.replaceAll(from, to); swapped[from] = (swapped[from] ?? 0) + 1; }
    source.set(shader, now);
    return real.shaderSource.call(this, shader, now);
  };
  if (aniso) {
    const set = gl.texParameterf;
    gl.texParameterf = function (target, name, value) { return set.call(this, target, name, name === 0x84fe ? Math.min(value, aniso) : value); };
  }
  gl.attachShader = function (program, shader) {
    const text = source.get(shader) ?? '', known = label.get(program) ?? { name: '?', own: new Set() };
    known.name = /#define SHADER_NAME (\S+)/.exec(text)?.[1] ?? known.name;
    for (const m of text.matchAll(/uniform\s+(?:(?:highp|mediump|lowp)\s+)?\w+\s+(u[A-Z]\w*)/g)) known.own.add(m[1]);
    label.set(program, known);
    return real.attachShader.call(this, program, shader);
  };
  /** `on` while measuring, `live` during a frame that is being timed. */
  let context = null, on = false, live = false, byDraw = false, program = null, size = '', fresh = true, step = -1, name = '', open = null, frame = 0, frames = 0;
  const free = [], waiting = [], times = new Map(), drawn = new Map();
  gl.useProgram = function (p) { program = p; return real.useProgram.call(this, p); };
  gl.viewport = function (x, y, w, h) { if (`${w}x${h}` !== size) { size = `${w}x${h}`; fresh = true; } return real.viewport.call(this, x, y, w, h); };
  gl.bindFramebuffer = function (target, f) { if (target === FRAMEBUFFER || target === DRAW_FRAMEBUFFER) fresh = true; return real.bindFramebuffer.call(this, target, f); };
  const close = () => { if (!open) return; context.endQuery(TIME_ELAPSED); waiting.push(open); open = null; };
  const start = (key) => { close(); const query = free.pop() ?? context.createQuery(); context.beginQuery(TIME_ELAPSED, query); open = { query, key }; };
  /** The step this call belongs to. A new one begins when something else is being drawn into. */
  const enter = (kind) => {
    if (!fresh && !kind) return;
    fresh = false; step++;
    if (step === 0) frames++;
    name = `${String(step).padStart(2)} ${kind ?? 'draw'} ${size}`;
    if (!byDraw) start(name);
  };
  const wrap = (method, triangles) => {
    gl[method] = function (...args) {
      if (!live) return real[method].apply(this, args);
      context = this; enter(null);
      const count = triangles(args), known = label.get(program), sum = drawn.get(name) ?? { draws: 0, triangles: 0, frames: new Set() };
      sum.draws++; sum.triangles += count; sum.frames.add(frame); drawn.set(name, sum);
      const title = `${name} | ${known?.name ?? '?'} [${[...(known?.own ?? [])].slice(0, 5).join(' ')}] ${Math.round(count)}`;
      if (!byDraw && !(watch && title.includes(watch))) return real[method].apply(this, args);
      start(title);
      const out = real[method].apply(this, args); close();
      if (!byDraw) start(`${name}, after what is watched`);
      return out;
    };
  };
  wrap('drawElements', (a) => a[1] / 3); wrap('drawArrays', (a) => a[2] / 3);
  wrap('drawElementsInstanced', (a) => (a[1] / 3) * a[4]); wrap('drawArraysInstanced', (a) => (a[2] / 3) * a[3]);
  for (const [method, kind] of [['blitFramebuffer', 'smooth'], ['generateMipmap', 'shrink']]) {
    gl[method] = function (...args) {
      if (!live) return real[method].apply(this, args);
      context = this; enter(kind); if (byDraw) start(name);
      const out = real[method].apply(this, args); close(); fresh = true;
      return out;
    };
  }
  gl.clear = function (mask) { if (live) { context = this; enter(null); } return real.clear.call(this, mask); };
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (callback) => raf((t) => {
    while (waiting.length && context.getQueryParameter(waiting[0].query, context.QUERY_RESULT_AVAILABLE)) {
      const { query, key } = waiting.shift();
      const ms = context.getQueryParameter(query, context.QUERY_RESULT) / 1e6;
      times.set(key, [...(times.get(key) ?? []), ms]); free.push(query);
    }
    // The next frame is timed when every answer about the last one is in, so the questions never pile up.
    live = on && waiting.length === 0;
    step = -1; fresh = true; frame++;
    callback(t);
    if (live) close();
    live = false;
  });
  window.__passes = {
    start(draws) { times.clear(); drawn.clear(); frames = 0; byDraw = draws; on = true; },
    stop() {
      on = false;
      const mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
      return { frames, times: [...times].map(([key, list]) => ({ key, ms: mid(list) * Math.max(1, Math.round(list.length / frames)), n: list.length })), drawn: [...drawn].map(([key, d]) => ({ key, draws: d.draws / d.frames.size, triangles: d.triangles / d.frames.size })) };
    },
  };
}

const built = new Map();
if (process.env.DEBUG === 'pw:browser') {
  let of = '?';
  process.stderr.write = (text) => {
    for (const line of String(text).split('\n')) {
      const name = /(GLSL\d+)/.exec(line)?.[1];
      if (name) of = name;
      const made = /(SIMD\d+) shader: (\d+) inst.*?(\d+) cycles\. (\S+) spills:fills, (\d+) sends/.exec(line);
      if (made) built.set(of, { ...built.get(of), [made[1]]: `${made[2]} instructions, ${made[3]} cycles, ${made[5]} sends${made[4] === '0:0' ? '' : `, spills ${made[4]}`}` });
      if (/SIMD\d+ shader (failed|ineff|skip)/i.test(line)) built.set(of, { ...built.get(of), no: line.trim().slice(-150) });
    }
    return true;
  };
}

let first = null;
/** One line: the watched draws and the whole, both at the clock the first view ran at. */
function inBrief(view, steady, mhz) {
  const sum = (list) => list.reduce((a, t) => a + t.ms, 0);
  const own = sum(steady.filter((t) => t.key.includes(brief))), all = sum(steady), yard = all - own;
  first ??= { own, all, yard };
  const scaled = (own * first.yard) / yard;
  console.log(`${view.padEnd(34)} ${scaled.toFixed(2).padStart(6)} ms, whole ${(first.all - first.own + scaled).toFixed(2).padStart(6)} ${((100 * (scaled - first.own)) / first.all).toFixed(1).padStart(6)}%   ${(own / yard).toFixed(3)} of the rest; raw ${own.toFixed(2)} of ${all.toFixed(2)} at ${mhz} MHz`);
}

for (const view of views) {
  // A new browser each time: one keeps the graphics memory of the pages it has closed.
  const browser = await launch(['--autoplay-policy=no-user-gesture-required']);
  const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
  page.on('pageerror', (e) => console.log('page error:', e.message.slice(0, 200)));
  await refuseDevices(page);
  // Others may save a file while this runs: the server's word to load the page anew must not reach it.
  await page.routeWebSocket(/./, () => {});
  await store(page, settings(view));
  const parts = view.split('+').slice(1);
  const aniso = Number(parts.find((x) => x.startsWith('aniso'))?.slice(5) ?? 0);
  const texts = parts.filter((x) => !x.startsWith('aniso')).flatMap((x) => { if (!swaps[x]) throw new Error(`no swap called ${x}`); return swaps[x]; });
  await page.addInitScript(spy, { swaps: texts, aniso, watch: brief });
  const opened = Date.now();
  await page.goto(`${base}/?test=1`);
  await page.waitForFunction(() => window.__vb?.ready === true, null, { timeout: 40000 });
  const loading = Date.now() - opened;
  await page.evaluate(() => { window.__vb.start({ player: 'tamsin', cpu: 'juno', difficulty: 'normal' }); window.__vb.holdCpu(true); });
  await page.waitForFunction(() => window.__vb.match()?.phase === 'fight', null, { timeout: 20000 });
  const used = chipUse(), since = Date.now();
  if (pace) {
    const gaps = await page.evaluate(async () => {
      window.__vb.autoplay(true); window.__vb.holdCpu(false);
      const gaps = [], start = await new Promise(requestAnimationFrame);
      for (let last = start; last - start < 10000;) { const now = await new Promise(requestAnimationFrame); gaps.push(now - last); last = now; }
      window.__vb.autoplay(false); window.__vb.holdCpu(true);
      return gaps;
    });
    const late = gaps.map((g, i) => [g, gaps.slice(0, i).reduce((a, b) => a + b, 0) / 1000]).filter(([g]) => g > 20);
    console.log(`${view}, a fight: ${(1000 * gaps.length / gaps.reduce((a, b) => a + b, 0)).toFixed(1)} fps, ${late.length} of ${gaps.length} frames over 20 ms${late.length ? `, at ${late.slice(0, 10).map(([, at]) => at.toFixed(1)).join(' ')} s` : ''}`);
    await page.waitForFunction(() => window.__vb.match().phase === 'fight', null, { timeout: 20000 });
  }
  await page.evaluate(() => window.__vb.place(-0.8, 0, 0.8, 0));
  await page.waitForTimeout(1200);
  for (const draws of brief ? [false] : byDraw ? [false, true] : [false]) {
    await page.evaluate((d) => window.__passes.start(d), draws);
    const clocks = [];
    for (let i = 0; i < 40; i++) { clocks.push(clock()); await wait(75); }
    const { frames, times, drawn } = await page.evaluate(() => window.__passes.stop());
    // Only what is drawn in nearly every frame. The same thing drawn twice in one frame counts twice.
    const steady = times.filter((t) => t.n > frames / 2);
    if (brief) { inBrief(view, steady, middle(clocks.filter((c) => c > 0))); continue; }
    const total = steady.reduce((a, t) => a + t.ms, 0);
    const list = draws ? [...steady].sort((a, b) => b.ms - a.ms).slice(0, 26) : steady;
    console.log(`${view}${draws ? ', draw by draw' : ''}: ${total.toFixed(2)} ms in all, chip clock about ${middle(clocks.filter((c) => c > 0))} MHz, ${frames} frames`);
    for (const t of list) {
      const d = drawn.find((x) => x.key === t.key);
      console.log(`  ${t.ms.toFixed(2).padStart(6)} ms ${((100 * t.ms) / total).toFixed(0).padStart(3)}%  ${t.key}${d && !draws ? `  (${d.draws.toFixed(0)} draws, ${Math.round(d.triangles / 1000)}k triangles)` : ''}`);
    }
  }
  const busy = others(used, since);
  if (busy) console.log(`  also on the chip meanwhile: ${busy}`);
  if (ult) {
    const loaded = await page.evaluate(() => window.__vb.programs());
    await page.evaluate(() => window.__vb.holdCpu(false));
    await page.waitForFunction(() => {
      const m = window.__vb.match();
      if (m.phase === 'fight') { m.fighters[1].meter = 100; m.fighters[0].hp = m.fighters[0].maxHp; }
      return m.phase === 'ultCinematic';
    }, null, { timeout: 25000, polling: 'raf' });
    await page.waitForFunction(() => window.__vb.match().phase !== 'ultCinematic', null, { timeout: 25000 });
    console.log(`  programs: ${loaded} after loading for ${(loading / 1000).toFixed(1)} s, ${await page.evaluate(() => window.__vb.programs())} after an ultimate`);
  }
  const size = (b) => Math.max(...Object.values(b).map((text) => parseInt(text) || 0));
  for (const [name, b] of [...built].sort((x, y) => size(y[1]) - size(x[1])).slice(0, 7)) console.log(`    ${name} ${JSON.stringify(b)}`);
  built.clear();
  const found = await page.evaluate(() => window.__swapped);
  for (const [from] of texts) if (!found[from]) console.log(`  not found in any shader: ${from}`);
  await browser.close();
  // Its memory is given back a little after it has gone, and the next one needs the room.
  await wait(2000);
}
