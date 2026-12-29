// What the "feels" update added, in a real browser. Usage: node tests/e2e/update.mjs [case ...]   Needs a dev server (BASE).
// Cases: settings, auto, combos, slips, programs (or programs-low, -medium, -high, -ultra), graphics, water, chip.
// Pictures go to downloads/shots/t7-*.png. `chip` only prints what the title screen costs on each preset.
import { mkdirSync, writeFileSync } from 'node:fs';
import { closeAll, launch } from '../helpers/browser.mjs';
import { refuseDevices } from '../helpers/fake-feeds.mjs';
import { PRESETS, SETTINGS_KEY, store, stored } from '../helpers/presets.mjs';

const base = process.env.BASE ?? 'http://localhost:5173';
const [width, height] = (process.env.SIZE ?? '1280x720').split('x').map(Number);
mkdirSync('downloads/shots', { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (list, name, ok, detail = '') => { list.push({ name, ok: !!ok, detail }); };

async function open({ text, before } = {}) {
  const browser = await launch(['--autoplay-policy=no-user-gesture-required']);
  const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message.slice(0, 220)}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/WebGL|context/i.test(m.text())) problems.push(`console: ${m.text().slice(0, 220)}`); });
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(base) && !/^(blob|data):/.test(u)) problems.push(`left the laptop: ${u.slice(0, 120)}`); });
  await refuseDevices(page);
  if (text !== undefined) await store(page, text);
  if (before) await before(page);
  await page.goto(`${base}/?test=1`);
  const ready = () => page.waitForFunction(() => window.__vb?.ready === true, null, { timeout: 40000 });
  await ready();
  const vb = (fn, ...args) => page.evaluate(([f, a]) => { const x = window.__vb[f](...a); return x === undefined ? null : JSON.parse(JSON.stringify(x)); }, [fn, args]);
  const until = async (what, test, timeout = 15000, arg) => {
    const end = Date.now() + timeout;
    while (Date.now() < end) { if (await page.evaluate(test, arg)) return; await wait(40); }
    throw new Error(`timed out waiting for ${what}`);
  };
  const shot = (name) => page.screenshot({ path: `downloads/shots/t7-${name}.png` });
  const button = (name) => page.getByRole('button', { name, exact: true }).click();
  return { browser, page, problems, vb, until, shot, button, ready };
}

const fighting = () => window.__vb.screen() === 'fight' && window.__vb.match()?.phase === 'fight';

async function fight(g, player = 'tamsin', difficulty = 'normal') {
  await g.vb('start', { player, cpu: player === 'tamsin' ? 'juno' : 'tamsin', difficulty });
  await g.until('a running fight', fighting, 20000);
  await g.vb('holdCpu', true);
}

/** Moves the settings screen's focus to a row and steps it. */
async function step(g, label, key, times = 1) {
  await g.page.evaluate((l) => document.querySelector(`.vb-set-row[aria-label="${l}"]`).focus(), label);
  for (let k = 0; k < times; k++) { await g.page.keyboard.press(key); await wait(60); }
}

/** A small copy of the picture, to compare two of them. */
async function small(g) {
  const png = (await g.page.screenshot()).toString('base64');
  return g.page.evaluate(async (data) => {
    const image = new Image(); image.src = `data:image/png;base64,${data}`; await image.decode();
    const c = document.createElement('canvas'); c.width = 160; c.height = 90;
    const x = c.getContext('2d'); x.drawImage(image, 0, 0, 160, 90);
    return Array.from(x.getImageData(0, 0, 160, 90).data);
  }, png);
}
const apart = (a, b) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length;

/**
 * Sable and Ibo standing still, at a few places far inside what they show: lit, in the shade, and along the edge of a
 * trouser leg. The limits are wide: they tell broken shading from a changed taste.
 */
