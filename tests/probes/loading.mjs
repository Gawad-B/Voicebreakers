// Where the time of a first start goes. Usage: node tests/probes/loading.mjs [now|serial ...] [starts=1] [trace] [hurry] [more=id,id] [lose]
// `serial` hides the browser's word that programs are ready, so the game loads as it does without it: old against new in one run.
// Every word is a start in a new browser with no program kept from before, `starts=2` loads the page again in the same one.
// It says how long each step of the bar took, how long the page waited for the driver, the longest gaps between two frames,
// how many of the driver's threads worked at the same time, and how the title ran while the rest was built behind it.
// `trace` lists the longest single waits, `hurry` asks for a fight as soon as the title is up, `more` has these fighters
// built as well, and `lose` takes the graphics away and gives them back.
import { readdirSync, readFileSync } from 'node:fs';
import { launch } from '../helpers/browser.mjs';
import { store, stored } from '../helpers/presets.mjs';

const words = process.argv.slice(2);
const base = process.env.BASE ?? 'http://localhost:5174';
const starts = Number(words.find((w) => w.startsWith('starts='))?.slice(7) ?? 1);
const more = words.find((w) => w.startsWith('more='))?.slice(5).split(',') ?? [];
const trace = words.includes('trace'), hurry = words.includes('hurry'), lose = words.includes('lose');
const ways = words.filter((w) => w === 'now' || w === 'serial');
const [width, height] = (process.env.SIZE ?? '1920x1080').split('x').map(Number);
// The driver keeps programs for every browser there ever was. A new laptop has none.
process.env.MESA_SHADER_CACHE_DISABLE = 'true';

const read = (file) => { try { return readFileSync(file, 'utf8'); } catch { return ''; } };
/** The graphics process of the browser this script has started, and not of any other on the laptop. */
function graphicsProcess() {
  for (const pid of readdirSync('/proc').filter((n) => /^\d+$/.test(n))) {
    if (!read(`/proc/${pid}/cmdline`).includes('--type=gpu-process')) continue;
    for (let up = pid; Number(up) > 1; up = /^PPid:\s*(\d+)/m.exec(read(`/proc/${up}/status`))?.[1] ?? '0') if (Number(up) === process.pid) return pid;
  }
  return null;
}
/** Processor time of each of its threads so far, in hundredths of a second. */
function threads(pid) {
  const used = new Map();
  let ids = [];
  try { ids = readdirSync(`/proc/${pid}/task`); } catch { return used; }
  for (const id of ids) {
    const stat = read(`/proc/${pid}/task/${id}/stat`), end = stat.lastIndexOf(')');
    if (end < 0) continue;
    const rest = stat.slice(end + 2).split(' ');
    used.set(id, { name: stat.slice(stat.indexOf('(') + 1, end), ticks: Number(rest[11]) + Number(rest[12]) });
  }
  return used;
}

