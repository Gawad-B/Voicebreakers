// Breaks things on purpose in a real browser and checks that the player is told, and can go on.
// Usage: node tests/e2e/failures.mjs [case ...]   Cases: graphics, gone, crash, readers, cpu, cpulost, handlost, missed, none, refused, closed, pad, pad2.
// Needs the server and ffmpeg. env BASE; WORKER=file tries another hand worker in the cases cpu, cpulost, handlost and missed.
import { mkdirSync, readFileSync } from 'node:fs';
import { closeAll, launch } from '../helpers/browser.mjs';
import { buildFeeds, feedFlags, refuseDevices } from '../helpers/fake-feeds.mjs';

const base = process.env.BASE ?? 'http://localhost:5173';
mkdirSync('downloads/shots', { recursive: true });
await buildFeeds();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (list, name, ok, detail = '') => { list.push({ name, ok: !!ok, detail }); };

/** `expected` names console errors that breaking things is bound to cause. */
async function open({ feed, before, expected = /$^/ } = {}) {
  const browser = await launch(feed ? feedFlags(...feed) : ['--autoplay-policy=no-user-gesture-required']);
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message.slice(0, 220)}`));
  page.on('console', (m) => { if (m.type() === 'error' && !expected.test(m.text())) problems.push(`console: ${m.text().slice(0, 220)}`); });
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(base) && !/^(blob|data):/.test(u)) problems.push(`left the laptop: ${u.slice(0, 120)}`); });
  // Keeps hold of what the game makes, so that a test can break it.
  await page.addInitScript(() => {
    const made = (window.__made = { workers: [], contexts: [], asked: 0, hands: 0 });
    const { Worker, AudioContext } = window;
    window.Worker = class extends Worker { constructor(url, options) { super(url, options); made.workers.push({ url: String(url), worker: this }); this.addEventListener('message', ({ data }) => { if (data?.type === 'hands' && data.hands.length) made.hands += 1; }); } };
    window.AudioContext = class extends AudioContext { constructor(options) { super(options); made.contexts.push(this); } };
  });
  if (before) await before(page);
  await page.goto(`${base}/?test=1`);
  await page.waitForFunction(() => window.__vb?.ready === true, null, { timeout: 40000 });
  const until = async (what, test, timeout = 15000, arg) => {
    const start = Date.now();
    while (Date.now() - start < timeout) { if (await page.evaluate(test, arg)) return Date.now() - start; await wait(50); }
    throw new Error(`timed out waiting for ${what}`);
  };
  const visible = (selector) => page.evaluate((s) => [...document.querySelectorAll(s)].find((el) => el.offsetParent !== null)?.textContent ?? null, selector);
  return { browser, page, problems, until, visible, devices: () => page.evaluate(() => ({ ...window.__vb.devices() })), shot: (name) => page.screenshot({ path: `downloads/shots/fail-${name}.png` }) };
}

/** Different colours in a small copy of the screen: a lost picture is one flat colour. */
async function colours(g) {
  const png = (await g.page.screenshot()).toString('base64');
  return g.page.evaluate(async (data) => {
    const image = new Image(); image.src = `data:image/png;base64,${data}`; await image.decode();
    const c = document.createElement('canvas'); c.width = 96; c.height = 54;
    const x = c.getContext('2d'); x.drawImage(image, 0, 0, 96, 54);
    const d = x.getImageData(0, 0, 96, 54).data, seen = new Set();
    for (let i = 0; i < d.length; i += 4) seen.add(`${d[i] >> 4},${d[i + 1] >> 4},${d[i + 2] >> 4}`);
    return seen.size;
  }, png);
}

const fighting = () => window.__vb.screen() === 'fight' && window.__vb.match()?.phase === 'fight';
async function fight(options) {
  const g = await open({ before: (page) => refuseDevices(page), ...options });
  await g.page.evaluate(() => window.__vb.start({ player: 'tamsin', cpu: 'juno', difficulty: 'normal' }));
  await g.until('a running fight', fighting, 20000);
  await g.page.evaluate(() => window.__vb.holdCpu(true));
  return g;
}
const lose = () => { window.__lose = document.querySelector('#view').getContext('webgl2').getExtension('WEBGL_lose_context'); window.__lose.loseContext(); };

/** Practice with both devices on. The sound is not the move's name, so listening goes on for the whole test. */
async function practice(options) {
  const g = await open({ feed: ['one.mjpeg', 'decoy-a.wav'], ...options });
  await g.page.getByRole('button', { name: 'Practice your ultimate' }).click();
  await g.page.getByRole('button', { name: 'Turn on camera and mic' }).click();
  return g;
}
const ready = () => { const d = window.__vb.devices(); return d.camera === 'ready' && d.mic === 'ready'; };

/** Serves the hand worker with one line changed, so that it goes wrong in a chosen way. */
function brokenWorker(spot, broken) {
  const source = readFileSync(process.env.WORKER ?? 'public/workers/hand-worker.js', 'utf8');
  if (source.split(spot).length !== 2) throw new Error('the hand worker has changed: this case no longer breaks it');
  const body = source.replace(spot, () => broken(spot));
  return (page) => page.route('**/workers/hand-worker.js', (route) => route.fulfill({ contentType: 'text/javascript', body }));
}

/** Practice with a hand worker whose GPU try goes wrong: `spot` is a line of it, `broken` makes that line fail. */
async function withoutGpu(spot, broken) {
  const serve = brokenWorker(spot, broken), warnings = [];
  // The library announces its CPU engine through console.error.
  const r = [], g = await practice({ expected: /^INFO: Created TensorFlow Lite XNNPACK/, before: async (page) => {
    page.on('console', (m) => { if (m.type() === 'warning') warnings.push(m.text()); });
    await serve(page);
  } });
  await g.until('the camera', () => ['ready', 'failed'].includes(window.__vb.devices().camera), 40000);
  const d = await g.devices();
  check(r, 'the GPU try really failed', warnings.some((w) => w.includes('GPU hand tracking failed')), warnings.join(' | ').slice(0, 200));
  check(r, 'the hands are read on the CPU instead', d.camera === 'ready', JSON.stringify(d));
  if (d.camera === 'ready') await g.until('the sign', () => window.__vb.reading().sign, 10000).then(() => check(r, 'and the sign is read', true), () => check(r, 'and the sign is read', false));
  return { r, g };
}

const CASES = {
  async graphics() {
    const r = [], g = await fight({ expected: /WebGL|THREE/ });
    // Somewhere else than the tower, which stands anyway.
    await g.page.evaluate(() => window.__vb.start({ player: 'tamsin', cpu: 'juno', difficulty: 'normal', options: { clock: true, rounds: 3, place: 'harbour' } }));
    await g.until('a running fight in the harbour', () => window.__vb.arena() === 'harbour' && window.__vb.screen() === 'fight' && window.__vb.match()?.phase === 'fight', 30000);
    await g.page.evaluate(() => window.__vb.holdCpu(true));
    await wait(700);
    const before = await colours(g);
    await g.page.evaluate(lose);
    await g.until('the pause', () => window.__vb.screen() === 'pause', 2000);
    check(r, 'the player is told', /graphics stopped/i.test(await g.visible('.vb-notice') ?? ''), await g.visible('.vb-notice'));
    await g.shot('graphics-lost');
    const tick = await g.page.evaluate(() => window.__vb.match().tick);
    await g.page.keyboard.press('Enter'); await wait(1500);
    check(r, 'nothing moves meanwhile', await g.page.evaluate((t) => window.__vb.screen() === 'pause' && window.__vb.match().tick === t, tick));
    // How long it takes depends on the machine: the notice stays until all has been drawn, and too early a press does nothing.
    const back = Date.now();
    await g.page.evaluate(() => window.__lose.restoreContext());
    await g.page.keyboard.press('Enter');
    let gone = false;
    while (!gone && Date.now() - back < 8000) { await wait(50); gone = (await g.visible('.vb-notice')) === null; }
    check(r, 'the message goes away', gone, `after ${Date.now() - back} ms`);
    check(r, 'and the fight has waited for it', await g.page.evaluate((t) => window.__vb.screen() === 'pause' && window.__vb.match().tick === t, tick));
    await g.page.keyboard.press('Enter');
    await g.until('the fight again', () => window.__vb.screen() === 'fight', 3000);
    await wait(700); await g.shot('graphics-back');
    const after = await colours(g);
    check(r, 'and the arena is still the harbour', await g.page.evaluate(() => window.__vb.arena() === 'harbour'));
    check(r, 'the picture is whole again', after > before * 0.7, `${before} colours before, ${after} after`);
    check(r, 'the fight runs on', await g.page.evaluate((t) => window.__vb.match().tick > t, tick));
    return { r, g };
  },
  async gone() {
    const r = [], g = await fight({ expected: /WebGL|THREE/ });
    const t = Date.now(); await g.page.evaluate(lose);
    await g.until('the error screen', () => window.__vb.screen() === 'error', 9000);
    check(r, 'the error screen comes after about 5 s', Date.now() - t > 4000 && Date.now() - t < 8000, `${Date.now() - t} ms`);
    check(r, 'it says why', /did not come back/.test(await g.visible('.vb-error') ?? ''), await g.visible('.vb-error'));
    await g.shot('graphics-gone');
    await g.page.getByRole('button', { name: 'Reload' }).click();
    await g.page.waitForFunction(() => window.__vb?.ready === true, null, { timeout: 40000 });
    check(r, 'Reload brings the game back', await g.page.evaluate(() => window.__vb.screen() === 'title'));
    return { r, g };
  },
  async crash() {
    const r = [], g = await fight({ expected: /broken on purpose/ });
    await g.page.evaluate(() => Object.defineProperty(window.__vb.match(), 'phase', { get() { throw new Error('broken on purpose'); } }));
    await g.until('the error screen', () => window.__vb.screen() === 'error', 3000);
    check(r, 'it says so', /had to stop/.test(await g.visible('.vb-error') ?? ''), await g.visible('.vb-error'));
    const d = await g.devices();
    check(r, 'camera and mic are off', d.camera === 'off' && d.mic === 'off', JSON.stringify(d));
    await g.shot('crash');
    return { r, g };
  },
  async readers() {
    const r = [], g = await practice();
    await g.until('camera and mic', ready, 40000);
    const count = (part) => g.page.evaluate((p) => window.__made.workers.filter((w) => w.url.includes(p)).length, part);
    const retry = (name) => g.page.getByRole('button', { name: `Retry the ${name}` }).click();
    const status = (kind, value) => g.until(`${kind} ${value}`, ([k, v]) => window.__vb.devices()[k] === v, 15000, [kind, value]);
    // The page draws a new state one frame after it is reached.
    const row = async () => { await wait(200); return g.visible('.vb-devices'); };

    await g.page.evaluate(() => window.__made.workers.find((w) => w.url.includes('hand-worker')).worker.terminate());
    const hand = await status('camera', 'failed');
    check(r, 'a dead hand reader is noticed in about 4 s', hand > 3000 && hand < 7000, `${hand} ms`);
    check(r, 'and shown', /Not working/.test(await row() ?? ''), await row());
    await g.shot('hand-dead');
    const buttons = () => g.page.evaluate(() => [...document.querySelectorAll('.vb-practice button')].filter((b) => b.textContent === 'Retry' && b.offsetParent !== null).length);
    await g.page.getByRole('button', { name: 'Retry the camera' }).focus(); await g.page.keyboard.press('Enter');
    await g.until('the start of loading', () => ['asking', 'loading'].includes(window.__vb.devices().camera), 3000); await wait(100);
    check(r, 'Retry goes away while something loads', (await g.devices()).camera !== 'ready' && (await buttons()) === 0, `${await buttons()} shown, ${JSON.stringify(await g.devices())}`);
    const note = () => g.visible('.vb-ult-camera-note');
    check(r, 'and nothing points to it', !/Retry/.test(await note() ?? ''), await note());
    check(r, 'and the keyboard focus stays on a button', await g.page.evaluate(() => { const b = document.activeElement; return b?.tagName === 'BUTTON' && b.offsetParent !== null && !!b.closest('.vb-practice'); }), await g.page.evaluate(() => document.activeElement?.textContent.slice(0, 40)));
    await status('camera', 'ready');
    check(r, 'Retry starts a new one', (await count('hand-worker')) === 2);
    await g.until('the sign', () => window.__vb.reading().sign, 6000);
    check(r, 'and it reads the sign', true);

    await g.page.evaluate(() => window.__made.workers.findLast((w) => w.url.startsWith('blob:')).worker.terminate());
    const voice = await status('mic', 'failed');
    check(r, 'a dead voice reader is noticed in about 4 s', voice > 3000 && voice < 7000, `${voice} ms`);
    await retry('mic'); await status('mic', 'ready');
    const voices = await g.page.evaluate(() => window.__made.workers.filter((w) => w.url.startsWith('blob:')).map((w) => w.url.slice(0, 40)));
    check(r, 'Retry starts a new one', voices.length === 2, `${voices.length}: ${voices.join(', ')}`);

    const hands = await count('hand-worker');
    await g.page.evaluate(() => { const [t] = document.querySelector('video').srcObject.getVideoTracks(); t.stop(); t.dispatchEvent(new Event('ended')); });
    await status('camera', 'off');
    check(r, 'an unplugged camera is shown as not found', /Not found/.test(await row() ?? ''), await row());
    await retry('camera'); await status('camera', 'ready');
    check(r, 'plugged in again it works without a new reader', (await count('hand-worker')) === hands);

    // Chromium says "mute" when a camera is on but sends nothing.
    await g.page.evaluate(() => { [window.__track] = document.querySelector('video').srcObject.getVideoTracks(); window.__track.dispatchEvent(new Event('mute')); });
    const frozen = await status('camera', 'failed');
    check(r, 'a camera without pictures is noticed in about 4 s', frozen > 3000 && frozen < 7000, `${frozen} ms`);
    check(r, 'and switched off', await g.page.evaluate(() => window.__track.readyState === 'ended'));
    await retry('camera'); await status('camera', 'ready');
    check(r, 'Retry brings it back without a new reader', (await count('hand-worker')) === hands);
    await g.page.evaluate(() => { const [t] = document.querySelector('video').srcObject.getVideoTracks(); t.dispatchEvent(new Event('mute')); setTimeout(() => t.dispatchEvent(new Event('unmute')), 2000); });
    await wait(5500);
    check(r, 'a short gap changes nothing', (await g.devices()).camera === 'ready');

    await g.page.evaluate(() => window.__made.contexts.findLast((c) => c.sampleRate === 16000 && c.state === 'running').suspend());
    const silent = await status('mic', 'failed');
    check(r, 'a mic that sends nothing is noticed in about 4 s', silent > 3000 && silent < 7000, `${silent} ms`);
    await retry('mic'); await status('mic', 'ready');
    await wait(6000);
    const d = await g.devices();
    check(r, 'after all that both still work', d.camera === 'ready' && d.mic === 'ready', JSON.stringify(d));
    await g.until('something heard', () => window.__vb.reading().heard.length > 0, 8000).then(() => check(r, 'and it hears words again', true), () => check(r, 'and it hears words again', false));
    await g.shot('readers-back');
    return { r, g };
  },
  // The first try, on the GPU, gets as far as it can and then fails.
  cpu: () => withoutGpu("await load(HandLandmarker, fileset, 'GPU');", (line) => `${line} throw new Error('no GPU');`),
  // The graphics go away while the hand reader is still loading.
  cpulost: () => withoutGpu("if (canvas.getContext('webgl2')", (line) => `if (delegate === 'GPU') canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext();\n  ${line}`),
  // The graphics go away while the hand reader is at work. It would go on answering, without ever finding a hand.
  async handlost() {
    let lost = 0;
    const serve = brokenWorker("canvas.addEventListener('webglcontextlost'", (line) => `setTimeout(() => { console.log('taken away on purpose'); canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(); }, 8000);\n  ${line}`);
    const r = [], g = await practice({ expected: /WebGL|GL_|gl_|context/i, before: async (page) => { page.on('console', (m) => { if (m.text() === 'taken away on purpose') lost = Date.now(); }); await serve(page); } });
    const hands = () => g.page.evaluate(() => window.__made.hands);
    await g.until('camera and mic', ready, 40000);
    await g.until('hands', () => window.__made.hands > 5, 7000);
    await g.until('the notice', () => window.__vb.devices().camera === 'failed', 15000).catch(() => {});
    const late = Date.now() - lost, d = await g.devices();
    check(r, 'lost graphics are noticed at once', lost > 0 && d.camera === 'failed' && late < 1500, `${late} ms, ${JSON.stringify(d)}`);
    if (d.camera !== 'failed') return { r, g };
    await g.page.getByRole('button', { name: 'Retry the camera' }).click();
    await g.until('the camera', () => window.__vb.devices().camera === 'ready', 15000);
    const before = await hands(); await wait(3000);
    check(r, 'Retry brings the reader back', (await hands()) > before + 5, `${(await hands()) - before} readings with hands in 3 s`);
    return { r, g };
  },
  // Every third picture cannot be read. That is no reason to give up on the reader.
  async missed() {
    const r = [], g = await practice({ before: brokenWorker("postMessage({ type: 'hands', hands: read(bitmap), aspect, session });", (line) => `self.nth = (self.nth ?? 0) + 1;\n    if (self.nth % 3 === 0) throw new Error('unreadable on purpose');\n    ${line}`) });
    await g.until('camera and mic', ready, 40000);
    await wait(9000);
    const before = await g.page.evaluate(() => window.__made.hands); await wait(2000);
    const more = (await g.page.evaluate(() => window.__made.hands)) - before, d = await g.devices();
    check(r, 'the reader stays in use', d.camera === 'ready' && more > 5, `${more} readings with hands in 2 s, ${JSON.stringify(d)}`);
    return { r, g };
  },
  async none() {
    const r = [], g = await practice({ feed: undefined, before: (page) => refuseDevices(page, 'NotFoundError') });
    // Hidden text would count as well: the plate is away while the devices wait for the rest of the loading.
    await g.until('the message', () => {
      const gate = document.querySelector('.vb-gate');
      return gate?.offsetParent && /No camera or mic was found/.test(gate.innerText);
    }, 15000);
    check(r, 'Practice says that there is none', true);
    await g.shot('no-devices');
    await g.page.evaluate(() => window.__vb.start({ player: 'tamsin', cpu: 'juno', difficulty: 'normal' }));
    await g.until('a running fight', fighting, 20000);
    await g.page.evaluate(() => { window.__vb.holdCpu(true); window.__vb.fillMeter(0); }); await wait(200);
    await g.page.keyboard.press('KeyU');
    await g.until('the window', () => window.__vb.match().phase === 'ultWindow', 3000); await wait(400);
    const said = [await g.visible('.vb-ult-camera-note'), await g.visible('.vb-ult-note')];
    check(r, 'and so does the ultimate in a fight', said.every((t) => /was not found\. Hold U/.test(t ?? '')), said.join(' | '));
    await g.shot('no-devices-fight');
    return { r, g };
  },
  // The camera is refused while the voice model still loads: no Retry yet, and no word of one.
  async refused() {
    const r = [], g = await practice({ before: (page) => refuseDevices(page, 'NotAllowedError', 'audio') });
    await g.until('a loading mic', () => { const d = window.__vb.devices(); return d.camera === 'denied' && d.mic === 'loading'; }, 10000); 
    // The note follows with the next frame, and the first ones after the rest of the loading are slow.
    const from = Date.now();
    await g.until('the note', () => [...document.querySelectorAll('.vb-ult-camera-note')].some((e) => e.offsetParent && /blocked/.test(e.textContent)), 1000).catch(() => {});
    const took = Date.now() - from;
    const during = await g.page.evaluate(() => ({ mic: window.__vb.devices().mic, note: document.querySelector('.vb-practice') && [...document.querySelectorAll('.vb-ult-camera-note')].find((e) => e.offsetParent !== null)?.textContent }));
    check(r, 'while the mic loads it only says why', during.mic === 'loading' && during.note === 'The camera is blocked.', `${JSON.stringify(during)} after ${took} ms`);
    await g.until('the mic', () => window.__vb.devices().mic === 'ready', 40000); await wait(200);
    const after = await g.visible('.vb-ult-camera-note');
    check(r, 'and then points to Retry, which is there', after === 'The camera is blocked. Use Retry below.' && await g.page.getByRole('button', { name: 'Retry the camera' }).isVisible(), after);
    return { r, g };
  },
  async closed() {
    // The player closes the browser's question without answering.
    const r = [], g = await open({ before: (page) => page.addInitScript(() => {
      navigator.permissions.query = async () => ({ state: 'prompt' });
      navigator.mediaDevices.getUserMedia = async () => { window.__made.asked += 1; throw new DOMException('Permission dismissed', 'NotAllowedError'); };
    }) });
    // Fight, the single fight, and then one press each for both fighters and Fight.
    await g.page.keyboard.press('Enter'); await wait(400);
    await g.page.keyboard.press('Enter'); await wait(400);
    await g.page.keyboard.press('Enter'); await wait(200); await g.page.keyboard.press('Enter'); await wait(200); await g.page.keyboard.press('Enter');
    await g.until('a running fight', fighting, 20000);
    check(r, 'the browser asks only once', (await g.page.evaluate(() => window.__made.asked)) === 1, `${await g.page.evaluate(() => window.__made.asked)}`);
    const d = await g.devices();
    check(r, 'and the fight starts without them', d.camera === 'denied' && d.mic === 'denied', JSON.stringify(d));
    return { r, g };
  },
  async pad() {
    const r = [], g = await open({ before: (page) => page.addInitScript(() => {
      window.__pad = { mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
      navigator.getGamepads = () => [window.__pad];
    }) });
    check(r, 'there is no sound before a press', await g.page.evaluate(() => window.__made.contexts.length === 0));
    const press = async (button) => {
      await g.page.evaluate((b) => { window.__pad.buttons[b].pressed = true; }, button); await wait(250);
      await g.page.evaluate((b) => { window.__pad.buttons[b].pressed = false; }, button); await wait(400);
    };
    await press(0);
    check(r, 'the press works in the menu', await g.page.evaluate(() => window.__vb.screen() === 'mode'), await g.page.evaluate(() => window.__vb.screen()));
    check(r, 'and starts the sound', await g.page.evaluate(() => window.__made.contexts[0]?.state === 'running'), await g.page.evaluate(() => window.__made.contexts.map((c) => c.state).join(',')));
    await press(0);
    check(r, 'and leads on to the fighters', await g.page.evaluate(() => window.__vb.screen() === 'select'), await g.page.evaluate(() => window.__vb.screen()));
    const panel = () => g.page.getByRole('dialog', { name: 'Battle settings' }).isVisible();
    await press(9);
    check(r, 'Start opens the battle settings', await panel());
    await g.shot('pad-battle-settings');
    await press(9);
    const after = { panel: await panel(), screen: await g.page.evaluate(() => window.__vb.screen()) };
    check(r, 'and closes them', !after.panel && after.screen === 'select', JSON.stringify(after));
    return { r, g };
  },
  /** Two controllers for two people, the second known only from its first press on. One is pulled out in the fight, and then both. */
  async pad2() {
    const r = [], g = await open({ before: async (page) => {
      await refuseDevices(page);
      await page.addInitScript(() => {
        const made = () => ({ mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
        window.__spare = [made(), made()];
        window.__pads = [window.__spare[0], null];
        navigator.getGamepads = () => window.__pads;
      });
    } });
    const press = async (pad, button) => {
      await g.page.evaluate(([p, b]) => { window.__spare[p].buttons[b].pressed = true; }, [pad, button]); await wait(200);
      await g.page.evaluate(([p, b]) => { window.__spare[p].buttons[b].pressed = false; }, [pad, button]); await wait(300);
    };
    const screen = () => g.page.evaluate(() => window.__vb.screen());
    const [A, START, UP, DOWN, RIGHT] = [0, 9, 12, 13, 15];
    const pull = (there, pad = 1) => g.page.evaluate(([t, p]) => { window.__pads[p] = t ? window.__spare[p] : null; }, [there, pad]);
    for (const button of [A, UP, RIGHT, A, DOWN, A]) await press(0, button);
    const seats = () => g.page.evaluate(() => [...document.querySelectorAll('.vb-seat-name')].map((e) => e.textContent).join(' | '));
    check(r, 'one controller goes to the second player', (await screen()) === 'seats' && (await seats()) === 'Keyboard | Controller 1', `${await screen()}, ${await seats()}`);
    await g.page.evaluate(() => { window.__spare[1].buttons[0].pressed = true; }); await pull(true); await wait(300);
    check(r, 'A on a new one only makes it known: one each', (await screen()) === 'seats' && (await seats()) === 'Controller 1 | Controller 2', `${await screen()}, ${await seats()}`);
    check(r, 'and lights the plate that has it', await g.page.evaluate(() => [...document.querySelectorAll('.vb-seat')].map((e) => e.classList.contains('vb-live')).join()) === 'false,true');
    await g.page.evaluate(() => { window.__spare[1].buttons[0].pressed = false; }); await wait(300);
    await press(1, A);
    check(r, 'its next press goes on', (await screen()) === 'select', await screen());
    await press(0, A);
    const focus = () => g.page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '');
    const start = await focus();
    await g.page.evaluate(() => { window.__spare[1].axes[1] = 1; }); await wait(200);
    await g.page.evaluate(() => { window.__spare[1].axes[1] = 0; }); await wait(200);
    const below = await focus();
    check(r, 'the second player steers with their own stick at once', below !== start, `${start}, then ${below}`);
    await press(1, UP);
    for (const pad of [1, 1]) await press(pad, A);
    await g.until('a running fight', fighting, 40000);
    check(r, 'both are people', await g.page.evaluate(() => window.__vb.match().config.controllers.join()) === 'human,human');
    const places = () => g.page.evaluate(() => window.__vb.match().fighters.map((f) => [f.x, f.z]));
    const moved = (a, b, k) => Math.hypot(a[k][0] - b[k][0], a[k][1] - b[k][1]);
    for (const k of [0, 1]) {
      const before = await places();
      await g.page.evaluate((p) => { window.__spare[p].axes[1] = -1; }, k); await wait(350);
      await g.page.evaluate((p) => { window.__spare[p].axes[1] = 0; }, k); await wait(400);
      const after = await places();
      check(r, `controller ${k + 1} moves player ${k + 1} alone`, moved(before, after, k) > 0.5 && moved(before, after, 1 - k) < 0.2, `${moved(before, after, k).toFixed(1)} m and ${moved(before, after, 1 - k).toFixed(1)} m`);
    }
    await press(1, START);
    check(r, 'Start on the second controller pauses', (await screen()) === 'pause', await screen());
    await press(1, START);
    check(r, 'and goes on', (await screen()) === 'fight', await screen());
    await pull(false);
    await g.until('the pause', () => window.__vb.screen() === 'pause', 2000);
    const said = () => g.visible('.vb-missing');
    check(r, 'a lost controller pauses and says whose it is', /Player 2: controller 2 is missing/.test(await said() ?? ''), await said());
    await press(0, START);
    check(r, 'and the fight does not go on without it', (await screen()) === 'pause', await screen());
    await wait(200); await g.shot('pad2-missing');
    await pull(false, 0); await wait(200);
    check(r, 'with both gone it names both', /Player 1: controller 1 and Player 2: controller 2 are missing/.test(await said() ?? ''), await said());
    await g.shot('pad2-both-missing');
    await pull(true, 0); await pull(true);
    await g.until('the fight again', () => window.__vb.screen() === 'fight', 3000);
    check(r, 'it goes on when both are back', true);
    await pull(false);
    await g.until('the pause', () => window.__vb.screen() === 'pause', 2000);
    await press(0, DOWN);
    await press(0, A);
    check(r, 'Change controls leads to the seats', (await screen()) === 'seats' && (await seats()) === 'Controller 1 | Keyboard', `${await screen()}, ${await seats()}`);
    await press(0, A);
    check(r, 'and Next back to the pause', (await screen()) === 'pause' && (await said()) === null, `${await screen()}, ${await said()}`);
    await press(0, START);
    await g.until('the fight again', () => window.__vb.screen() === 'fight', 3000);
    const before = await places();
    await g.page.keyboard.down('KeyW'); await wait(350); await g.page.keyboard.up('KeyW'); await wait(300);
    check(r, 'and the second now plays with the keyboard', moved(before, await places(), 1) > 0.5 && moved(before, await places(), 0) < 0.2);
    return { r, g };
  },
};

const wanted = process.argv.slice(2); let failed = 0;
for (const [name, run] of Object.entries(CASES)) {
  if (wanted.length && !wanted.includes(name)) continue;
  const t = Date.now(); let r, g;
  try { ({ r, g } = await run()); } catch (error) { r = [{ name: 'ran to the end', ok: false, detail: String(error.message ?? error).split('\n')[0] }]; await closeAll(); }
  if (g) { for (const p of new Set(g.problems)) r.push({ name: 'nothing else went wrong', ok: false, detail: p }); await g.browser.close(); }
  const ok = r.every((c) => c.ok); if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} (${((Date.now() - t) / 1000).toFixed(0)} s)`);
  for (const c of r) console.log(`   ${c.ok ? 'ok  ' : 'FAIL'} ${c.name}${c.detail ? `: ${c.detail}` : ''}`);
}
process.exit(failed ? 1 : 0);