async function standing(g, r) {
  await g.page.goto(`${base}/look.html?fighter=sable,ibo&cam=close&action=idle&tick=60&turn=30&gfx=high`);
  await g.page.waitForFunction(() => window.__ready === true, null, { timeout: 15000 });
  await wait(400); await g.shot('standing');
  const { sleeve, cloth, shade, edge } = await g.page.evaluate(async (png) => {
    const image = new Image(); image.src = `data:image/png;base64,${png}`; await image.decode();
    const c = document.createElement('canvas'); c.width = 1280; c.height = 720;
    const x = c.getContext('2d'); x.drawImage(image, 0, 0, 1280, 720);
    const mean = (px, py) => {
      const d = x.getImageData(px - 3, py - 3, 7, 7).data;
      return [0, 1, 2].map((k) => { let sum = 0; for (let i = k; i < d.length; i += 4) sum += d[i]; return Math.round(sum / 49); });
    };
    const rows = [];
    for (let y = 395; y < 485; y += 6) {
      const d = x.getImageData(405, y, 45, 1).data;
      let blue = -255, dark = 765;
      for (let i = 0; i < d.length; i += 4) { blue = Math.max(blue, d[i + 2] - d[i]); dark = Math.min(dark, d[i] + d[i + 1] + d[i + 2]); }
      rows.push({ blue, dark });
    }
    return { sleeve: mean(940, 270), cloth: mean(310, 430), shade: mean(380, 300), edge: rows };
  }, (await g.page.screenshot()).toString('base64'));
  const sum = (c) => c[0] + c[1] + c[2];
  check(r, 'a sleeve in the sun is bright and warm', sum(sleeve) > 360 && sleeve[0] > sleeve[2] + 50, `${sleeve}`);
  check(r, 'the shade is darker than the light, plum and not black', sum(shade) > 45 && sum(shade) < sum(cloth) * 0.9 && shade[2] > shade[0] && shade[0] > shade[1], `${shade} beside ${cloth}`);
  check(r, 'the cool rim runs down the leg without a gap', edge.every((e) => e.blue > 32), edge.map((e) => e.blue).join(' '));
  check(r, 'and a dark line beside it', edge.every((e) => e.dark < 95), edge.map((e) => e.dark).join(' '));
}

/** Runs the taught combo and says how it ended. `during` is called while it runs. */
async function combo(g, index, { wall = false, hot = false, at = null, during } = {}) {
  await g.until('the fight', fighting, 20000);
  const z = at?.z ?? (wall ? 14.5 : 0.6);
  const x = at?.x ?? 0;
  await g.vb('place', x, z - 1.2, x, z);
  if (hot) await g.vb('overheat', 0);
  await wait(500);
  const before = await g.vb('counts');
  await g.vb('combo', index);
  if (during) await during();
  await g.until('the end of the combo', () => window.__vb.comboState() !== 'going', 20000);
  const after = await g.vb('counts');
  const more = (type) => (after[type] ?? 0) - (before[type] ?? 0);
  return { state: await g.vb('comboState'), swings: more('swing'), hits: more('hit'), guarded: more('guarded'), splat: more('splat'), bounce: more('bounce'), chase: more('chase') };
}

/** Where the dusk floor stands deepest under water near the middle. */
const wettest = (g) => g.page.evaluate(async () => {
  const { puddleMap, waterAt } = await import('/src/render/arena/water.ts');
  const map = puddleMap();
  let best = null;
  for (let x = -6; x <= 6; x += 0.25) for (let z = -6; z <= 6; z += 0.25) {
    const around = [-0.6, 0, 0.6].flatMap((dx) => [-1.5, -0.75, 0, 0.75].map((dz) => waterAt(map, x + dx, z + dz)));
    const wet = around.reduce((a, b) => a + b, 0) / around.length;
    if (!best || wet > best.wet) best = { x, z, wet };
  }
  return best;
});

