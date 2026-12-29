// Why frames come late in a fight. Usage: node tests/probes/stutter.mjs [seconds=40] [fixed] [port=5173]   env GFX picks the preset, SIZE the window.
// `fixed` stops the game from lowering its own resolution. For every burst of late frames it says how long the game's own code
// and the graphics chip took, what was allocated or compiled, and what the laptop was busy with at that moment.
import { readdirSync, readFileSync } from 'node:fs';
import { launch } from '../helpers/browser.mjs';
import { buildFeeds, feedFlags } from '../helpers/fake-feeds.mjs';
import { PRESETS, store } from '../helpers/presets.mjs';

const words = process.argv.slice(2);
const port = words.find((w) => w.startsWith('port='))?.slice(5);
const base = port ? `http://localhost:${port}` : process.env.BASE ?? 'http://localhost:5174';
const seconds = Number(words.find((w) => /^\d+$/.test(w)) ?? 40);
const fixed = words.includes('fixed');
const preset = process.env.GFX;
const [width, height] = (process.env.SIZE ?? '1920x1080').split('x').map(Number);
const LATE = 20;

const read = (file) => { try { return readFileSync(file, 'utf8'); } catch { return ''; } };
const number = (text, pattern) => Number(pattern.exec(text)?.[1] ?? NaN);
/** What the laptop is doing now. Stall times are microseconds since it started. */
function look() {
  const vm = read('/proc/vmstat');
  return {
    at: Date.now(),
    clock: Number(read('/sys/class/drm/card1/gt_act_freq_mhz')) || NaN,
    swapIn: number(vm, /^pswpin (\d+)/m), swapOut: number(vm, /^pswpout (\d+)/m), faults: number(vm, /^pgmajfault (\d+)/m),
    cpuStall: number(read('/proc/pressure/cpu'), /some .*total=(\d+)/), memoryStall: number(read('/proc/pressure/memory'), /some .*total=(\d+)/), diskStall: number(read('/proc/pressure/io'), /some .*total=(\d+)/),
  };
}
/** Processor ticks of every program so far. */
function programs() {
  const used = new Map();
  for (const pid of readdirSync('/proc').filter((n) => /^\d+$/.test(n))) {
    const stat = read(`/proc/${pid}/stat`);
    const end = stat.lastIndexOf(')');
    if (end < 0) continue;
    const rest = stat.slice(end + 2).split(' ');
    used.set(pid, { name: stat.slice(stat.indexOf('(') + 1, end), ticks: Number(rest[11]) + Number(rest[12]) });
  }
  return used;
}

await buildFeeds();
const browser = await launch([...feedFlags('one.mjpeg', 'decoy-a.wav'), '--enable-precise-memory-info']);
const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
page.on('pageerror', (e) => console.log('page error:', e.message.slice(0, 200)));
if (preset) await store(page, JSON.stringify({ preset: fixed ? 'custom' : preset, graphics: { ...PRESETS[preset], adaptive: !fixed }, showFps: true, sfx: 0.8 }));

