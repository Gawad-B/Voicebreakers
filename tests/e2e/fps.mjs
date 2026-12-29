// Times the finished game on the real GPU, alone in the browser. Usage: node tests/e2e/fps.mjs [seconds=30] [fight|window|cinematic ...|friend]
// env GFX=low|medium|high|ultra picks the graphics preset (auto without it), SIZE the window.
import { launch } from '../helpers/browser.mjs';
import { buildFeeds, feedFlags } from '../helpers/fake-feeds.mjs';
import { PRESETS, store, stored } from '../helpers/presets.mjs';
const base = process.env.BASE ?? 'http://localhost:5173';
const [width, height] = (process.env.SIZE ?? '1920x1080').split('x').map(Number);
const seconds = Number(process.argv[2] ?? 30);
const wanted = process.argv.slice(3);
const preset = process.env.GFX;
if (preset && !PRESETS[preset]) throw new Error(`GFX must be one of ${Object.keys(PRESETS).join(', ')}`);
await buildFeeds();
const browser = await launch(feedFlags('one.mjpeg', 'decoy-a.wav'));
const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
page.on('pageerror', (e) => console.log('page error:', e.message.slice(0, 200)));
if (preset) await store(page, stored(preset));
// The game times its own frames on the graphics chip; this listens in on the answers.
await page.addInitScript(() => {
  window.__gpu = [];
  const read = WebGL2RenderingContext.prototype.getQueryParameter;
  WebGL2RenderingContext.prototype.getQueryParameter = function (query, name) {
    const value = read.call(this, query, name);
    if (name === this.QUERY_RESULT) window.__gpu.push(value / 1e6);
    return value;
  };
});
await page.addInitScript(() => {
  window.__busy = 0;
  const ask = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (call) => ask((t) => { const from = performance.now(); try { call(t); } finally { window.__busy += performance.now() - from; } });
});
const opened = Date.now();
await page.goto(`${base}/?test=1`);
await page.waitForFunction(() => window.__vb?.ready === true, null, { timeout: 30000 });
const loaded = Date.now();
const measure = (ms, stop) => page.evaluate(async ([limit, stopWhen]) => {
  window.__gpu.length = 0; const gaps = [], scenes = [], seconds = {};
  const scene = (at) => { const m = window.__vb.match(); return `${(at / 1000).toFixed(2)} s ${m.phase} ${m.fighters.map((f) => `${f.action}${f.move ? `:${f.move}` : ''}@${f.actionTick}`).join(' ')} ${m.projectiles.length} flying`; };
   const done = stopWhen ? new Function(`return ${stopWhen}`)() : () => false; let last = await new Promise(requestAnimationFrame); const start = last;
  while (last - start < limit && !done()) { const now = await new Promise(requestAnimationFrame); gaps.push(now - last); if (now - last > 20) { scenes.push(`${scene(now - start)}, ${(now - last).toFixed(0)} ms of which the page ${window.__busy.toFixed(0)}`); seconds[Math.floor((now - start) / 1000)] = (seconds[Math.floor((now - start) / 1000)] ?? 0) + 1; } window.__busy = 0; last = now; }
  const sorted = [...gaps].sort((a, b) => a - b), worst = sorted.slice(-Math.max(1, Math.round(gaps.length / 100)));
  return { frames: gaps.length, fps: +(1000 * gaps.length / gaps.reduce((a, b) => a + b, 0)).toFixed(1), median: +sorted[gaps.length >> 1].toFixed(2), low1: +(1000 / (worst.reduce((a, b) => a + b, 0) / worst.length)).toFixed(1), worst: +sorted.at(-1).toFixed(1), over20: gaps.filter((g) => g > 20).length, late: scenes.slice(0, 12), bySecond: Object.entries(seconds).map(([at, n]) => `${at}:${n}`).join(' '), gpu: [...window.__gpu].sort((a, b) => a - b).filter((_, i, all) => i === all.length >> 1 || i === Math.floor(all.length * 0.99)).map((ms) => +ms.toFixed(1)), stats: { ...window.__vb.stats() }, heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null };
}, [ms, stop ?? null]);
// The graphics chip has its own limit: on High it has to leave room for the rest of a frame.
const say = (name, m) => console.log(`${m.median <= 16.9 && m.low1 >= 50 && !(preset === 'high' && m.gpu[0] > 12.5) ? 'PASS' : 'MISS'} ${preset ?? 'auto'} ${name}: ${m.fps} fps, median ${m.median} ms, 1% low ${m.low1} fps, worst ${m.worst} ms, ${m.over20} of ${m.frames} frames over 20 ms${m.late.length ? ` (by second ${m.bySecond}; ${m.late.join(', ')})` : ''}, graphics chip ${m.gpu.length ? `${m.gpu.join(' / ')} ms (middle / worst 1%)` : 'not timed'}, scale ${m.stats.renderScale}, ${m.stats.drawCalls} draws, ${m.stats.triangles} triangles, heap ${m.heapMB} MB`);
const until = (test, timeout = 20000) => page.waitForFunction(test, null, { timeout, polling: 'raf' });
const friend = wanted.includes('friend');
if (friend) {
  // Against a friend, a single fight, each on their half of the keyboard.
  for (const key of ['Enter', 'ArrowUp', 'ArrowRight', 'Enter', 'ArrowDown', 'Enter', 'Enter']) { await page.keyboard.press(key); await page.waitForTimeout(350); }
} else {
  await page.keyboard.press('Enter'); await page.waitForTimeout(500); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
}
// env PLACE names the arena as the battle settings show it; the clock tower without it, so that two runs can be compared.
if (await page.evaluate(() => window.__vb.screen() === 'select') && await page.locator('.vb-battle [aria-label^="Arena"] .vb-pick-value').count()) {
  const place = process.env.PLACE ?? 'Clock tower', shown = () => page.evaluate(() => document.querySelector('.vb-battle [aria-label^="Arena"] .vb-pick-value').textContent);
  for (const key of ['KeyB', 'ArrowDown', 'ArrowDown']) { await page.keyboard.press(key); await page.waitForTimeout(120); }
  for (let k = 0; k < 6 && await shown() !== place; k++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(120); }
  if (await shown() !== place) throw new Error(`no arena ${place}`);
  await page.keyboard.press('KeyB'); await page.waitForTimeout(300);
}
// Your fighter, the other one, and Fight: one press each.
for (let k = 0; k < 6 && await page.evaluate(() => window.__vb.screen() === 'select'); k++) {
  // env ME names yours, Tamsin without it; env FOE the other one, who is picked at random without it.
  if (k === 0 && process.env.ME) { await page.locator(`.vb-card.vb-${process.env.ME}`).click(); await page.waitForTimeout(300); if (await page.evaluate(() => window.__vb.screen() === 'select')) await page.keyboard.press('Enter'); }
  else if (k === 1 && process.env.FOE) await page.locator(`.vb-card.vb-${process.env.FOE}`).click(); else await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
}
await until(() => window.__vb.match()?.phase === 'fight', 40000);
console.log(`loaded in ${loaded - opened} ms, fighting ${Date.now() - loaded} ms later, ${await page.evaluate(() => window.__vb.programs())} programs, ${await page.evaluate(() => window.__vb.match().fighters.map((f) => f.id).join(' against '))}, ${await page.evaluate(() => window.__vb.arena?.() ?? 'tower')}`);
if (friend) {
  let on = true, seed = 7;
  const pick = (from) => from[(seed = (seed * 16807) % 2147483647) % from.length];
  /** Hands that walk about and hit, the same ones each time. Both stay alive. */
  const hands = async (moves, hits) => {
    while (on) {
      const way = pick(moves);
      await page.keyboard.down(way); await page.waitForTimeout(60 + (seed % 180)); await page.keyboard.press(pick(hits), { delay: 40 }); await page.keyboard.up(way);
    }
  };
  await page.evaluate(() => setInterval(() => { for (const f of window.__vb.match().fighters) f.hp = f.maxHp; }, 500));
  const both = [hands(['KeyD', 'KeyD', 'KeyA', 'KeyW', 'KeyS'], ['KeyF', 'KeyF', 'KeyG', 'KeyR', 'KeyT', 'Space', 'KeyE']), hands(['ArrowLeft', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'], ['KeyJ', 'KeyJ', 'KeyK', 'KeyU', 'KeyI', 'KeyN', 'KeyO'])];
  say(`two people at ${width}x${height}`, await measure(seconds * 1000));
  on = false; await Promise.all(both);
  console.log(`${await page.evaluate(() => window.__vb.programs())} programs at the end`);
}
if (!wanted.length || wanted.includes('fight')) {
  await page.evaluate(() => { window.__vb.autoplay(true); });
  say(`computer against computer at ${width}x${height}`, await measure(seconds * 1000));
  await page.evaluate(() => { window.__vb.autoplay(false); });
}
if (!wanted.length || wanted.includes('window')) {
  await page.evaluate(() => { const m = window.__vb.match(); for (const f of m.fighters) f.hp = f.maxHp; window.__vb.holdCpu(true); });
  await until(() => window.__vb.match().phase === 'fight', 30000);
  // An ultimate needs a fighter who is standing: after the fight above they may still be in the air or on the floor.
  await until(() => window.__vb.match().phase === 'fight' && window.__vb.match().fighters[0].action === 'idle', 10000); await page.waitForTimeout(300);
  await page.evaluate(() => window.__vb.fillMeter(0)); await page.waitForTimeout(200); await page.keyboard.press('KeyU');
  await until(() => window.__vb.match().phase === 'ultWindow', 5000).catch(async (error) => {
    console.log('no window:', await page.evaluate(() => { const m = window.__vb.match(), f = m.fighters[0]; return JSON.stringify({ screen: window.__vb.screen(), phase: m.phase, action: f.action, meter: f.meter }); }));
    throw error;
  });
  say('ultimate window, reading hands and voice', await measure(5500, "() => window.__vb.match().phase !== 'ultWindow'"));
  await until(() => window.__vb.match().phase === 'fight', 20000);
}
if (!wanted.length || wanted.includes('cinematic')) {
  await page.evaluate(() => { const m = window.__vb.match(); for (const f of m.fighters) f.hp = f.maxHp; window.__vb.holdCpu(false); window.__vb.fillMeter(1); });
  // The computer can miss, which spends its meter: it gets a full one again until it lands.
  await until(() => { const m = window.__vb.match(); if (m.phase === 'fight' && m.fighters[1].meter < 100) window.__vb.fillMeter(1); m.fighters[0].hp = m.fighters[0].maxHp; return m.phase === 'ultCinematic'; }, 60000);
  say('full ultimate cinematic', await measure(6900, "() => window.__vb.match().phase !== 'ultCinematic'"));
}
await browser.close();