async function programs(preset) {
  const r = [], g = await open({ text: stored(preset) });
  await wait(1000);
  const loaded = await g.vb('programs');
  const same = async (when) => { const n = await g.vb('programs'); check(r, `no program compiled ${when}`, n === loaded, `${n}, ${loaded} after loading`); };
  const cpuUlt = async (name) => {
    await g.until('the fight', fighting, 20000);
    await g.page.evaluate(() => { for (const f of window.__vb.match().fighters) f.hp = f.maxHp; window.__vb.holdCpu(false); });
    await g.until('the cinematic', () => { const m = window.__vb.match(); if (m.phase === 'fight') { m.fighters[1].meter = 100; m.fighters[0].hp = m.fighters[0].maxHp; } return m.phase === 'ultCinematic'; }, 25000);
    await g.page.waitForFunction(() => window.__vb.match().phaseTick > 200 || window.__vb.match().phase !== 'ultCinematic', null, { timeout: 15000 });
    await g.shot(`${name}-${preset}`);
    await g.until('the fight again', fighting, 20000);
    await g.vb('holdCpu', true);
  };
  await fight(g, 'tamsin');
  await g.vb('autoplay', true); await g.vb('holdCpu', false); await wait(3000); await g.vb('autoplay', false);
  await g.vb('holdCpu', true);
  await combo(g, 1);
  await combo(g, 5, { wall: true });
  await cpuUlt('boiler');
  await g.page.evaluate(() => { window.__vb.fillMeter(0); }); await g.vb('place', 0, -1, 0, 1); await wait(200);
  await g.page.keyboard.down('KeyU');
  await g.until('the weak cinematic', () => window.__vb.match().phase === 'ultCinematic', 9000);
  await g.page.keyboard.up('KeyU');
  await g.until('the fight again', fighting, 12000);
  await fight(g, 'juno');
  await combo(g, 5, { hot: true });
  await cpuUlt('midnight');
  await same('in two fights with both ultimates');

  await g.page.keyboard.press('Escape'); await g.until('pause', () => window.__vb.screen() === 'pause', 3000);
  await g.button('Settings');
  await g.until('settings', () => window.__vb.screen() === 'settings', 3000);
  const rows = await g.page.evaluate(() => [...document.querySelectorAll('.vb-set-row')].map((e) => e.getAttribute('aria-label')));
  // Every row to both its ends, the preset last because it sets the others.
  for (const label of [...rows.slice(1), rows[0]]) { await step(g, label, 'ArrowLeft', 6); await wait(150); await step(g, label, 'ArrowRight', 11); await wait(150); }
  await g.page.keyboard.press('Backspace'); await g.button('Resume');
  await combo(g, 1);
  await same('after stepping every setting through its values');
  return { r, g };
}

/** The rows with a place of their own: how far left of High the other picture is, and its name. */
const SEEN = [
  ['Reflections', 'reflections', 2], ['Water caustics', 'caustics', 1], ['Shadows', 'shadows', 2], ['Ambient occlusion', 'occlusion', 2],
  ['Subsurface scattering', 'scattering', 1], ['Surfaces', 'materials', 1], ['Bloom', 'glow', 2], ['Smooth edges', 'smoothing', 2],
];

/** Two pictures of what is free beside the panel, on and off, side by side in one file. Returns the share that is clearly brighter when on. */
async function pair(g, on, off, name) {
  const { data, brighter } = await g.page.evaluate(async ([a, b]) => {
    const load = async (png) => { const i = new Image(); i.src = `data:image/png;base64,${png}`; await i.decode(); return i; };
    const [left, right] = [await load(a), await load(b)];
    const cut = Math.round(left.width * 0.375), wide = left.width - cut;
    const c = document.createElement('canvas'); c.width = wide * 2 + 8; c.height = left.height;
    const x = c.getContext('2d');
    x.drawImage(left, cut, 0, wide, left.height, 0, 0, wide, left.height);
    x.drawImage(right, cut, 0, wide, right.height, wide + 8, 0, wide, right.height);
    const p = x.getImageData(0, 0, wide, c.height).data, q = x.getImageData(wide + 8, 0, wide, c.height).data;
    let count = 0;
    for (let i = 0; i < p.length; i += 4) if (p[i] + p[i + 1] + p[i + 2] - q[i] - q[i + 1] - q[i + 2] > 30) count++;
    return { data: c.toDataURL('image/png').split(',')[1], brighter: (4 * count) / p.length };
  }, [on.toString('base64'), off.toString('base64')]);
  writeFileSync(`downloads/shots/t7-${name}.png`, Buffer.from(data, 'base64'));
  return brighter;
}

