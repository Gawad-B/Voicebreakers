// Plays the finished game in a real browser. Usage: node tests/e2e/game.mjs [case ...]   Needs a running server (BASE) and ffmpeg.
// Cases: menus, practice, choose, places, memory, grid, tamsin, juno, team, weak, timeout, cancel, cpuult, match, pause, friend. Pictures go to downloads/shots/e2e-*.png
import { mkdirSync } from 'node:fs';
import { closeAll, launch } from '../helpers/browser.mjs';
import { buildFeeds, feedFlags, refuseDevices } from '../helpers/fake-feeds.mjs';

const base = process.env.BASE ?? 'http://localhost:5173';
const [width, height] = (process.env.SIZE ?? '1280x720').split('x').map(Number);
mkdirSync('downloads/shots', { recursive: true });
await buildFeeds();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function open(feed, { refuse = false } = {}) {
  const browser = await launch(feed ? feedFlags(...feed) : ['--autoplay-policy=no-user-gesture-required']);
  const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message.slice(0, 220)}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text().slice(0, 220)}`); });
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()}: ${r.url().slice(0, 160)}`); });
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(base) && !/^(blob|data):/.test(u)) problems.push(`left the laptop: ${u.slice(0, 120)}`); });
  if (refuse) await refuseDevices(page);
  const t = Date.now();
  await page.goto(`${base}/?test=1`);
  await page.waitForFunction(() => window.__vb?.ready === true, null, { timeout: 30000 });
  const vb = (fn, ...args) => page.evaluate(([f, a]) => { const x = window.__vb[f](...a); return x === undefined ? null : JSON.parse(JSON.stringify(x)); }, [fn, args]);
  const until = async (what, test, timeout = 15000) => {
    const end = Date.now() + timeout;
    while (Date.now() < end) { if (await page.evaluate(test)) return true; await wait(40); }
    throw new Error(`timed out waiting for ${what}`);
  };
  return { browser, page, problems, vb, until, loadMs: Date.now() - t, shot: (name) => page.screenshot({ path: `downloads/shots/e2e-${name}.png` }) };
}
const check = (list, name, ok, detail = '') => { list.push({ name, ok: !!ok, detail }); };
const inFight = () => window.__vb.screen() === 'fight' && window.__vb.match()?.phase === 'fight';

/** The state can be right while a model is hidden, so every start of a match asks what is really drawn. */
async function bothDrawn(g, r, when) {
  const d = await g.vb('drawn');
  const here = await g.page.evaluate(() => window.__vb.match().fighters.map((f) => f.id));
  const drawn = Object.keys(d ?? {}).filter((id) => d[id]);
  check(r, `both fighters, and nobody else, are drawn ${when}`, drawn.length === 2 && here.every((id) => drawn.includes(id)), `${here} in the match, ${drawn} drawn`);
}

/** Opens a screen by its button and goes back with the keyboard. */
async function visit(g, r, button, screen, from) {
  await g.page.getByRole('button', { name: button, exact: true }).click();
  await g.until(screen, `window.__vb.screen() === '${screen}'`, 3000);
  await wait(400);
  await g.shot(`${screen}-from-${from}`);
  await g.page.keyboard.press('Backspace');
  await g.until(from, `window.__vb.screen() === '${from}'`, 3000).then(
    () => check(r, `${button} opens from the ${from} screen and goes back`, true),
    () => check(r, `${button} opens from the ${from} screen and goes back`, false));
}

/** Menus by keyboard, up to a running fight. */
async function toSelect(g, fighter, team = false) {
  await g.until('title', () => window.__vb.screen() === 'title');
  // Back from another screen the focus is on the button that opened it.
  await g.page.getByRole('button', { name: 'Fight', exact: true }).focus();
  await g.page.keyboard.press('Enter');
  await g.until('the kind of fight', () => window.__vb.screen() === 'mode');
  if (team) await g.page.keyboard.press('ArrowRight');
  await g.page.keyboard.press('Enter');
  await g.until('select', () => window.__vb.screen() === 'select');
  await wait(300);
  await g.page.keyboard.press(fighter === 'juno' ? 'ArrowRight' : 'ArrowLeft');
  await wait(500);
}

/** Enter on your own fighter, Enter on Surprise me (the other one of two), Enter on Fight. */
async function confirmChoice(g) {
  for (let k = 0; k < 3; k++) {
    await g.page.keyboard.press('Enter');
    await wait(200);
  }
}

const focused = (g) => g.page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '');
const banner = (g) => g.page.evaluate(() => document.querySelector('.vb-select .vb-banner').textContent);

/** The select screen with nine: whoever can be chosen today, and stand-ins for the rest. */
async function nine(g) {
  await g.page.evaluate(async () => {
    const { selectScreen, entries } = await import('/src/ui/screens/select.ts');
    const { navigate } = await import('/src/ui/menuNav.ts');
    const real = entries();
    const looks = [['Ysolde', '#3f8f4e', '#1d4a2a'], ['Bram', '#c2871f', '#6b4708'], ['Nerida', '#3b6fd0', '#1c356b'], ['Corvin', '#7a4fc0', '#3a2163'],
      ['Saskia', '#d0508f', '#6e1f47'], ['Orrin', '#6c7a89', '#313c47'], ['Perpetua', '#b0b83a', '#565b12']];
    const made = looks.slice(0, 9 - real.length).map(([name, main, deep], i) => ({
      ...real[i % 2], id: name.toLowerCase(), name: `${name} Vale`, title: 'Stand-in for the picture',
      badge: { main, deep, mark: real[i % 2].badge.mark },
    }));
    const handlers = { onHighlight: () => {}, onStart: (choice) => { window.__choice = choice; } };
    const screen = selectScreen(handlers, () => {}, () => {}, [...real, ...made]);
    for (const other of document.querySelectorAll('.vb-screen')) other.remove();
    document.querySelector('.vb-stage').append(screen.el);
    screen.el.querySelector('[data-autofocus]').focus();
    window.__press = (action) => (action === 'back' ? screen.back() : navigate(screen.el, action));
  });
  await wait(600);
}

/** Every button inside the window and none on top of another. */
const laidOut = () => {
  const boxes = [...document.querySelectorAll('.vb-select button, .vb-detail, .vb-select .vb-banner, .vb-select .vb-hint')]
    .filter((e) => e.offsetParent !== null).map((e) => ({ name: (e.textContent ?? '').trim().slice(0, 20), box: e.getBoundingClientRect() }));
  const wrong = boxes.filter(({ box }) => box.left < 0 || box.top < 0 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1).map((b) => `${b.name} is outside`);
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
    if (Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left) > 4 && Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top) > 4) wrong.push(`${a.name} overlaps ${b.name}`);
  }));
  const plate = document.querySelector('.vb-detail');
  if (plate.scrollHeight > plate.clientHeight + 1) wrong.push('the plate is cut off');
  return wrong;
};

/** Steps through a cinematic, photographing it at the given ticks. */
async function filmCinematic(g, name, ticks) {
  for (const tick of ticks) {
    await g.page.waitForFunction((t) => { const m = window.__vb.match(); return m.phase !== 'ultCinematic' || m.phaseTick >= t; }, tick, { timeout: 15000, polling: 'raf' });
    await g.shot(`${name}-${String(tick).padStart(3, '0')}`);
  }
}

