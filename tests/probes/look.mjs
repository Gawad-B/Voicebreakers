// Brings about the moments that only a picture can judge, and stops the fighters there.
// Usage: node tests/probes/look.mjs [blade] [block] [round2] [warn] [double]   env BASE, SIZE=1280x720. Pictures: downloads/shots/look-*.png
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { launch } from '../helpers/browser.mjs';
import { refuseDevices } from '../helpers/fake-feeds.mjs';

const [width, height] = (process.env.SIZE ?? '1280x720').split('x').map(Number);
const wanted = process.argv.slice(2);
mkdirSync('downloads/shots', { recursive: true });
const browser = await launch(['--autoplay-policy=no-user-gesture-required']);
const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
page.on('pageerror', (e) => console.log('page error:', e.message));
await refuseDevices(page);
await page.goto(`${process.env.BASE ?? 'http://localhost:5173'}/?test=1`);
await page.waitForFunction(() => window.__vb?.ready, null, { timeout: 40000 });
const shot = (name) => page.screenshot({ path: `downloads/shots/look-${name}.png` });
const start = async (player, difficulty = 'normal') => {
  await page.evaluate(([p, d]) => { window.__vb.start({ player: p, cpu: p === 'tamsin' ? 'juno' : 'tamsin', difficulty: d }); window.__vb.holdCpu(true); }, [player, difficulty]);
  await page.waitForFunction(() => window.__vb.match()?.phase === 'fight', null, { timeout: 15000 });
  await page.waitForTimeout(300);
};
/** Waits for a moment, checked every frame, and holds both fighters still there. */
const freeze = (test, timeout = 15000) => page.waitForFunction((source) => { const m = window.__vb.match(); if (!new Function('m', `return ${source}`)(m)) return false; m.hitStop = 100000; return true; }, test, { timeout, polling: 'raf' });
const thaw = () => page.evaluate(() => { window.__vb.match().hitStop = 0; });
const near = (gap) => page.evaluate((g) => { const [a, b] = window.__vb.match().fighters; a.x = -g / 2; a.z = 0; b.x = g / 2; b.z = 0; }, gap);