function spy(serial) {
  const seen = window.__load = { waits: [], labels: [], gaps: [], handed: 0, handedAt: [] };
  const names = new Map();
  if (serial) {
    const get = WebGL2RenderingContext.prototype.getExtension;
    WebGL2RenderingContext.prototype.getExtension = function (name) { return name === 'KHR_parallel_shader_compile' ? null : get.call(this, name); };
    const all = WebGL2RenderingContext.prototype.getSupportedExtensions;
    WebGL2RenderingContext.prototype.getSupportedExtensions = function () { return all.call(this).filter((name) => name !== 'KHR_parallel_shader_compile'); };
  }
  for (const name of ['compileShader', 'linkProgram', 'getProgramInfoLog', 'getShaderInfoLog', 'getProgramParameter', 'getActiveUniform', 'getAttribLocation', 'drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'texImage2D', 'texSubImage2D', 'texStorage2D', 'getError', 'readPixels', 'finish', 'clientWaitSync']) {
    const call = WebGL2RenderingContext.prototype[name];
    WebGL2RenderingContext.prototype[name] = function (...args) {
      const from = performance.now(), out = call.apply(this, args), took = performance.now() - from;
      if (name === 'linkProgram') {
        seen.handed++; seen.handedAt.push(from);
        const text = this.getAttachedShaders(args[0]).map((s) => this.getShaderSource(s)).join('\n');
        const size = text.length, cut = /^#define CUT (\d)/m.exec(text)?.[1];
        names.set(args[0], `${/#define SHADER_NAME (.*)/.exec(text)?.[1] ?? '?'}${cut ? ` CUT ${cut}` : ''}${/#define USE_INSTANCING$/m.test(text) ? ' instanced' : ''}${/#define USE_SKINNING$/m.test(text) ? ' skinned' : ''}, ${Math.round(size / 1000)}k`);
      }
      if (took > 1) seen.waits.push([name, from, took, args[0] instanceof WebGLProgram ? names.get(args[0]) : '']);
      return out;
    };
  }
  let last = 0, label = '';
  const look = () => {
    const now = performance.now(), next = document.querySelector('.vb-loading p')?.textContent ?? '';
    if (last && now - last > 60) seen.gaps.push([last, now - last, label]);
    last = now;
    if (next !== label) seen.labels.push([now, label = next]);
    if (!window.__vb?.ready) requestAnimationFrame(look); else requestAnimationFrame(after);
  };
  requestAnimationFrame(look);
  // What comes once the title is up.
  const later = seen.later = { from: 0, frames: [], handed: [] };
  const after = () => {
    const now = performance.now();
    if (!later.from) later.from = now; else later.frames.push([last - later.from, now - last]);
    last = now;
    if (seen.handed !== later.handed.at(-1)?.[1]) later.handed.push([now - later.from, seen.handed]);
    requestAnimationFrame(after);
  };
}

for (const way of ways.length ? ways : ['serial', 'now']) {
  const browser = await launch();
  const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
  page.on('pageerror', (e) => console.log('page error:', e.message.slice(0, 200)));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log('page says:', m.text().slice(0, 300)); });
  await store(page, stored(process.env.GFX ?? 'ultra'));
  await page.addInitScript(spy, way === 'serial');
  await page.routeWebSocket(/./, () => {});
  for (let i = 0; i < starts; i++) {
    const gpu = graphicsProcess();
    let before = threads(gpu);
    const first = before, busy = [], total = new Map();
    const watch = setInterval(() => {
      const now = threads(gpu);
      let count = 0;
      for (const [id, { name, ticks }] of now) {
        const used = ticks - (before.get(id)?.ticks ?? 0);
        // More than half of the time since the last look.
        if (used >= 3) count++;
        if (used > 0) total.set(name, (total.get(name) ?? 0) + used);
      }
      before = now;
      busy.push(count);
    }, 50);
    const from = Date.now();
    await page.goto(`${base}/?test=1`);
    await page.waitForFunction(() => window.__vb?.ready === true, null, { timeout: 60000 });
    const took = Date.now() - from;
    clearInterval(watch);
    const seen = await page.evaluate(() => window.__load), programs = await page.evaluate(() => window.__vb.programs());
    const sum = (name) => Math.round(seen.waits.filter(([n]) => (typeof name === 'string' ? n === name : name.test(n))).reduce((a, [, , t]) => a + t, 0));
    console.log(`\n${way}, start ${i + 1}: ${took} ms, ${programs} programs, ${first.size} threads before`);
    console.log(`  steps: ${seen.labels.map(([at, text], k) => `${text.trim().slice(0, 28) || '(none)'} ${Math.round((seen.labels[k + 1]?.[0] ?? took) - at)}`).join(' | ')}`);
    console.log(`  the page waited in: links and logs ${sum(/^get(Program|Shader|Active|Attrib)/)} ms, handing over ${sum(/compileShader|linkProgram/)}, drawing ${sum(/^draw/)}, pictures ${sum(/^tex/)}, else ${sum(/getError|readPixels|finish|clientWait/)}`);
    console.log(`  handed over: ${seen.handed} programs, the first at ${Math.round(seen.handedAt[0])}, half by ${Math.round(seen.handedAt[seen.handed >> 1])}, the last at ${Math.round(seen.handedAt.at(-1))} ms`);
    console.log(`  longest gaps: ${seen.gaps.sort((a, b) => b[1] - a[1]).slice(0, 6).map(([at, gap, text]) => `${Math.round(gap)} at ${Math.round(at)} (${text.trim().slice(0, 20)})`).join(', ') || 'none over 60 ms'}`);
    const tally = busy.reduce((a, n) => { a[n] = (a[n] ?? 0) + 1; return a; }, []);
    console.log(`  driver threads busy at once, share of the time: ${[...tally].map((n, k) => (n ? `${k}: ${Math.round((n / busy.length) * 100)} %` : '')).filter(Boolean).join(', ')}`);
    console.log(`  processor time in the graphics process: ${[...total].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, ticks]) => `${name} ${(ticks / 100).toFixed(1)} s`).join(', ')}`);
    if (hurry) {
      const at = Date.now();
      await page.evaluate(() => window.__vb.start({ player: 'tamsin', cpu: 'juno', difficulty: 'normal' }));
      await page.waitForFunction(() => window.__vb.screen() === 'fight', null, { timeout: 30000 });
      console.log(`  a fight asked for at once is on the screen ${Date.now() - at} ms later, with ${await page.evaluate(() => window.__vb.programs())} programs`);
    }
    await page.waitForTimeout(6000);
    const later = await page.evaluate(() => window.__load.later), end = later.handed.at(-1)[0];
    // The moods and the photographs are drawn after the last program.
    const during = later.frames.filter(([at]) => at < end + 1500), slow = during.filter(([, gap]) => gap > 50);
    console.log(`  after that: ${await page.evaluate(() => window.__vb.programs())} programs, the last handed over after ${Math.round(end)} ms; ${slow.length} of ${during.length} frames over 50 ms, together ${Math.round(slow.reduce((a, [, gap]) => a + gap, 0))} ms: ${slow.map(([at, gap]) => `${Math.round(gap)} at ${Math.round(at)}`).join(', ')}`);
    /** The longest gap between two frames since `from`. */
    const slowest = (from) => page.evaluate((at) => {
      const { from: zero, frames } = window.__load.later;
      return Math.round(Math.max(...frames.filter(([t]) => zero + t >= at).map(([, gap]) => gap)));
    }, from);
    for (const id of more) {
      const [at, had] = await page.evaluate(() => [performance.now(), window.__vb.programs()]);
      const there = await page.evaluate(async (who) => {
        const asked = performance.now();
        await window.__vb.keep(['tamsin', 'juno', who]);
        return performance.now() - asked;
      }, id);
      await page.waitForTimeout(500);
      console.log(`  ${id} is there after ${Math.round(there)} ms, with ${await page.evaluate(() => window.__vb.programs()) - had} more programs, longest gap ${await slowest(at)} ms`);
    }
    if (lose) {
      const at = await page.evaluate(() => performance.now());
      const again = await page.evaluate(async () => {
        const notice = document.querySelector('.vb-notice'), gl = document.querySelector('canvas').getContext('webgl2');
        const graphics = gl.getExtension('WEBGL_lose_context');
        const until = async (test) => { while (!test()) await new Promise(requestAnimationFrame); };
        graphics.loseContext();
        await until(() => !notice.hidden);
        await new Promise((done) => setTimeout(done, 300));
        const back = performance.now();
        graphics.restoreContext();
        await until(() => !gl.isContextLost() && notice.hidden);
        return performance.now() - back;
      });
      console.log(`  graphics lost and back: all is drawn again after ${Math.round(again)} ms, with ${await page.evaluate(() => window.__vb.programs())} programs, longest gap ${await slowest(at)} ms`);
    }
    if (trace) for (const [name, at, t, what] of seen.waits.sort((a, b) => b[2] - a[2]).slice(0, 60)) console.log(`    ${Math.round(t)} ms ${name} at ${Math.round(at)} ${what}`);
  }
  await browser.close();
}