async function fullUlt(fighter, feed) {
  const r = []; const g = await open(feed);
  // This browser has already allowed the camera and mic, and still nothing may switch them on before the player asks.
  await g.until('title', () => window.__vb.screen() === 'title');
  await wait(1500);
  const early = await g.vb('devices');
  check(r, 'camera and mic stay off on the title screen', early.camera === 'off' && early.mic === 'off', JSON.stringify(early));
  const t = Date.now();
  await toSelect(g, fighter);
  await confirmChoice(g);
  await g.until('a running fight', inFight, 40000);
  await bothDrawn(g, r, 'after the loading screen');
  await g.vb('holdCpu', true);
  await g.until('camera and mic', () => { const d = window.__vb.devices(); return d.camera === 'ready' && d.mic === 'ready'; }, 25000).catch(() => {});
  const d = await g.vb('devices');
  check(r, 'camera and mic ready', d.camera === 'ready' && d.mic === 'ready', `${JSON.stringify(d)}, ${((Date.now() - t) / 1000).toFixed(1)} s after leaving the title screen`);
  check(r, 'chosen fighter is the player', await g.page.evaluate((f) => window.__vb.match().fighters[0].id === f, fighter));
  await g.vb('holdCpu', true);
  await g.vb('fillMeter', 0);
  await wait(300);
  const hp = await g.page.evaluate(() => window.__vb.match().fighters[1].hp);
  await g.page.keyboard.press('KeyU');
  await g.until('the ultimate window', () => window.__vb.match().phase === 'ultWindow', 3000);
  await wait(700);
  await g.shot(`${fighter}-window`);
  const opened = Date.now();
  await g.until('the cinematic', () => ['ultCinematic', 'fight'].includes(window.__vb.match().phase), 9000);
  const u = await g.page.evaluate(() => window.__vb.match().ult && { ...window.__vb.match().ult });
  check(r, 'sign and shout start the full version', u?.tier === 'full' && u?.signOk && u?.shoutOk, `${((Date.now() - opened + 700) / 1000).toFixed(1)} s after the window opened, ${JSON.stringify(u)}`);
  if (u) await filmCinematic(g, `${fighter}-cine`, [20, 80, 140, 200, 240, 290, 345, 366, 385, 408]);
  await g.until('the fight again', () => ['fight', 'ko', 'roundEnd'].includes(window.__vb.match().phase), 12000);
  const lost = hp - await g.page.evaluate(() => window.__vb.match().fighters[1].hp);
  check(r, 'damage is 340 to 420', lost >= 340 && lost <= 420, `${lost}`);
  await wait(400); await g.shot(`${fighter}-after`);
  check(r, 'the meter is spent', await g.page.evaluate(() => window.__vb.match().fighters[0].meter < 10));
  return { r, g };
}

async function quickFight(player, opts) {
  const g = await open(null, opts);
  await g.vb('start', { player, cpu: player === 'tamsin' ? 'juno' : 'tamsin', difficulty: 'normal' });
  await g.until('a running fight', inFight, 15000);
  return g;
}

