// Films the running game at full speed and tiles the frames.
// Usage: node tests/helpers/film.mjs <name> <player> "<script>" [every ms=50] [columns=6]
// Script: words separated by spaces. "J" taps a key, "J*4/180" taps it 4 times 180 ms apart, "+D" and "-D" hold and release, "500" waits.
//         Set CROP=x,y,w,h (in a 1280x720 picture) to keep only that part.
//         "CPU" lets the computer move, "METER" fills the player's meter, "ULT" fills the computer's, "FILM" starts filming (else from the start).
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { launch } from './browser.mjs';
import { refuseDevices } from './fake-feeds.mjs';

const KEY = { W: 'KeyW', A: 'KeyA', S: 'KeyS', D: 'KeyD', J: 'KeyJ', K: 'KeyK', L: 'KeyL', I: 'KeyI', U: 'KeyU', SPACE: 'Space' };
const [name, player, script, every = '50', columns = '6'] = process.argv.slice(2);
const dir = `downloads/shots/film-${name}`;
mkdirSync(dir, { recursive: true });
const browser = await launch(['--autoplay-policy=no-user-gesture-required']);
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.on('pageerror', (e) => console.log('page error:', e.message));
await refuseDevices(page);
await page.goto(`${process.env.BASE ?? 'http://localhost:5173'}/?test=1`);
await page.waitForFunction(() => window.__vb?.ready, null, { timeout: 30000 });
await page.evaluate((p) => { window.__vb.start({ player: p, cpu: p === 'tamsin' ? 'juno' : 'tamsin', difficulty: 'normal' }); window.__vb.holdCpu(true); }, player);
await page.waitForFunction(() => window.__vb.match()?.phase === 'fight', null, { timeout: 15000 });
await page.waitForTimeout(300);
const cdp = await page.context().newCDPSession(page);
const frames = [];
cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => { frames.push({ t: metadata.timestamp * 1000, data }); cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {}); });
const roll = () => cdp.send('Page.startScreencast', { format: 'jpeg', quality: 75, maxWidth: 1280, maxHeight: 720, everyNthFrame: 1 });
const words = script.toUpperCase().split(/\s+/);
if (!words.includes('FILM')) await roll();
for (const word of words) {
  if (/^\d+$/.test(word)) await page.waitForTimeout(Number(word));
  else if (word === 'FILM') await roll();
  else if (word === 'CPU') await page.evaluate(() => window.__vb.holdCpu(false));
  else if (word === 'METER') await page.evaluate(() => window.__vb.fillMeter(0));
  else if (word === 'ULT') await page.evaluate(() => window.__vb.fillMeter(1));
  else if (word[0] === '+') await page.keyboard.down(KEY[word.slice(1)]);
  else if (word[0] === '-') await page.keyboard.up(KEY[word.slice(1)]);
  else {
    const [, key, times = '1', gap = '150'] = /^(\w+?)(?:\*(\d+))?(?:\/(\d+))?$/.exec(word);
    for (let i = 0; i < Number(times); i++) { await page.keyboard.down(KEY[key]); await page.waitForTimeout(35); await page.keyboard.up(KEY[key]); if (i < Number(times) - 1) await page.waitForTimeout(Math.max(0, Number(gap) - 35)); }
  }
}
await cdp.send('Page.stopScreencast');
await browser.close();
let next = 0, kept = 0;
for (const f of frames) if (f.t >= next) { next = Math.max(next, f.t - Number(every)) + Number(every); writeFileSync(`${dir}/${String(kept++).padStart(3, '0')}.jpg`, Buffer.from(f.data, 'base64')); }
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${dir}/%03d.jpg`, '-vf', `${process.env.CROP ? `crop=${process.env.CROP.split(',').slice(2).concat(process.env.CROP.split(',').slice(0, 2)).join(':')},` : ''}scale=${Math.floor(1920 / Number(columns))}:-2,tile=${columns}x${Math.ceil(kept / Number(columns))}`, '-frames:v', '1', '-update', '1', `downloads/shots/film-${name}.png`]);
rmSync(dir, { recursive: true });
console.log(`film-${name}: ${frames.length} frames, kept ${kept}`);