await page.addInitScript(() => {
  const COLUMNS = ['time', 'lag', 'js', 'chip', 'made', 'madeMs', 'compiled', 'compiledMs', 'scale', 'draws', 'heap', 'stop', 'phase', 'one', 'two'];
  const MOST = 9000, W = COLUMNS.length;
  const table = new Float64Array(MOST * W), names = [];
  const word = (text) => { let i = names.indexOf(text); if (i < 0) i = names.push(text) - 1; return i; };
  let row = -1, on = false;
  const add = (column, value) => { if (row >= 0) table[row * W + column] += value; };
  const put = (column, value) => { if (row >= 0) table[row * W + column] = value; };
  const raf = window.requestAnimationFrame.bind(window);
  let stamp = -1;
  window.requestAnimationFrame = (callback) => raf((t) => {
    const from = performance.now();
    if (on && t !== stamp && row < MOST - 1) { stamp = t; row++; put(0, t); put(1, from - t); }
    callback(t);
    if (!on) return;
    add(2, performance.now() - from);
    const vb = window.__vb, match = vb?.match();
    if (!match) return;
    const stats = vb.stats();
    put(8, stats.renderScale); put(9, stats.drawCalls); put(10, performance.memory?.usedJSHeapSize ?? 0);
    put(11, match.hitstop ?? 0); put(12, word(match.phase)); put(13, word(match.fighters[0].action)); put(14, word(match.fighters[1].action));
  });
  const gl = WebGL2RenderingContext.prototype;
  const watch = (list, column) => {
    for (const name of list) {
      const real = gl[name];
      gl[name] = function (...args) { const from = performance.now(); const out = real.apply(this, args); if (on) { add(column, 1); add(column + 1, performance.now() - from); } return out; };
    }
  };
  watch(['texStorage2D', 'texImage2D', 'renderbufferStorage', 'renderbufferStorageMultisample', 'bufferData', 'generateMipmap', 'readPixels'], 4);
  watch(['compileShader', 'linkProgram'], 6);
  // The chip's answers come some frames later, so each question remembers its frame.
  const asked = new WeakMap();
  const begin = gl.beginQuery, answer = gl.getQueryParameter;
  gl.beginQuery = function (target, query) { asked.set(query, row); return begin.call(this, target, query); };
  gl.getQueryParameter = function (query, name) {
    const value = answer.call(this, query, name);
    if (name === this.QUERY_RESULT && on && asked.get(query) >= 0) table[asked.get(query) * W + 3] = value / 1e6;
    return value;
  };
  window.__late = {
    start() { row = -1; stamp = -1; on = true; },
    stop() { on = false; return { columns: COLUMNS, names, origin: performance.timeOrigin, rows: Array.from({ length: row + 1 }, (_, i) => Array.from(table.subarray(i * W, i * W + W))) }; },
  };
});

await page.goto(`${base}/?test=1`);
await page.waitForFunction(() => window.__vb?.ready === true, null, { timeout: 30000 });
await page.evaluate(() => window.__vb.start({ player: 'tamsin', cpu: 'juno', difficulty: 'normal' }));
await page.waitForFunction(() => window.__vb.match()?.phase === 'fight', null, { timeout: 40000, polling: 'raf' });
await page.evaluate(() => window.__vb.autoplay(true));
await page.waitForTimeout(500);

const seen = [];
const before = programs(), started = Date.now();
const watching = setInterval(() => seen.push(look()), 50);
seen.push(look());
await page.evaluate(() => window.__late.start());
await page.waitForTimeout(seconds * 1000);
const { columns, names, origin, rows } = await page.evaluate(() => window.__late.stop());
clearInterval(watching);
seen.push(look());
const after = programs(), took = (Date.now() - started) / 1000;
await browser.close();

const c = Object.fromEntries(columns.map((name, i) => [name, i]));
const gaps = rows.map((r, i) => (i ? r[c.time] - rows[i - 1][c.time] : 0));
const sorted = (list) => [...list].sort((a, b) => a - b);
const share = (list, part) => { const s = sorted(list); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * part))] : NaN; };
const all = gaps.slice(1), worst = sorted(all).slice(-Math.max(1, Math.round(all.length / 100)));
const sum = (list) => list.reduce((a, b) => a + b, 0);
const chip = rows.map((r) => r[c.chip]).filter((x) => x > 0), js = rows.map((r) => r[c.js]);
const f = (x, digits = 1) => (Number.isFinite(x) ? x.toFixed(digits) : '-');
console.log(`${preset ?? 'as stored'}${fixed ? ', fixed resolution' : ''}, ${width}x${height}, ${base}: ${f(1000 * all.length / sum(all))} fps, 1% low ${f(1000 * worst.length / sum(worst))}, ${all.filter((g) => g > LATE).length} of ${all.length} frames late`);
console.log(`  chip ${f(share(chip, 0.5))} middle, ${f(share(chip, 0.9))} worst tenth, ${f(share(chip, 0.99))} worst hundredth; the game's own code ${f(share(js, 0.5))}, ${f(share(js, 0.9))}, ${f(share(js, 0.99))} ms`);
const changes = rows.flatMap((r, i) => (i && r[c.scale] !== rows[i - 1][c.scale] ? [`${f((r[c.time] - rows[0][c.time]) / 1000)} s: ${f(rows[i - 1][c.scale], 2)} > ${f(r[c.scale], 2)}`] : []));
console.log(`  resolution changed ${changes.length} times${changes.length ? ` (${changes.slice(0, 14).join(', ')})` : ''}`);