/** Every row that shows somewhere, in the real settings screen: there, switched on and switched off. */
async function previews(r) {
  const g = await open({ text: stored('high') });
  await g.button('Settings');
  const fits = () => g.page.evaluate(() => {
    const parts = [...document.querySelectorAll('.vb-set-row, .vb-set-about, .vb-settings .vb-btn')];
    const about = document.querySelector('.vb-set-about');
    return { out: parts.filter((e) => { const b = e.getBoundingClientRect(); return b.top < 0 || b.bottom > innerHeight; }).length, about: about.offsetHeight };
  });
  const labels = await g.page.evaluate(() => [...document.querySelectorAll('.vb-set-row')].map((e) => e.getAttribute('aria-label')));
  const off = [];
  for (const label of labels) {
    await step(g, label, 'Shift');
    const f = await fits();
    if (f.out || f.about > 69) off.push(`${label} ${JSON.stringify(f)}`);
  }
  check(r, 'every row, its explanation and Back are in view', labels.length === 15 && off.length === 0, `${labels.length} rows ${off.join('; ')}`);
  for (const [label, name, times] of SEEN) {
    await step(g, label, 'Shift');
    await wait(1100);
    const on = await g.page.screenshot();
    await step(g, label, 'ArrowLeft', times);
    await wait(500);
    const brighter = await pair(g, on, await g.page.screenshot(), `row-${name}`);
    if (name === 'glow') check(r, 'bloom is seen at once', brighter > 0.11, `${(100 * brighter).toFixed(1)}% of the picture clearly brighter`);
    await step(g, label, 'ArrowRight', times);
  }
  return g;
}