const CASES = {
  async blade() {
    await start('tamsin'); await near(3.2); await page.waitForTimeout(400);
    await page.keyboard.press('KeyK');
    await page.waitForFunction(() => { const m = window.__vb.match(); return m.projectiles.length > 0 && m.fighters[0].action !== 'attack'; }, null, { polling: 'raf', timeout: 5000 });
    await page.keyboard.press('KeyJ');
    await freeze(`m.fighters[0].action === 'attack' && m.fighters[0].move === 'light1' && m.fighters[0].actionTick >= 8`, 3000);
    await page.waitForTimeout(120); await shot('blade-attack');
    console.log(`blade: the thrown blade is ${await page.evaluate(() => window.__vb.match().projectiles.length ? 'still flying' : 'back already')} while she swings`);
    await thaw();
  },
  async block() {
    const rows = [];
    for (const player of ['tamsin', 'juno']) {
      await start(player, 'hard'); await near(3);
      await page.evaluate(() => { const [a, b] = window.__vb.match().fighters; a.facing = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI; window.__vb.holdCpu(false); });
      await page.keyboard.down('KeyI');
      let seen = await page.evaluate(() => window.__vb.counts().guarded ?? 0);
      for (let i = 0; i < 5; i++) {
        const got = await page.waitForFunction((n) => (window.__vb.counts().guarded ?? 0) > n, seen, { polling: 'raf', timeout: 12000 }).then(() => true, () => false);
        if (!got) break;
        const angle = await page.evaluate(() => { const m = window.__vb.match(), [a, b] = m.fighters; const d = Math.atan2(b.x - a.x, b.z - a.z) - a.facing; m.fighters[0].guardStamina = 100; m.fighters[0].hp = m.fighters[0].maxHp; return Math.round(Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 57.3); });
        rows.push(`${player} ${angle}°`);
        if (i === 0) { await page.evaluate(() => { window.__vb.match().hitStop = 100000; }); await page.waitForTimeout(80); await shot(`block-${player}`); await thaw(); }
        seen = await page.evaluate(() => window.__vb.counts().guarded ?? 0);
      }
      await page.keyboard.up('KeyI');
    }
    console.log(`block: angle between the guard and the foe at each block: ${rows.join(', ')}`);
  },
  async round2() {
    const dir = 'downloads/shots/look-round2'; mkdirSync(dir, { recursive: true });
    await start('tamsin');
    // Leaves the fighters far from their starting places, where the old camera angle would show.
    await page.evaluate(() => { const [a, b] = window.__vb.match().fighters; a.x = 9; a.z = -9; b.x = 9; b.z = -6; });
    await page.waitForTimeout(900);
    const cdp = await page.context().newCDPSession(page), frames = [];
    cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => { frames.push({ t: metadata.timestamp * 1000, data }); cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {}); });
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 70, maxWidth: 640, maxHeight: 360, everyNthFrame: 1 });
    await page.waitForTimeout(300);
    await page.evaluate(() => { window.__vb.match().fighters[1].hp = 0; });
    await page.waitForFunction(() => (window.__vb.counts().roundLost ?? 0) > 0, null, { polling: 'raf', timeout: 15000 });
    const changed = Date.now(); await page.waitForTimeout(700);
    await cdp.send('Page.stopScreencast');
    const picked = frames.filter((f) => f.t >= changed - 200).slice(0, 24);
    picked.forEach((f, i) => writeFileSync(`${dir}/${String(i).padStart(2, '0')}.jpg`, Buffer.from(f.data, 'base64')));
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${dir}/%02d.jpg`, '-vf', `scale=320:-2,tile=6x${Math.ceil(picked.length / 6)}:padding=3`, '-frames:v', '1', '-update', '1', 'downloads/shots/look-round2.png']);
    rmSync(dir, { recursive: true });
    console.log(`round2: ${picked.length} frames around the change of round`);
  },
  /** Both out of health on one tick: called, and the fight goes on under the same round number. */
  async double() {
    await start('tamsin'); await near(2.4); await page.waitForTimeout(400);
    await page.evaluate(() => { for (const f of window.__vb.match().fighters) f.hp = 0; });
    await page.waitForFunction(() => (window.__vb.counts().roundLost ?? 0) > 0, null, { polling: 'raf', timeout: 3000 });
    await page.waitForTimeout(450); await shot('double-down');
    await page.waitForFunction(() => window.__vb.match().fighters.every((f) => f.action === 'idle'), null, { polling: 'raf', timeout: 15000 });
    const m = await page.evaluate(() => { const x = window.__vb.match(); return { round: x.round, wins: x.wins, hp: x.fighters.map((f) => f.hp), drawn: window.__vb.drawn(), lost: window.__vb.counts().roundLost }; });
    console.log(`double: after a double knockout ${JSON.stringify(m)}`);
  },
  async warn() {
    for (const cpu of ['juno', 'tamsin']) {
      await start(cpu === 'juno' ? 'tamsin' : 'juno'); await near(4); await page.waitForTimeout(500);
      await page.evaluate(() => { window.__vb.holdCpu(false); window.__vb.fillMeter(1); });
      await page.waitForFunction(() => window.__vb.match().phase === 'ultOpener', null, { polling: 'raf', timeout: 20000 });
      await page.waitForTimeout(150); await shot(`warn-${cpu}-${width}`);
      const box = await page.evaluate(() => { const el = document.querySelector('.vb-warn'); if (!el) return null; const r = el.getBoundingClientRect(); return { top: +(r.top / innerHeight * 100).toFixed(1), bottom: +(r.bottom / innerHeight * 100).toFixed(1), text: el.textContent }; });
      console.log(`warn: against ${cpu} at ${width}x${height}: ${JSON.stringify(box)} (percent of the height)`);
      await page.waitForFunction(() => window.__vb.match().phase !== 'ultOpener', null, { timeout: 8000 });
    }
  },
};
let failed = 0;
for (const [name, run] of Object.entries(CASES)) if (!wanted.length || wanted.includes(name)) await run().catch((e) => { failed += 1; console.log(`${name}: FAILED ${String(e.message).split('\n')[0]}`); });
await browser.close();
process.exit(failed ? 1 : 0);