const bursts = [];
gaps.forEach((gap, i) => {
  if (gap <= LATE) return;
  const last = bursts.at(-1);
  if (last && rows[i][c.time] - rows[last.to][c.time] < 300) last.to = i; else bursts.push({ from: i, to: i });
});
const lost = (b) => sum(gaps.slice(b.from, b.to + 1).filter((g) => g > LATE).map((g) => g - 16.7));
console.log(`  ${bursts.length} bursts, the worst ones in order of time (gap / own code / chip, in ms):`);
for (const b of [...bursts].sort((x, y) => lost(y) - lost(x)).slice(0, 14).sort((x, y) => x.from - y.from)) {
  // A late frame shows what the frame before it cost.
  const span = rows.slice(Math.max(0, b.from - 1), b.to + 1), at = (r) => origin + r[c.time];
  const near = seen.filter((s) => s.at >= at(span[0]) - 60 && s.at <= at(span.at(-1)) + 60);
  const grew = (key) => (near.length > 1 ? near.at(-1)[key] - near[0][key] : NaN);
  const heap = span.map((r) => r[c.heap] / 1e6), drop = Math.max(0, ...heap.map((h, i) => (i ? heap[i - 1] - h : 0)));
  const frames = span.slice(1).map((r, i) => ({ gap: r[c.time] - span[i][c.time], js: span[i][c.js], chip: span[i][c.chip] })).filter((x) => x.gap > LATE).slice(0, 6);
  const notes = [
    `lost ${Math.round(lost(b))} ms`,
    ...(sum(span.map((r) => r[c.made])) ? [`${sum(span.map((r) => r[c.made]))} buffers made (${f(sum(span.map((r) => r[c.madeMs])))} ms)`] : []),
    ...(sum(span.map((r) => r[c.compiled])) ? [`${sum(span.map((r) => r[c.compiled]))} programs compiled (${f(sum(span.map((r) => r[c.compiledMs])))} ms)`] : []),
    ...(span[0][c.scale] !== span.at(-1)[c.scale] ? [`resolution ${f(span[0][c.scale], 2)} > ${f(span.at(-1)[c.scale], 2)}`] : []),
    ...(drop > 1 ? [`memory cleaned ${f(drop)} MB`] : []),
    `chip clock ${near.map((s) => s.clock).filter((_, i, l) => i === 0 || i === l.length - 1).join('>')}`,
    `swapped in ${grew('swapIn')} out ${grew('swapOut')}`, `waited for processor ${f(grew('cpuStall') / 1000, 0)}, memory ${f(grew('memoryStall') / 1000, 0)}, disk ${f(grew('diskStall') / 1000, 0)} ms`,
    `${names[span[0][c.phase]]} ${names[span[0][c.one]]}/${names[span[0][c.two]]}`,
  ];
  console.log(`  ${f((rows[b.from][c.time] - rows[0][c.time]) / 1000, 2).padStart(6)} s  ${frames.map((x) => `${Math.round(x.gap)}/${f(x.js, 0)}/${f(x.chip, 0)}`).join('  ')}  | ${notes.join(', ')}`);
}
const busy = [...after].map(([pid, now]) => ({ name: now.name, share: (now.ticks - (before.get(pid)?.ticks ?? 0)) / took })).filter((p) => p.share > 1);
const byName = new Map();
for (const p of busy) byName.set(p.name, (byName.get(p.name) ?? 0) + p.share);
const first = seen[0], end = seen.at(-1);
console.log(`  the laptop: ${[...byName].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, s]) => `${name} ${Math.round(s)}%`).join(', ')} (100% is one processor thread)`);
console.log(`  swapped in ${end.swapIn - first.swapIn} pages, out ${end.swapOut - first.swapOut}, big page faults ${end.faults - first.faults}; waited for processor ${f((end.cpuStall - first.cpuStall) / 1e6)} s, memory ${f((end.memoryStall - first.memoryStall) / 1e6)} s, disk ${f((end.diskStall - first.diskStall) / 1e6)} s`);