const CASES = {
  async settings() {
    const r = [], g = await open();
    check(r, 'the default is auto', (await g.vb('settings')).preset === 'auto');
    await g.button('Settings'); await wait(900); await g.shot('settings-title');
    await step(g, 'Preset', 'ArrowRight');
    await step(g, 'Show frame rate', 'ArrowLeft');
    await step(g, 'Effects volume', 'ArrowLeft', 2);
    await wait(600);
    const chosen = await g.vb('settings');
    check(r, 'a change is in force at once', chosen.preset === 'low' && !chosen.showFps && chosen.sfx === 0.6 && (await g.vb('stats')).renderScale === 0.75, JSON.stringify(chosen));
    await g.shot('settings-title-low');
    await g.page.reload(); await g.ready(); await wait(800);
    const kept = await g.vb('settings');
    check(r, 'it is still there after a reload', JSON.stringify(kept) === JSON.stringify(chosen), JSON.stringify(kept));
    check(r, 'and in force', (await g.vb('stats')).renderScale === 0.75);

    await fight(g);
    await g.vb('autoplay', true); await g.vb('holdCpu', false); await wait(2500);
    await g.page.keyboard.press('Escape'); await g.until('pause', () => window.__vb.screen() === 'pause', 3000);
    const match = () => g.page.evaluate(() => JSON.stringify(window.__vb.match()));
    const paused = await match();
    await g.button('Settings');
    await step(g, 'Preset', 'ArrowRight', 2);
    await wait(900);
    await g.shot('settings-fight');
    check(r, 'the preset changes over a paused fight', (await g.vb('settings')).preset === 'high');
    await g.page.keyboard.press('Backspace');
    const focused = () => g.page.evaluate(() => document.activeElement?.textContent);
    check(r, 'Back from Settings is on Settings again', (await focused()) === 'Settings', await focused());
    await g.button('Moves'); await wait(400); await g.shot('moves-fight');
    await g.page.keyboard.press('Backspace');
    check(r, 'back in the pause, on Moves', (await g.vb('screen')) === 'pause' && (await focused()) === 'Moves', await focused());
    check(r, 'the match has not moved', (await match()) === paused);
    await g.button('Resume');
    // The new preset may have to be drawn behind a notice first, which takes longer on a busy laptop.
    let went = false;
    for (let k = 0; k < 40 && !went; k++) {
      await wait(250);
      went = (await match()) !== paused;
    }
    check(r, 'and goes on', went);

    await g.page.evaluate((key) => localStorage.setItem(key, '{"graphics": [1, 2,'), SETTINGS_KEY);
    await g.page.reload(); await g.ready();
    const fresh = await g.vb('settings');
    check(r, 'nonsense in storage gives the defaults and a running game', fresh.preset === 'auto' && fresh.showFps && fresh.sfx === 0.8, JSON.stringify(fresh));
    await g.button('Fight'); await wait(300); await g.page.keyboard.press('Enter'); await wait(300); await g.button('Combos'); await wait(700); await g.shot('moves-select');
    await g.page.keyboard.press('Backspace');
    check(r, 'and back on Combos in the fighter select', (await g.vb('screen')) === 'select' && (await focused()) === 'Combos', await focused());
    await g.browser.close();

    const h = await open({ before: (page) => page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('refused', 'SecurityError'); } })) });
    await h.button('Settings'); await step(h, 'Preset', 'ArrowRight'); await wait(200);
    check(r, 'a browser that refuses storage does not stop the game', (await h.vb('settings')).preset === 'low' && (await h.vb('screen')) === 'settings');
    await h.browser.close();
    const seen = await previews(r);
    return { r, g: seen, problems: [...g.problems, ...h.problems] };
  },
  async auto() {
    const r = [], g = await open({ text: stored('low', true) });
    const graphics = async () => JSON.stringify((await g.vb('settings')).graphics);
    const from = Date.now();
    await g.until('high again', () => window.__vb.settings().graphics.reflections === 'medium', 25000).catch(() => {});
    check(r, 'from a stored Low this laptop is back on High on the title screen', (await graphics()) === JSON.stringify(PRESETS.high), `${((Date.now() - from) / 1000).toFixed(1)} s, chip ${(await g.vb('stats')).gpuMs.toFixed(2)} ms`);
    await wait(5000);
    check(r, 'and stays there', (await graphics()) === JSON.stringify(PRESETS.high));
    check(r, 'and keeps it', await g.page.evaluate((key) => { const s = JSON.parse(localStorage.getItem(key)); return s.preset === 'auto' && s.graphics.reflections === 'medium'; }, SETTINGS_KEY));
    await g.button('Settings');
    const shown = await g.page.evaluate(() => document.querySelector('.vb-set-row[aria-label="Preset"] .vb-set-value').textContent);
    check(r, 'and the settings screen says so', shown === 'Auto (High)', shown);
    await g.browser.close();

    // A slow chip: every reading three times as long.
    const h = await open({ before: (page) => page.addInitScript(() => {
      const read = WebGL2RenderingContext.prototype.getQueryParameter;
      WebGL2RenderingContext.prototype.getQueryParameter = function (query, name) {
        const value = read.call(this, query, name);
        return name === this.QUERY_RESULT ? Math.max(value, 14e6) : value;
      };
    }) });
    await h.until('a step down', () => window.__vb.settings().graphics.reflections === 'low', 10000).catch(() => {});
    check(r, 'a slow chip steps down to Medium', JSON.stringify((await h.vb('settings')).graphics) === JSON.stringify(PRESETS.medium));
    return { r, g: h, problems: g.problems };
  },
  async combos() {
    const r = [], g = await open();
    for (const player of ['tamsin', 'juno']) {
      await fight(g, player);
      for (let i = 0; i < 6; i++) {
        const wall = (player === 'tamsin' && i === 5) || (player === 'juno' && i === 4);
        const hot = player === 'juno' && i === 5;
        const during = player === 'tamsin' && i === 1 ? async () => {
          await g.until('both in the air', () => window.__vb.match().fighters.every((f) => f.y > 1.2), 8000).catch(() => {});
          await g.shot('combo-air');
        } : wall ? async () => {
          await g.until('a splat', () => window.__vb.match().fighters[1].action === 'splat', 8000).catch(() => {});
          await wait(120);
          await g.shot(`splat-${player}`);
        } : undefined;
        const out = await combo(g, i, { wall, hot, during });
        check(r, `${player} combo ${i + 1} is done, every blow landing`, out.state === 'done' && out.swings > 0 && out.hits >= out.swings && out.guarded === 0 && (!wall || out.splat > 0), JSON.stringify(out));
      }
    }
    return { r, g };
  },
  async slips() {
    const r = [], g = await open();
    await fight(g, 'tamsin', 'hard');
    // The slip key as soon as a blow has landed; stop the picture just after the slip.
    const had = (await g.vb('match')).fighters[0].slips;
    await g.page.evaluate(() => {
      const press = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code }));
      let since = 0;
      const watch = () => {
        const m = window.__vb.match();
        if (window.__vb.counts().slip) {
          if (++since < 7) return requestAnimationFrame(watch);
          press('keyup', 'KeyE');
          press('keydown', 'Escape');
          return;
        }
        press(m.fighters[0].action === 'hit' || m.fighters[0].action === 'launched' ? 'keydown' : 'keyup', 'KeyE');
        requestAnimationFrame(watch);
      };
      window.__vb.holdCpu(false);
      watch();
    });
    await g.until('a slip and the pause', () => window.__vb.screen() === 'pause', 30000);
    check(r, 'a slip happens', (await g.vb('counts')).slip >= 1);
    // The pause plate would hide the picture.
    await g.page.evaluate(() => { document.querySelector('.vb').style.visibility = 'hidden'; });
    await wait(200); await g.shot('slip');
    const me = (await g.vb('match')).fighters[0];
    check(r, 'and spends one', me.slips < had, `${had} then ${me.slips}`);
    return { r, g };
  },
  'programs-low': () => programs('low'),
  'programs-medium': () => programs('medium'),
  'programs-high': () => programs('high'),
  'programs-ultra': () => programs('ultra'),
  async graphics() {
    const broken = [];
    const r = [], g = await open({ before: (page) => page.on('console', (m) => { if (/Shader Error/i.test(m.text())) broken.push(m.text().slice(0, 220)); }) });
    await fight(g);
    await g.vb('place', -0.9, 0, 0.9, 0);
    await wait(2500);
    await g.page.keyboard.press('Escape'); await g.until('pause', () => window.__vb.screen() === 'pause', 3000);
    await g.page.evaluate(() => { document.querySelector('.vb').style.visibility = 'hidden'; });
    await wait(400); await g.shot('graphics-before');
    const before = await small(g);
    await g.page.evaluate(() => { window.__lose = document.querySelector('#view').getContext('webgl2').getExtension('WEBGL_lose_context'); window.__lose.loseContext(); });
    await wait(700);
    await g.page.evaluate(() => window.__lose.restoreContext());
    await wait(1500); await g.shot('graphics-after');
    const off = apart(before, await small(g));
    check(r, 'the picture is as it was: reflections and metal are back', off < 3, `${off.toFixed(2)} of 255 apart on average`);
    check(r, 'still paused', (await g.vb('screen')) === 'pause');
    await standing(g, r);
    check(r, 'every program compiled', broken.length === 0, broken.join('; '));
    return { r, g };
  },
  async water() {
    const r = [], g = await open({ text: stored('high') });
    await fight(g);
    const spot = await wettest(g);
    check(r, 'there is a puddle near the middle', spot.wet > 0.8, JSON.stringify(spot));
    await combo(g, 2, { at: spot, during: async () => {
      await g.until('a body down', () => window.__vb.match().fighters[1].action === 'down' || window.__vb.counts().bounce > 0, 9000).catch(() => {});
      await wait(90);
      await g.shot('puddle-fall');
    } });
    await g.vb('place', spot.x - 3, spot.z, spot.x + 6, spot.z); await wait(400);
    await g.page.keyboard.down('KeyW'); await wait(650); await g.shot('puddle-run'); await g.page.keyboard.up('KeyW');
    return { r, g };
  },
  /** What the title screen costs on each preset, for the number that lets auto go up. */
  async chip() {
    const r = [];
    let g;
    for (const preset of ['low', 'medium', 'high', 'ultra']) {
      if (g) await g.browser.close();
      g = await open({ text: stored(preset) });
      const read = [];
      for (let k = 0; k < 8; k++) { await wait(1200); const s = await g.vb('stats'); read.push(`${s.gpuMs.toFixed(2)}@${s.renderScale}`); }
      check(r, preset, true, read.join(' '));
    }
    return { r, g };
  },
};

const wanted = process.argv.slice(2);
let failed = 0;
for (const [name, run] of Object.entries(CASES)) {
  if (wanted.length ? !wanted.some((w) => name === w || name.startsWith(`${w}-`)) : name === 'chip') continue;
  const t = Date.now();
  try {
    const { r, g, problems = [] } = await run();
    await g.browser.close();
    for (const p of new Set([...problems, ...g.problems])) check(r, 'no errors', false, p);
    const bad = r.filter((x) => !x.ok).length; failed += bad;
    console.log(`${bad ? 'FAIL' : 'PASS'} ${name} (${((Date.now() - t) / 1000).toFixed(0)} s)`);
    for (const x of r) console.log(`    ${x.ok ? 'ok ' : 'BAD'} ${x.name}${x.detail ? `: ${x.detail}` : ''}`);
  } catch (e) {
    failed += 1; console.log(`FAIL ${name} (${((Date.now() - t) / 1000).toFixed(0)} s): ${e.message.split('\n')[0].slice(0, 240)}`);
    await closeAll();
  }
}
process.exit(failed ? 1 : 0);