const CASES = {
  async menus() {
    const r = []; const g = await open(null, { refuse: true });
    check(r, 'loads in under 8 s', g.loadMs < 8000, `${g.loadMs} ms`);
    await wait(500); await g.shot('title');
    await g.page.keyboard.press('ArrowDown'); await g.page.keyboard.press('ArrowDown'); await g.page.keyboard.press('Enter');
    await g.until('practice', () => window.__vb.screen() === 'practice'); await wait(500); await g.shot('practice');
    await g.page.keyboard.press('Backspace');
    await visit(g, r, 'Settings', 'settings', 'title');
    await toSelect(g, 'juno'); await g.shot('select');
    await visit(g, r, 'Combos', 'moves', 'select');
    // Back is on Combos again; someone steers from there to the fighters.
    for (let i = 0; i < 8 && !await g.page.evaluate(() => /Juno/.test(document.activeElement?.textContent ?? '')); i++) { await g.page.keyboard.press('ArrowUp'); await wait(80); }
    check(r, 'the arrows lead from Combos back to Juno', await g.page.evaluate(() => /Juno/.test(document.activeElement?.textContent ?? '')), await g.page.evaluate(() => (document.activeElement?.textContent ?? '').slice(0, 40)));
    await confirmChoice(g);
    await g.until('a fight although the camera was refused', inFight, 30000);
    await bothDrawn(g, r, 'after the select screen');
    check(r, 'right arrow and Enter pick Juno', await g.page.evaluate(() => window.__vb.match().fighters[0].id === 'juno'));
    const d = await g.vb('devices'); check(r, 'refusal is noticed', d.camera === 'denied' && d.mic === 'denied', JSON.stringify(d));
    const x0 = await g.page.evaluate(() => ({ ...window.__vb.match().fighters[0] }));
    await g.page.keyboard.down('KeyW'); await wait(400); await g.page.keyboard.up('KeyW');
    const x1 = await g.page.evaluate(() => ({ ...window.__vb.match().fighters[0] }));
    check(r, 'W walks', Math.hypot(x1.x - x0.x, x1.z - x0.z) > 1, `${Math.hypot(x1.x - x0.x, x1.z - x0.z).toFixed(1)} m`);
    await g.page.keyboard.press('KeyJ'); await wait(60);
    check(r, 'J attacks', (await g.vb('counts')).swing >= 1 || await g.page.evaluate(() => window.__vb.match().fighters[0].action === 'attack'));
    await g.shot('fight');
    return { r, g };
  },
  /** The practice room by keyboard: every opponent, a combo to "Done", numbers, health back, restart, arena, leaving. */
  async practice() {
    const r = []; const g = await open(null, { refuse: true });
    const press = async (key, ms = 150) => { await g.page.keyboard.press(key); await wait(ms); };
    const screen = () => g.vb('screen');
    const me = () => g.page.evaluate(() => { const m = window.__vb.match(); return { phase: m.phase, f: m.fighters.map((f) => ({ x: f.x, y: f.y, z: f.z, hp: f.hp / f.maxHp, action: f.action })) }; });
    const numbers = () => g.page.evaluate(() => [...document.querySelectorAll('.vb-room-number')].map((e) => Number(e.textContent)));
    const done = () => g.page.evaluate(() => [...document.querySelectorAll('.vb-room-done')].some((e) => !e.hidden));
    const opponent = () => g.page.evaluate(() => document.querySelector('.vb-room-settings .vb-pick').getAttribute('aria-label'));
    /** A picture at both sizes. */
    const both = async (name) => {
      for (const [w, h] of [[1920, 1080], [width, height]]) {
        await g.page.setViewportSize({ width: w, height: h });
        await wait(600);
        await g.page.screenshot({ path: `downloads/shots/pr2-${name}-${h}.png` });
      }
    };
    await g.until('title', () => window.__vb.screen() === 'title');
    await press('ArrowDown');
    await g.page.screenshot({ path: 'downloads/shots/pr2-title.png' });
    await press('Enter', 400);
    check(r, 'the title leads to the fighters', (await banner(g)) === 'Choose who you practise with', await banner(g));
    await press('Enter', 300);
    check(r, 'and then to the opponent', (await banner(g)) === 'Choose who you practise against', await banner(g));
    await g.page.screenshot({ path: 'downloads/shots/pr2-select.png' });
    await press('Enter'); await press('Enter');
    await g.until('the practice room', inFight, 60000);
    await bothDrawn(g, r, 'in the practice room');
    const config = await g.page.evaluate(() => window.__vb.match().config);
    check(r, 'the fight has no end and no clock', !!config.endless && config.roundSeconds === 0 && !await g.page.locator('.vb-clock').isVisible(), JSON.stringify(config.endless));
    await wait(800);
    await both('room');
    const list = await g.page.evaluate(() => { const b = document.querySelector('.vb-room-list').getBoundingClientRect(); return { right: b.right, bottom: b.bottom, gauge: document.querySelector('.vb-gauge.vb-left .vb-prompt').getBoundingClientRect().top, width: innerWidth }; });
    check(r, 'the list takes a fifth of the width at most and stays above the gauge', list.right <= list.width / 5 && list.bottom <= list.gauge, JSON.stringify(list));
    /** Names that are cut off, what a combo needs, and hints of more than one line. */
    const listed = () => g.page.evaluate(() => ({
      cut: [...document.querySelectorAll('.vb-room-name')].filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent),
      needs: [...document.querySelectorAll('.vb-room-combo')].map((e) => e.querySelector('.vb-room-need')?.textContent ?? ''),
      tall: [...document.querySelectorAll('.vb-room-hint')].filter((e) => e.offsetHeight > 22).map((e) => e.textContent),
    }));
    const words = await listed();
    check(r, 'and says which combo needs the wall, with every name whole', words.needs.includes('Near the wall') && words.cut.length === 0 && words.tall.length === 0, JSON.stringify(words));

    // Each opponent is chosen with the arrows and seen doing its thing.
    const choose = async (name) => {
      await press('KeyB', 300);
      for (let k = 0; k < 7 && await opponent() !== `Opponent: ${name}`; k++) await press('ArrowRight');
      const chosen = await opponent();
      await press('KeyB', 200);
      check(r, `${name}: chosen in the settings`, chosen === `Opponent: ${name}` && (await screen()) === 'fight', chosen);
      await press('Backspace', 500);
    };
    const watch = async (ms, test) => {
      for (const end = Date.now() + ms; Date.now() < end; await wait(50)) if (test(await me())) return true;
      return false;
    };
    await press('KeyB', 400);
    check(r, 'B opens the settings', (await screen()) === 'room' && await g.page.getByRole('dialog', { name: 'Practice settings' }).isVisible());
    check(r, 'and they are the only dialog a screen reader finds', await g.page.getByRole('dialog').count() === 1 && await g.page.getByRole('button', { name: /^Arena:/ }).count() === 1);
    await both('panel');
    const t0 = await g.page.evaluate(() => window.__vb.match().tick);
    await wait(500);
    check(r, 'and the fight stands still under them', (await g.page.evaluate(() => window.__vb.match().tick)) - t0 <= 1);
    await press('Escape', 300);
    check(r, 'Esc closes them', (await screen()) === 'fight', await screen());
    await g.vb('place', 3, 3, 5, 3);
    await press('KeyB', 300); await press('Backspace', 300);
    check(r, 'Backspace on them starts again', (await screen()) === 'fight' && (await me()).f.every((f) => f.x === 0), `${await screen()} ${JSON.stringify((await me()).f)}`);
    check(r, 'stands still: it does', !await watch(1500, (m) => m.f[1].action !== 'idle'));
    await choose('Guards');
    check(r, 'guards: it does', await watch(1500, (m) => m.f[1].action === 'guard'));
    await choose('Guards after the first hit');
    check(r, 'guards after the first hit: not before', !await watch(800, (m) => m.f[1].action === 'guard'));
    await g.vb('place', 0, -0.6, 0, 0.6); await wait(300);
    await press('KeyJ', 0);
    check(r, 'and then it does', await watch(2500, (m) => m.f[1].action === 'guard' || m.f[1].action === 'guardHit'));
    await choose('Jumps');
    check(r, 'jumps: it does', await watch(2500, (m) => m.f[1].y > 0.5));
    for (const level of ['easy', 'normal', 'hard']) {
      await choose(`Fights back: ${level}`);
      const before = (await g.vb('counts')).swing ?? 0;
      let swung = false;
      for (let k = 0; k < 100 && !swung; k++) { await wait(100); swung = ((await g.vb('counts')).swing ?? 0) > before; }
      check(r, `fights back, ${level}: it attacks`, swung);
    }
    await choose('Stands still');

    // The first taught combo, pressed as a person would: light, light, heavy. Each try from where the two stand.
    let hp = 1;
    let mid = false, complete = false;
    for (let tries = 0; tries < 6 && !complete; tries++) {
      await press('Backspace', 300);
      await g.vb('place', 0, -0.6, 0, 0.6); await wait(400);
      hp = (await me()).f[1].hp;
      await press('KeyJ', 220); await press('KeyJ', 220);
      if (!mid && await g.page.evaluate(() => document.querySelectorAll('.vb-room-step.vb-lit').length >= 1)) {
        mid = true;
        await g.page.screenshot({ path: `downloads/shots/pr2-combo-${height}.png` });
      }
      await press('KeyO', 0);
      complete = await g.until('Done', () => [...document.querySelectorAll('.vb-room-done')].some((e) => !e.hidden), 1500).then(() => true, () => false);
    }
    check(r, 'the steps light up one by one', mid);
    check(r, 'a taught combo played by hand ends in "Done"', complete);
    const counted = await numbers();
    check(r, 'hits and damage are counted', counted[0] >= 3 && counted[1] > 0 && counted[2] >= counted[1], counted.join(' '));
    check(r, 'the health went down', (await me()).f[1].hp < hp, `${hp} then ${(await me()).f[1].hp}`);
    check(r, 'the presses are shown', await g.page.evaluate(() => [...document.querySelectorAll('.vb-room-key')].filter((e) => !e.hidden).length >= 3));
    // From when the foe has been let go, which after a knock-down is a while.
    await watch(4000, (m) => m.f[1].action === 'idle');
    await wait(1700);
    check(r, 'and is full again 1.5 s after the last blow', (await me()).f.every((f) => f.hp === 1), JSON.stringify((await me()).f.map((f) => f.hp)));

    // Tab goes to the next combo and H has the game show it; a picture of it half way, at both sizes.
    const chosen = () => g.page.evaluate(() => [...document.querySelectorAll('.vb-room-combo')].findIndex((e) => e.getAttribute('aria-pressed') === 'true'));
    // A step that led to nothing goes dark again, though nothing else happens.
    const lit = () => g.page.evaluate(() => document.querySelectorAll('.vb-room-step.vb-lit').length);
    await press('Backspace', 300);
    await g.vb('place', 0, -0.6, 0, 0.6); await wait(400);
    await press('KeyJ', 0);
    const began = await g.until('one step', () => document.querySelectorAll('.vb-room-step.vb-lit').length === 1, 1500).then(() => true, () => false);
    await wait(1500);
    check(r, 'a dropped combo goes dark by itself', began && (await lit()) === 0, `${began}, ${await lit()} lit`);

    await press('Tab');
    check(r, 'Tab goes to the next combo', (await chosen()) === 1, String(await chosen()));
    await press('KeyH', 0);
    const shown = await g.until('the shown combo', () => [...document.querySelectorAll('.vb-room-done')].some((e) => !e.hidden), 8000).then(() => true, () => false);
    check(r, 'H has the game show it to the end', shown);
    for (const [w, h] of [[1920, 1080], [width, height]]) {
      await g.page.setViewportSize({ width: w, height: h }); await wait(1500);
      await press('KeyH', 0);
      await g.until('two steps', () => document.querySelectorAll('.vb-room-step.vb-lit').length >= 3, 8000).catch(() => {});
      await g.page.screenshot({ path: `downloads/shots/pr2-combo-shown-${h}.png` });
    }
    await wait(1500);

    // A combo that needs the wall is started again there, and is shown there.
    const zs = async () => (await me()).f.map((f) => Number(f.z.toFixed(2)));
    const atWall = words.needs.indexOf('Near the wall');
    for (let k = 0; k < 6 && (await chosen()) !== atWall; k++) await press('Tab');
    await press('Backspace', 700);
    const wall = await zs();
    check(r, 'start again goes near the wall for a combo that needs it', wall[1] > 14 && wall[1] - wall[0] < 1.5, wall.join(' '));
    await both('wall');
    await press('KeyH', 0);
    check(r, 'and the game shows it to the end there', await g.until('Done at the wall', () => [...document.querySelectorAll('.vb-room-done')].some((e) => !e.hidden), 8000).then(() => true, () => false));
    check(r, 'its name, what it needs and "Done" fit on one line', (await listed()).cut.length === 0, (await listed()).cut.join());
    await g.page.screenshot({ path: `downloads/shots/pr2-wall-done-${height}.png` });
    for (let k = 0; k < 6 && (await chosen()) !== 0; k++) await press('Tab');
    await press('Backspace', 300);
    check(r, 'and to the middle for another', (await zs())[0] === -(await zs())[1], (await zs()).join(' '));

    // A controller that is plugged in now: its words, its sticks and its Back button.
    await g.page.evaluate(() => {
      window.__pad = { mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
      navigator.getGamepads = () => [window.__pad];
    });
    const hold = async (button) => {
      await g.page.evaluate((b) => { window.__pad.buttons[b].pressed = true; }, button); await wait(200);
      await g.page.evaluate((b) => { window.__pad.buttons[b].pressed = false; }, button); await wait(300);
    };
    await wait(300);
    await hold(10);
    check(r, 'the left stick pressed goes to the next combo', (await chosen()) === 1, String(await chosen()));
    const hints = await g.page.evaluate(() => [...document.querySelectorAll('.vb-room-hint')].map((e) => e.textContent).join(' '));
    const pad = { ...await listed(), room: await g.page.evaluate(() => document.querySelector('.vb-gauge.vb-left .vb-prompt').getBoundingClientRect().top - document.querySelector('.vb-room-list').getBoundingClientRect().bottom) };
    check(r, 'and the list says to press the sticks, each on one line and above the gauge', /Press left stick.*Press right stick/.test(hints) && pad.tall.length === 0 && pad.room >= 0, `${hints} ${JSON.stringify(pad)}`);
    await both('pad');
    await hold(11);
    check(r, 'the right stick pressed shows it', await g.until('Done by the stick', () => [...document.querySelectorAll('.vb-room-done')].some((e) => !e.hidden), 8000).then(() => true, () => false));
    await g.vb('place', 3, 3, 5, 3);
    await hold(8);
    check(r, 'Back starts again', (await me()).f.every((f) => f.x === 0), JSON.stringify((await me()).f));

    // With the list put away nothing is chosen or shown.
    const combos = async () => { await press('KeyB', 300); await g.page.getByRole('button', { name: 'Combos', exact: true }).click(); await press('KeyB', 300); };
    const before = await chosen();
    await combos();
    await press('Tab'); await press('KeyH', 400);
    check(r, 'with the list put away Tab and H do nothing', !await g.page.locator('.vb-room-list').isVisible() && (await chosen()) === before && (await me()).f[0].action === 'idle', `${await chosen()} ${(await me()).f[0].action}`);
    await combos();

    // Starting again in the middle of the ultimate's window, and of the ultimate itself.
    for (const [phase, name] of [['ultWindow', 'the window'], ['ultCinematic', 'the ultimate']]) {
      await press('Backspace', 1200);
      await g.vb('place', 0, -0.8, 0, 0.8); await wait(300);
      await g.page.keyboard.down('KeyU');
      await g.until(name, `window.__vb.match().phase === '${phase}'`, 8000);
      await wait(phase === 'ultCinematic' ? 1200 : 200);
      await press('Backspace', 0);
      await g.page.keyboard.up('KeyU');
      await wait(500);
      const m = await me();
      const left = await g.page.evaluate(() => [...document.querySelectorAll('.vb-ult, .vb-cutin')].filter((e) => e.offsetParent !== null).length);
      check(r, `restart in the middle of ${name}`, m.phase === 'fight' && m.f.every((f) => f.hp === 1) && left === 0 && await g.page.locator('.vb-room-list').isVisible(), `${m.phase}, ${m.f.map((f) => f.hp).join(' ')}, ${left} left over`);
    }
    await g.page.screenshot({ path: `downloads/shots/pr2-after-restart-${height}.png` });

    // Another arena, from the settings.
    const was = await g.vb('arena');
    await press('KeyB', 300);
    await g.page.getByRole('button', { name: /^Arena:/ }).focus();
    await press('ArrowRight'); await press('KeyB', 100);
    await g.until('the room again', inFight, 60000);
    check(r, 'the arena is changed', (await g.vb('arena')) !== was, `${was} then ${await g.vb('arena')}`);
    await bothDrawn(g, r, 'in the other arena');

    await press('Escape', 300);
    const pause = await g.page.evaluate(() => [...document.querySelectorAll('.vb-pause-menu button')].filter((b) => b.offsetParent !== null).map((b) => b.textContent));
    check(r, 'the pause has no restart, and leaves practice', pause.join() === 'Resume,Settings,Moves,Leave practice', pause.join());
    const table = await g.page.evaluate(() => ({
      rows: [...document.querySelectorAll('.vb-pause .vb-controls tbody tr')].map((row) => [...row.children].map((c) => c.textContent).join(': ')),
      bottom: Math.max(...[...document.querySelectorAll('.vb-pause .vb-plate, .vb-pause .vb-controls')].map((e) => e.getBoundingClientRect().bottom)), height: innerHeight,
    }));
    check(r, "the pause tells the room's own keys, all in the picture", table.rows.includes('Practice settings: B: Start') && table.rows.includes('Show the combo: H: Right stick press') && table.bottom <= table.height, JSON.stringify(table));
    await both('pause');
    await visit(g, r, 'Moves', 'moves', 'pause');
    await press('Escape', 300);
    await press('KeyB', 300);
    await g.page.getByRole('button', { name: 'Leave', exact: true }).focus();
    await press('Enter', 500);
    check(r, 'Leave goes to the title, on Practice', (await screen()) === 'title' && (await focused(g)) === 'Practice', `${await screen()}, ${await focused(g)}`);

    // An ordinary fight afterwards has its clock and its end.
    await toSelect(g, 'juno');
    await confirmChoice(g);
    await g.until('an ordinary fight', inFight, 60000);
    const timer = () => g.page.evaluate(() => window.__vb.match().timer);
    const a = await timer(); await wait(1000);
    check(r, 'an ordinary fight has its clock', (await timer()) < a && await g.page.locator('.vb-clock').isVisible() && !await g.page.locator('.vb-room-list').isVisible(), `${a} then ${await timer()}`);
    await g.page.evaluate(() => { const m = window.__vb.match(); m.wins[0] = m.config.roundsToWin - 1; m.fighters[1].hp = 0; });
    check(r, 'and its end', await g.until('results', () => window.__vb.screen() === 'results', 20000).then(() => true, () => false));
    return { r, g };
  },
  /** Both sides by mouse and keyboard, Surprise me, the steps back, and what the results remember. */
  async choose() {
    const r = []; const g = await open(null, { refuse: true });
    await g.page.getByRole('button', { name: 'Fight', exact: true }).click();
    await g.until('the kind of fight', () => window.__vb.screen() === 'mode');
    await wait(400); await g.shot('mode');
    check(r, 'it opens on the single fight', /^\s*Single fight/.test(await focused(g)), await focused(g));
    await g.page.keyboard.press('Enter');
    await g.until('select', () => window.__vb.screen() === 'select');
    await wait(400); await g.shot('select-you');
    const panel = () => g.page.getByRole('dialog', { name: 'Battle settings' }).isVisible();
    await g.page.keyboard.press('KeyB');
    check(r, 'B opens the battle settings', await panel());
    for (let k = 0; k < 3; k++) await g.page.keyboard.press('ArrowDown');
    check(r, 'and the arrows stay inside', await g.page.evaluate(() => document.activeElement?.closest('[role="dialog"]') !== null), await focused(g));
    await wait(300); await g.shot('battle-settings');
    await g.page.keyboard.press('KeyB');
    check(r, 'and closes them again, with the focus back', !await panel() && /^Tamsin/.test(await focused(g)), await focused(g));
    check(r, 'it opens on the chosen fighter', /^Tamsin/.test(await focused(g)), await focused(g));
    check(r, 'the first step is laid out', (await g.page.evaluate(laidOut)).length === 0, (await g.page.evaluate(laidOut)).join(', '));
    await g.page.locator('.vb-card.vb-juno').click();
    check(r, 'a first click shows who that is', (await banner(g)) === 'Choose your fighter' && /Juno/.test(await g.page.locator('.vb-detail h3').textContent()));
    await wait(500);
    check(r, 'and Juno stands there', (await g.vb('drawn')).juno === true && (await g.vb('drawn')).tamsin === false);
    await g.page.locator('.vb-card.vb-juno').click();
    check(r, 'a second click takes her', (await banner(g)) === 'Choose your opponent');
    await wait(400); await g.shot('select-opponent');
    check(r, 'Surprise me is first and chosen', /^Surprise me/.test(await focused(g)) && await g.page.locator('.vb-surprise[aria-pressed="true"]').count() === 1, await focused(g));
    check(r, 'your fighter is shown as taken', await g.page.locator('.vb-card.vb-juno[aria-disabled="true"]').count() === 1 && /taken/.test(await g.page.locator('.vb-card.vb-juno').getAttribute('aria-label')));
    check(r, 'the second step is laid out', (await g.page.evaluate(laidOut)).length === 0, (await g.page.evaluate(laidOut)).join(', '));
    await g.page.locator('.vb-card.vb-juno').click({ force: true });
    check(r, 'and cannot be the opponent', await g.page.locator('.vb-surprise[aria-pressed="true"]').count() === 1);
    await g.page.keyboard.press('Backspace');
    check(r, 'Back goes one step', (await banner(g)) === 'Choose your fighter' && /^Juno/.test(await focused(g)), await focused(g));
    await g.page.keyboard.press('Backspace');
    check(r, 'then to the kind of fight', (await g.vb('screen')) === 'mode');
    await g.page.keyboard.press('Backspace');
    check(r, 'and then to the title', (await g.vb('screen')) === 'title');
    await g.page.keyboard.press('Enter');
    await g.until('the kind of fight', () => window.__vb.screen() === 'mode');
    await g.page.keyboard.press('Enter');
    await g.until('select', () => window.__vb.screen() === 'select');
    check(r, 'the choice is remembered', /^Juno/.test(await focused(g)), await focused(g));
    await g.page.keyboard.press('Enter'); await wait(150);
    // Down from Surprise me into the cards, along to Tamsin, and take her.
    await g.page.keyboard.press('ArrowDown'); await wait(80);
    for (let k = 0; k < 2 && !/^Tamsin/.test(await focused(g)); k++) { await g.page.keyboard.press('ArrowLeft'); await wait(80); }
    check(r, 'the keyboard reaches the opponent', /^Tamsin/.test(await focused(g)), await focused(g));
    await g.page.keyboard.press('Enter'); await wait(150);
    check(r, 'and confirming moves to Fight', (await focused(g)) === 'Fight', await focused(g));
    await g.page.getByRole('button', { name: /^Battle settings/ }).click();
    await g.page.getByRole('button', { name: 'Hard', exact: true }).click();
    await g.page.getByRole('button', { name: 'Done', exact: true }).click();
    await g.page.getByRole('button', { name: 'Fight', exact: true }).click();
    await g.until('a running fight', inFight, 40000);
    const sides = () => g.page.evaluate(() => window.__vb.match().fighters.map((f) => f.id).join(' '));
    check(r, 'the fight has both as chosen', (await sides()) === 'juno tamsin', await sides());
    await g.vb('holdCpu', true);
    await g.page.evaluate(() => { const m = window.__vb.match(); m.wins[0] = 1; m.fighters[1].hp = 0; });
    await g.until('results', () => window.__vb.screen() === 'results', 20000);
    await wait(600);
    await g.page.locator('.vb-screen:not([hidden]) button').nth(1).click();
    await g.until('select', () => window.__vb.screen() === 'select', 5000);
    check(r, 'back to choosing with yours remembered', /^Juno/.test(await focused(g)), await focused(g));
    await g.page.keyboard.press('Enter'); await wait(150);
    check(r, 'and the opponent', /^Tamsin/.test(await focused(g)), await focused(g));
    return { r, g };
  },
  /** Each arena chosen by keyboard and fought in, an ultimate, a rematch, "Any", and nothing piling up over ten changes. */
  async places() {
    const r = []; const g = await open(null, { refuse: true });
    const names = ['Clock tower', 'Drowned harbour', 'Dead orchard', 'Empty theatre', 'Last train station', 'Any'];
    const ids = ['tower', 'harbour', 'grove', 'playhouse', 'station'];
    // By its panel and name: the practice room's settings, shut, have rows of the same kind.
    const shown = () => g.page.evaluate(() => document.querySelector('.vb-battle [aria-label^="Arena"] .vb-pick-value').textContent);
    const press = async (key) => { await g.page.keyboard.press(key); await wait(90); };
    const quit = async () => {
      await press('Escape');
      await g.until('pause', () => window.__vb.screen() === 'pause', 3000);
      await g.page.getByRole('button', { name: 'Quit', exact: true }).click();
      await g.until('title', () => window.__vb.screen() === 'title', 3000);
    };
    /** From the title, by keyboard: the arena by its name, then the fight. */
    const fightIn = async (name) => {
      await toSelect(g, 'tamsin');
      await press('KeyB');
      // The panel opens on the time: down past the rounds.
      await press('ArrowDown'); await press('ArrowDown');
      for (let k = 0; k < names.length && await shown() !== name; k++) await press('ArrowRight');
      check(r, `the keyboard reaches ${name}`, await shown() === name, await shown());
      if (name === 'Drowned harbour') await g.shot('places-settings');
      await press('KeyB');
      await confirmChoice(g);
      await g.until('a running fight', inFight, 40000);
      return g.vb('arena');
    };
    for (const [i, name] of names.slice(0, 5).entries()) {
      const at = await fightIn(name);
      check(r, `${name}: the fight is there`, at === ids[i], at);
      await g.vb('holdCpu', true);
      await wait(3000);
      await g.shot(`places-${ids[i]}`);
      await bothDrawn(g, r, `in the ${name}`);
      if (ids[i] === 'harbour') {
        await g.vb('holdCpu', false);
        let caught = false;
        for (let tries = 0; !caught && tries < 6; tries++) {
          await g.until('the fight', () => window.__vb.match().phase === 'fight', 15000);
          await g.page.evaluate(() => { for (const f of window.__vb.match().fighters) f.hp = f.maxHp; });
          await g.vb('fillMeter', 1);
          await g.until('the computer to start its ultimate', () => window.__vb.match().phase === 'ultOpener', 20000);
          await g.until('the opener to end', () => window.__vb.match().phase !== 'ultOpener', 6000);
          caught = await g.page.evaluate(() => window.__vb.match().phase === 'ultCinematic');
        }
        check(r, 'an ultimate plays in the harbour', caught);
        await g.vb('holdCpu', true);
        await filmCinematic(g, 'places-ult', [120]);
        await g.until('the fight again', () => window.__vb.match().phase === 'fight', 15000);
        await wait(800); await g.shot('places-ult-after');
        check(r, 'and the harbour is there again after it', await g.vb('arena') === 'harbour', await g.vb('arena'));
        await g.page.evaluate(() => { const m = window.__vb.match(); m.wins[0] = 1; m.fighters[1].hp = 0; });
        await g.until('results', () => window.__vb.screen() === 'results', 20000);
        await wait(600);
        await g.page.locator('.vb-screen:not([hidden]) button').first().click();
        await g.until('a running fight', inFight, 30000);
        check(r, 'a rematch stays in the harbour', await g.vb('arena') === 'harbour', await g.vb('arena'));
      }
      await quit();
    }
    const first = await fightIn('Any');
    await quit();
    const second = await fightIn('Any');
    check(r, '"Any" takes another arena than the last', first !== second, `${first} then ${second}`);
    await quit();
    // Ten changes; the tower stands after the second and after the tenth.
    let two;
    const changes = ['harbour', 'tower', 'grove', 'playhouse', 'station', 'harbour', 'grove', 'playhouse', 'station', 'tower'];
    if (await g.vb('arena') !== 'tower') {
      await g.vb('start', { player: 'tamsin', cpu: 'juno', difficulty: 'normal' });
      await g.until('a running fight', inFight, 30000);
      await quit();
    }
    for (const [i, place] of changes.entries()) {
      await g.vb('start', { player: 'tamsin', cpu: 'juno', difficulty: 'normal', options: { clock: true, rounds: 3, place } });
      await g.until('a running fight', inFight, 30000);
      await g.vb('holdCpu', true);
      await wait(400);
      if (i === 1) two = await g.vb('memory');
      if (i === 9) {
        const ten = await g.vb('memory');
        check(r, 'no more on the graphics chip after ten changes than after two', Object.keys(ten).every((k) => ten[k] <= two[k]), `${JSON.stringify(two)} then ${JSON.stringify(ten)}`);
      }
      await quit();
    }
    return { r, g };
  },
  /** Ten fights, one model thrown out and built again before each: nothing piles up and nothing is compiled twice. */
  async memory() {
    const r = []; const g = await quickFight('tamsin', { refuse: true });
    await g.page.evaluate(() => {
      window.__long = [];
      new PerformanceObserver((list) => window.__long.push(...list.getEntries().map((e) => e.duration))).observe({ type: 'longtask' });
    });
    let second;
    for (let k = 1; k <= 10; k++) {
      const player = k % 2 ? 'juno' : 'tamsin';
      await g.page.keyboard.press('Escape');
      await g.until('pause', () => window.__vb.screen() === 'pause', 3000);
      await g.page.getByRole('button', { name: 'Quit', exact: true }).click();
      await g.until('title', () => window.__vb.screen() === 'title', 3000);
      // Read in the same breath: the title screen builds whoever it is missing straight away.
      const left = await g.page.evaluate((keep) => (window.__vb.keep([keep]), window.__vb.present().length), player === 'juno' ? 'tamsin' : 'juno');
      check(r, `fight ${k}: one is let go`, left === 1, `${left} left`);
      await g.vb('start', { player, cpu: player === 'juno' ? 'tamsin' : 'juno', difficulty: 'normal' });
      await g.until('a running fight', inFight, 30000);
      await g.vb('holdCpu', true);
      // Both specials, so that whatever a fighter throws or bursts has been drawn.
      await g.page.keyboard.press('KeyK'); await wait(900);
      await g.page.evaluate(() => window.__vb.quitToTitle?.());
      await wait(300);
      const now = await g.vb('memory');
      if (k === 2) second = now;
      if (k === 10) check(r, 'as much on the graphics chip after ten fights as after two', JSON.stringify(now) === JSON.stringify(second), `${JSON.stringify(second)} then ${JSON.stringify(now)}`);
    }
    const long = await g.page.evaluate(() => window.__long.map(Math.round));
    const pieces = await g.page.evaluate(async () => {
      const { fighterSteps } = await import('/src/characters/index.ts');
      const { loadMotionLibrary } = await import('/src/characters/motion.ts');
      const library = await loadMotionLibrary();
      return ['tamsin', 'juno'].map((id) => {
        const steps = fighterSteps(id, library);
        const took = [];
        for (let done = false; !done;) {
          const from = performance.now();
          const step = steps.next();
          took.push(Math.round(performance.now() - from));
          done = step.done;
          if (done) step.value.dispose();
        }
        return `${id} ${took.join('+')}`;
      });
    });
    check(r, 'the pieces a model is built in, ms (measured, not judged)', true, pieces.join(', '));
    check(r, 'tasks over 50 ms while changing fighters (measured, not judged)', true, `${long.length}, longest ${Math.max(0, ...long)} ms`);
    return { r, g };
  },
  /** The select screen with a made-up list of nine, on the interface preview. */
  async grid() {
    const r = [], problems = [];
    const browser = await launch([]);
    const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
    page.on('pageerror', (e) => problems.push(`page error: ${e.message.slice(0, 220)}`));
    const g = { browser, page, problems };
    for (const size of [[1280, 720], [1920, 1080]]) {
      await page.setViewportSize({ width: size[0], height: size[1] });
      await page.goto(`${base}/ui.html?screen=title`);
      await page.waitForFunction(() => window.__ready === true);
      await nine(g);
      const at = `${size[0]}x${size[1]}`;
      await page.screenshot({ path: `downloads/shots/e2e-nine-you-${at}.png` });
      check(r, `nine are laid out at ${at}`, (await page.evaluate(laidOut)).length === 0, (await page.evaluate(laidOut)).join(', '));
      for (const action of ['down', 'down', 'right']) await page.evaluate((a) => window.__press(a), action);
      check(r, 'the arrows walk the grid', /^Bram/.test(await focused(g)), await focused(g));
      await page.evaluate(() => window.__press('confirm'));
      await page.evaluate(() => window.__press('down'));
      await page.evaluate(() => window.__press('left'));
      await wait(300);
      await page.screenshot({ path: `downloads/shots/e2e-nine-opponent-${at}.png` });
      check(r, `the second step is laid out at ${at}`, (await page.evaluate(laidOut)).length === 0, (await page.evaluate(laidOut)).join(', '));
    }
    await page.evaluate(() => window.__press('confirm'));
    await page.evaluate(() => window.__press('confirm'));
    const choice = await page.evaluate(() => window.__choice);
    check(r, 'and hands over both sides', choice && choice.player !== choice.cpu, JSON.stringify(choice));
    return { r, g };
  },
  tamsin: () => fullUlt('tamsin', ['one.mjpeg', 'tamsin-a.wav']),
  juno: () => fullUlt('juno', ['fist.mjpeg', 'juno-a.wav']),
  /** Two against two, chosen by keyboard: change places, change back, and call the ultimate of the partner who came on. */
  async team() {
    const r = []; const g = await open(['one.mjpeg', 'tamsin-a.wav']);
    await toSelect(g, 'juno', true);
    const press = async (key) => { await g.page.keyboard.press(key); await wait(150); };
    check(r, 'Juno is under the highlight', /^Juno/.test(await focused(g)), await focused(g));
    await press('Enter');
    check(r, 'then the partner is asked for', (await banner(g)) === 'Choose your partner', await banner(g));
    await g.shot('team-partner');
    await press('Enter');
    check(r, 'then the opponent', (await banner(g)) === 'Choose your opponent', await banner(g));
    await press('Enter');
    check(r, 'Surprise me fills both of them', (await banner(g)) === 'Choose their partner' && (await focused(g)) === 'Fight', `${await banner(g)}, ${await focused(g)}`);
    await g.shot('team-ready');
    await press('Enter');
    await g.until('a running fight', inFight, 60000);
    await g.vb('holdCpu', true);
    const sides = () => g.page.evaluate(() => { const m = window.__vb.match(); return { on: m.fighters.map((f) => f.id), off: m.fighters.map((f) => f.partner) }; });
    const start = await sides();
    check(r, 'four different fighters, yours as chosen', start.on[0] === 'juno' && start.off[0] === 'tamsin' && new Set([...start.on, ...start.off]).size === 4, JSON.stringify(start));
    await bothDrawn(g, r, 'at the start of a team fight');
    await g.until('camera and mic', () => { const d = window.__vb.devices(); return d.camera === 'ready' && d.mic === 'ready'; }, 25000).catch(() => {});
    const shown = () => g.page.evaluate(() => ({
      name: document.querySelector('.vb-bar.vb-left .vb-name').textContent,
      badge: document.querySelector('.vb-bar.vb-left .vb-partner').getAttribute('aria-label'),
      gauge: document.querySelector('.vb-gauge.vb-left').innerText,
      share: window.__vb.match().fighters[0].hp / window.__vb.match().fighters[0].maxHp,
    }));
    await g.page.evaluate(() => { const f = window.__vb.match().fighters[0]; f.hp = Math.round(f.maxHp * 0.6); });
    await wait(300);
    const before = await shown();
    await g.shot('team-before');
    const programs = await g.vb('programs');
    /** Changes places, once that is allowed. */
    const change = async (to) => {
      await g.until('the wait to be over', () => { const f = window.__vb.match().fighters[0]; return f.tagWait === 0 && f.action === 'idle'; }, 20000);
      await g.page.keyboard.press('KeyQ');
      await g.page.waitForFunction((id) => window.__vb.match().fighters[0].id === id, to, { timeout: 3000 });
    };
    await change('tamsin');
    await g.shot('team-switch');
    await wait(800);
    const after = await shown();
    check(r, 'name, badge and gauge change', after.name === 'Tamsin Voss' && after.badge === 'Partner: Juno Kettle' && after.gauge !== before.gauge, JSON.stringify([before, after]));
    check(r, 'the share of health stays', Math.abs(after.share - before.share) < 0.002, `${before.share} then ${after.share}`);
    await bothDrawn(g, r, 'after a switch');
    check(r, 'nothing is compiled at a switch', (await g.vb('programs')) === programs, `${programs} then ${await g.vb('programs')}`);
    await change('juno');
    await change('tamsin');
    await g.until('the landing', () => window.__vb.match().fighters[0].action === 'idle', 5000);
    await g.vb('fillMeter', 0);
    await wait(300);
    await g.page.keyboard.press('KeyU');
    await g.until('the ultimate window', () => window.__vb.match().phase === 'ultWindow', 3000);
    await wait(700);
    await g.shot('team-window');
    await g.until('the cinematic', () => ['ultCinematic', 'fight'].includes(window.__vb.match().phase), 9000);
    const u = await g.page.evaluate(() => window.__vb.match().ult && { ...window.__vb.match().ult });
    check(r, "the partner's sign and shout start their ultimate", u?.tier === 'full' && u?.signOk && u?.shoutOk, JSON.stringify(u));
    await g.until('the fight again', () => ['fight', 'ko', 'roundEnd'].includes(window.__vb.match().phase), 15000);
    await g.page.evaluate(() => { const m = window.__vb.match(); m.wins[0] = m.config.roundsToWin - 1; m.fighters[1].hp = 0; });
    await g.until('results', () => window.__vb.screen() === 'results', 20000);
    await wait(600);
    await g.shot('team-results');
    const winner = await g.page.evaluate(() => document.querySelector('.vb-winner').textContent);
    check(r, 'the results name both', winner === 'Tamsin and Juno win', winner);
    await g.page.keyboard.press('Enter');
    await g.until('a rematch', inFight, 30000);
    const again = await sides();
    check(r, 'a rematch keeps the teams, each led by who began', again.on[0] === 'juno' && again.off[0] === 'tamsin' && again.on[1] === start.on[1] && again.off[1] === start.off[1], JSON.stringify(again));
    await bothDrawn(g, r, 'in the rematch');
    await g.page.keyboard.press('Escape');
    await g.until('pause', () => window.__vb.screen() === 'pause', 3000);
    await g.page.getByRole('button', { name: 'Quit', exact: true }).click();
    await g.until('title', () => window.__vb.screen() === 'title', 3000);
    await wait(500);
    const left = await g.vb('present');
    check(r, 'the title screen gives the fourth model back', left.length <= 3, left.join(', '));
    return { r, g };
  },
  async weak() {
    const r = []; const g = await quickFight('tamsin', { refuse: true });
    await g.vb('holdCpu', true); await g.vb('fillMeter', 0); await wait(200);
    const hp = await g.page.evaluate(() => window.__vb.match().fighters[1].hp);
    await g.page.keyboard.down('KeyU');
    await g.until('the window', () => window.__vb.match().phase === 'ultWindow', 3000); await wait(350); await g.shot('weak-window');
    await g.until('the cinematic', () => window.__vb.match().phase === 'ultCinematic', 5000);
    await g.page.keyboard.up('KeyU');
    await filmCinematic(g, 'weak-cine', [10, 45, 80, 96, 125]);
    await g.until('the fight again', () => window.__vb.match().phase === 'fight', 6000);
    const lost = hp - await g.page.evaluate(() => window.__vb.match().fighters[1].hp);
    check(r, 'damage is 220', lost === 220, `${lost}`);
    return { r, g };
  },
  async timeout() {
    const r = []; const g = await quickFight('juno', { refuse: true });
    await g.vb('holdCpu', true); await g.vb('fillMeter', 0); await wait(200);
    await g.page.keyboard.press('KeyU');
    await g.until('the window', () => window.__vb.match().phase === 'ultWindow', 3000);
    await g.until('the fight again', () => window.__vb.match().phase === 'fight', 9000);
    const m = await g.page.evaluate(() => window.__vb.match().fighters[0].meter);
    check(r, 'running out of time costs 40 meter', m >= 59 && m < 63, m.toFixed(1));
    return { r, g };
  },
  async cancel() {
    const r = []; const g = await quickFight('tamsin', { refuse: true });
    await g.vb('holdCpu', true); await g.vb('fillMeter', 0); await wait(200);
    await g.page.keyboard.press('KeyU');
    await g.until('the window', () => window.__vb.match().phase === 'ultWindow', 3000);
    await wait(300); await g.page.keyboard.press('KeyI');
    await g.until('the fight again', () => window.__vb.match().phase === 'fight', 1500);
    const m = await g.page.evaluate(() => window.__vb.match().fighters[0].meter);
    check(r, 'cancelling costs 25 meter', m >= 74 && m < 78, m.toFixed(1));
    return { r, g };
  },
  /** The computer's own ultimate, from the player's side. */
  async cpuult() {
    const r = []; const g = await quickFight('tamsin', { refuse: true });
    for (const cpu of ['juno', 'tamsin']) {
      await g.vb('start', { player: cpu === 'juno' ? 'tamsin' : 'juno', cpu, difficulty: 'normal' });
      await g.until('a running fight', inFight, 15000);
      await bothDrawn(g, r, `against the computer's ${cpu}`);
      // The opener misses a player who has just been knocked down, so it may take a few tries.
      let caught = false, tries = 0;
      while (!caught && tries < 6) {
        tries += 1;
        await g.until('the fight', () => window.__vb.match().phase === 'fight', 15000);
        await g.page.evaluate(() => { for (const f of window.__vb.match().fighters) f.hp = f.maxHp; });
        await g.vb('fillMeter', 1);
        await g.until('the computer to start its ultimate', () => window.__vb.match().phase === 'ultOpener', 20000);
        await wait(250); await g.shot(`cpu-${cpu}-opener`);
        await g.until('the opener to end', () => window.__vb.match().phase !== 'ultOpener', 6000);
        caught = await g.page.evaluate(() => window.__vb.match().phase === 'ultCinematic');
      }
      check(r, `the opener of the computer's ${cpu} catches a standing player`, caught, `try ${tries}`);
      const hp = await g.page.evaluate(() => window.__vb.match().fighters[0].hp);
      // Still while it is filmed: what is counted is the ultimate, not what the computer does after it.
      await g.vb('holdCpu', true);
      await filmCinematic(g, `cpu-${cpu}`, [20, 80, 140, 200, 240, 290, 345, 366, 385, 408]);
      await g.until('the fight again', () => window.__vb.match().phase === 'fight', 12000);
      const lost = hp - await g.page.evaluate(() => window.__vb.match().fighters[0].hp);
      check(r, `${cpu}: damage is 300`, lost === 300, `${lost}`);
      await wait(400); await g.shot(`cpu-${cpu}-after`);
      await g.vb('holdCpu', false);
    }
    return { r, g };
  },
  async match() {
    const r = []; const g = await quickFight('tamsin', { refuse: true });
    for (const [difficulty, power] of [['easy', 0.8], ['hard', 1.2], ['normal', 1.15]]) {
      await g.vb('start', { player: 'tamsin', cpu: 'juno', difficulty });
      const p = await g.page.evaluate(() => window.__vb.match().config.power);
      check(r, `on ${difficulty} the computer hits at ${power}`, p?.[0] === 1 && p?.[1] === power, JSON.stringify(p));
    }
    await g.until('a running fight', inFight, 15000);
    await g.page.evaluate(() => { const watch = () => { const m = window.__vb.match(); if (m?.phase === 'matchEnd') window.__lastWinner = m.wins[0] > m.wins[1] ? 0 : 1; requestAnimationFrame(watch); }; watch(); });
    await g.vb('autoplay', true);
    // A round that decides nothing is lost in the middle of the fight; the one that decides ends it.
    const over = () => window.__vb.match().phase === 'matchEnd' || window.__vb.screen() === 'results';
    for (let round = 0; round < 3 && !await g.page.evaluate(over); round += 1) {
      await wait(1500);
      await g.page.evaluate(() => { window.__lost = window.__vb.counts().roundLost ?? 0; });
      // Keeps both fighters' health low so a whole match fits in the test. An ultimate in between is no lost round.
      await g.until('a lost round', () => {
        const m = window.__vb.match();
        if ((window.__vb.counts().roundLost ?? 0) > window.__lost || ['ko', 'roundEnd', 'matchEnd'].includes(m.phase)) return true;
        if (m.phase === 'fight') for (const f of m.fighters) f.hp = Math.min(f.hp, 160);
        return false;
      }, 25000);
      if (round === 0) {
        check(r, 'the first lost round decides nothing', await g.page.evaluate(() => window.__vb.counts().roundLost === 1 && window.__vb.match().winner === null));
        await wait(500); await g.shot('ko');
      }
      await g.until('the next round or the end', () => window.__vb.match().phase === 'matchEnd' || window.__vb.screen() === 'results' || window.__vb.match().phase === 'fight', 25000);
    }
    // Both ways: the loser's model is hidden behind the results, and must be back in the next match.
    for (const winner of ['the first winner', 'the other winner']) {
      if (winner === 'the other winner') {
        await g.vb('autoplay', false); await g.vb('holdCpu', true);
        await g.page.evaluate(() => { const m = window.__vb.match(); const last = window.__lastWinner; m.wins[1 - last] = 1; m.fighters[last].hp = 0; });
      }
      await g.until('results', () => window.__vb.screen() === 'results', 20000);
      await wait(600); await g.shot('results');
      await g.page.keyboard.press('Enter');
      await g.until('a rematch', inFight, 15000);
      await bothDrawn(g, r, `in the rematch after ${winner}`);
      await g.shot(`rematch-${winner === 'the first winner' ? 1 : 2}`);
    }
    check(r, 'the match reaches results', true);
    const m = await g.page.evaluate(() => { const x = window.__vb.match(); return { round: x.round, wins: x.wins, hp: x.fighters.map((f) => f.hp / f.maxHp) }; });
    check(r, 'a rematch starts fresh', m.round === 1 && m.wins[0] + m.wins[1] === 0 && m.hp.every((h) => h > 0.8), JSON.stringify(m));
    return { r, g };
  },
  /** Two on one keyboard: the menus, a fight in which both hit, the second's ultimate by the held key, pause, results, again. */
  async friend() {
    const r = []; const g = await open(null, { refuse: true });
    const press = async (key) => { await g.page.keyboard.press(key); await wait(150); };
    const text = (selector) => g.page.evaluate((s) => [...document.querySelectorAll(s)].find((e) => e.offsetParent !== null)?.textContent ?? null, selector);
    const screen = () => g.vb('screen');
    /** A picture at both sizes. */
    const both = async (name) => {
      for (const [w, h] of [[1920, 1080], [width, height]]) {
        await g.page.setViewportSize({ width: w, height: h });
        await wait(500);
        await g.shot(`friend-${name}-${h}`);
      }
    };
    await g.until('title', () => window.__vb.screen() === 'title');
    await g.page.getByRole('button', { name: 'Fight', exact: true }).focus();
    await press('Enter');
    for (const key of ['ArrowUp', 'ArrowRight', 'Enter', 'ArrowDown', 'Enter']) await press(key);
    check(r, 'a friend leads to the seats', (await screen()) === 'seats', await screen());
    const seats = await g.page.evaluate(() => [...document.querySelectorAll('.vb-seat-name')].map((e) => e.textContent));
    check(r, 'without controllers each has a half of the keyboard', seats.join() === 'Keyboard, left half,Keyboard, right half', seats.join(' | '));
    await press('Enter');
    check(r, 'the first player chooses', (await banner(g)) === 'Player 1, choose your fighter', await banner(g));
    await wait(400);
    await press('Enter');
    check(r, 'then the second', (await banner(g)) === 'Player 2, choose your fighter', await banner(g));
    await press('Enter'); await press('Enter');
    await g.until('a running fight', inFight, 60000);
    await bothDrawn(g, r, 'at the start of a fight of two');
    const config = await g.page.evaluate(() => window.__vb.match().config);
    check(r, 'both are people of the same strength', config.controllers.join() === 'human,human' && config.power.join() === '1,1', JSON.stringify([config.controllers, config.power]));
    const at = () => g.page.evaluate(() => window.__vb.match().fighters.map((f) => ({ x: f.x, z: f.z, hp: f.hp, meter: f.meter })));
    await g.vb('place', 0, -2.5, 0, 2.5);
    await wait(1000);
    const gap = (f) => Math.hypot(f[1].x - f[0].x, f[1].z - f[0].z);
    // The first stands on the left of the picture and the second on the right, so each walks at the other.
    for (const [key, name] of [['KeyD', 'the first walks right, to the other'], ['ArrowLeft', 'and the second left']]) {
      const before = await at();
      await g.page.keyboard.down(key); await wait(300); await g.page.keyboard.up(key); await wait(300);
      const after = await at();
      const still = key === 'KeyD' ? 1 : 0;
      check(r, name, gap(after) < gap(before) - 0.5 && Math.hypot(after[still].x - before[still].x, after[still].z - before[still].z) < 0.2, `${gap(before).toFixed(1)} m then ${gap(after).toFixed(1)} m`);
    }
    await g.vb('place', 0, -2, 0, 2); await wait(900);
    await both('fight');
    for (const [key, by] of [['KeyF', 0], ['KeyJ', 1]]) {
      await g.vb('place', 0, -0.6, 0, 0.6); await wait(400);
      const before = await at();
      await press(key); await wait(500);
      const after = await at();
      check(r, `player ${by + 1} hits`, after[1 - by].hp < before[1 - by].hp && after[by].hp === before[by].hp, `${before[1 - by].hp} then ${after[1 - by].hp}`);
    }
    await g.vb('place', 0, -0.7, 0, 0.7);
    await g.vb('fillMeter', 1);
    await wait(600);
    const hp = (await at())[0].hp;
    await g.page.keyboard.down('KeyM');
    await g.until('the ultimate window', () => window.__vb.match().phase === 'ultWindow', 3000);
    await wait(250);
    const owner = await g.page.evaluate(() => window.__vb.match().ult?.owner);
    check(r, 'the window is the second player\'s', owner === 1 && /Player 2: make the sign and shout/.test(await text('.vb-ult-who') ?? ''), `${owner}, ${await text('.vb-ult-who')}`);
    await g.shot(`friend-window-${height}`);
    await g.until('the cinematic', () => window.__vb.match().phase === 'ultCinematic', 6000);
    await g.page.keyboard.up('KeyM');
    await g.until('the fight again', () => window.__vb.match().phase === 'fight', 8000);
    check(r, 'the held key gives the weaker version', hp - (await at())[0].hp === 220, `${hp - (await at())[0].hp}`);
    await press('Escape');
    await g.until('pause', () => window.__vb.screen() === 'pause', 3000);
    check(r, 'the pause shows the keys of both', /Player 1.*Player 2/.test(await text('.vb-pause .vb-controls thead') ?? ''), await text('.vb-pause .vb-controls thead'));
    await wait(300); await g.shot(`friend-pause-${height}`);
    const button = async (name) => { await g.page.getByRole('button', { name, exact: true }).focus(); await press('Enter'); };
    await button('Moves');
    check(r, 'the moves name the buttons of both', /Player 1, keyboard, left half.*Player 2, keyboard, right half/.test(await text('.vb-moves-whose') ?? ''), await text('.vb-moves-whose'));
    await both('moves');
    await button('Everybody');
    const roll = await g.page.evaluate(() => [...document.querySelectorAll('.vb-basic')].find((e) => e.querySelector('h3').textContent === 'Roll').querySelector('.vb-move-steps').getAttribute('aria-label'));
    check(r, 'and the directions as both see them', /^guard and left or right/.test(roll), roll);
    await both('everybody');
    await press('Escape');
    check(r, 'and lead back to the pause', (await screen()) === 'pause', await screen());
    await button('Change controls');
    check(r, 'the controls can be changed from the pause', (await screen()) === 'seats', await screen());
    await press('Enter');
    check(r, 'and lead back to it', (await screen()) === 'pause', await screen());
    await button('Resume');
    await g.until('the fight again', inFight, 3000);
    await g.page.evaluate(() => { const m = window.__vb.match(); m.wins[1] = m.config.roundsToWin - 1; m.fighters[0].hp = 0; });
    await g.until('results', () => window.__vb.screen() === 'results', 20000);
    await wait(600);
    check(r, 'the results name the second player', (await text('.vb-verdict')) === 'Player 2 wins', await text('.vb-verdict'));
    await both('results');
    await press('Enter');
    await g.until('a rematch', inFight, 30000);
    const again = await g.page.evaluate(() => window.__vb.match().config);
    check(r, 'again keeps the fighters and two people', again.controllers.join() === 'human,human' && again.fighters.join() === config.fighters.join(), again.fighters.join(' '));
    await g.vb('place', 0, -0.6, 0, 0.6); await wait(400);
    const before = (await at())[0].hp;
    await press('KeyJ'); await wait(500);
    check(r, 'and the seats', (await at())[0].hp < before);
    await g.page.evaluate(() => { const m = window.__vb.match(); m.wins[1] = m.config.roundsToWin - 1; m.fighters[0].hp = 0; });
    await g.until('results', () => window.__vb.screen() === 'results', 20000);
    await wait(600);
    await button('Change fighter');
    await press('Escape');
    check(r, 'back from the fighters are the seats', (await screen()) === 'seats', await screen());
    await press('Enter');
    check(r, 'and on from there the fighters, not the old pause', (await screen()) === 'select', await screen());
    return { r, g };
  },
  async pause() {
    const r = []; const g = await quickFight('juno', { refuse: true });
    const tick = () => g.page.evaluate(() => window.__vb.match().tick);
    await g.page.keyboard.press('Escape'); await g.until('pause', () => window.__vb.screen() === 'pause', 2000);
    const a = await tick(); await wait(500); const b = await tick(); check(r, 'pause stops the fight', b - a <= 1, `${b - a} ticks`);
    await g.shot('pause');
    await visit(g, r, 'Settings', 'settings', 'pause');
    await visit(g, r, 'Moves', 'moves', 'pause');
    check(r, 'and none of that moves the fight', (await tick()) === b, `${(await tick()) - b} ticks`);
    await g.page.getByRole('button', { name: 'Resume', exact: true }).focus();
    await g.page.keyboard.press('Enter'); await g.until('the fight again', inFight, 2000);
    const c = await tick(); await wait(500); check(r, 'resume runs again', (await tick()) - c > 20);
    check(r, 'the confirm key did not leak into the fight', !((await g.vb('counts')).jump > 0));
    await g.page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await wait(200); const e = await tick(); await wait(400); check(r, 'a hidden tab pauses', (await tick()) - e <= 1 && (await g.vb('screen')) === 'pause');
    return { r, g };
  },
};

const wanted = process.argv.slice(2);
let failed = 0;
for (const [name, run] of Object.entries(CASES)) {
  if (wanted.length && !wanted.includes(name)) continue;
  const t = Date.now();
  try {
    const { r, g } = await run();
    await g.browser.close();
    for (const p of new Set(g.problems)) check(r, 'no errors', false, p);
    const bad = r.filter((x) => !x.ok).length; failed += bad;
    console.log(`${bad ? 'FAIL' : 'PASS'} ${name} (${((Date.now() - t) / 1000).toFixed(0)} s)`);
    for (const x of r) console.log(`    ${x.ok ? 'ok ' : 'BAD'} ${x.name}${x.detail ? `: ${x.detail}` : ''}`);
  } catch (e) {
    failed += 1; console.log(`FAIL ${name} (${((Date.now() - t) / 1000).toFixed(0)} s): ${e.message.split('\n')[0].slice(0, 240)}`);
    await closeAll();
  }
}
process.exit(failed ? 1 : 0);
