// Plays the game with a fake camera and mic, over a minute of reading and then a fight, and lists every request the page and its workers try to make.
// The hand library's usage reports go out 60 s after it loads, so a shorter run proves nothing.
// Usage: node tests/e2e/quiet.mjs [seconds=75]   Needs the server and ffmpeg. env BASE.
// Two locks keep the reports in: a guard inside the hand worker, and a policy that the server sends with every file. To try them one at a time:
//   WORKER=file   serves that hand worker without the server's policy; POLICY=1 puts the policy back.
//   FAST=1        makes the worker's minute-long timers 12 times shorter, so 25 seconds are enough (only with WORKER).
import { readFileSync } from 'node:fs';
import { launch } from '../helpers/browser.mjs';
import { buildFeeds, feedFlags } from '../helpers/fake-feeds.mjs';

const seconds = Number(process.argv[2] ?? 75), base = process.env.BASE ?? 'http://localhost:5173';
await buildFeeds();
const browser = await launch(feedFlags('one.mjpeg', 'decoy-a.wav'));
const page = await (await browser.newContext()).newPage();
const outside = new Map(), problems = new Set(); let inside = 0;
const own = (u) => u.startsWith(base) || u.startsWith(base.replace(/^http/, 'ws')) || /^(blob|data):/.test(u);
page.on('request', (r) => { if (own(r.url())) inside++; else { const k = `${r.method()} ${new URL(r.url()).origin}${new URL(r.url()).pathname}`; outside.set(k, (outside.get(k) ?? 0) + 1); } });
page.on('response', (r) => { if (r.status() >= 400) problems.add(`${r.status()}: ${r.url()}`); });
page.on('pageerror', (e) => problems.add(`page error: ${e.message.slice(0, 200)}`));
page.on('console', (m) => { if (m.type() === 'error') problems.add(`console: ${m.text().slice(0, 200)}`); });
if (process.env.WORKER) {
  const hurry = "for (const name of ['setTimeout', 'setInterval']) { const real = self[name].bind(self); self[name] = (run, ms, ...rest) => real(run, ms >= 30000 ? ms / 12 : ms, ...rest); }\n";
  const body = (process.env.FAST ? hurry : '') + readFileSync(process.env.WORKER, 'utf8');
  const policy = (await fetch(`${base}/workers/hand-worker.js`)).headers.get('content-security-policy');
  const headers = process.env.POLICY ? { 'content-security-policy': policy } : {};
  await page.context().route('**/workers/hand-worker.js', (route) => route.fulfill({ contentType: 'text/javascript', headers, body }));
}
await page.addInitScript(() => {
  window.__hands = 0;
  const { Worker } = window;
  window.Worker = class extends Worker { constructor(url, options) { super(url, options); this.addEventListener('message', ({ data }) => { if (data?.type === 'hands' && data.hands.length) window.__hands += 1; }); } };
});
await page.goto(`${base}/?test=1`);
await page.waitForFunction(() => window.__vb?.ready === true, null, { timeout: 40000 });
await page.getByRole('button', { name: 'Practice your ultimate' }).click();
await page.getByRole('button', { name: 'Turn on camera and mic' }).click();
await page.waitForFunction(() => { const d = window.__vb.devices(); return d.camera === 'ready' && d.mic === 'ready'; }, null, { timeout: 40000 });
const start = Date.now(), heard = new Set(); let readings = 0, last = 0;
while (Date.now() - start < seconds * 1000) {
  await page.waitForTimeout(5000);
  const now = await page.evaluate(() => ({ hands: window.__hands, heard: window.__vb.reading().heard }));
  if (now.hands > last) readings++;
  last = now.hands; if (now.heard) heard.add(now.heard);
}
await page.evaluate(() => { window.__vb.start({ player: 'juno', cpu: 'tamsin', difficulty: 'normal' }); window.__vb.autoplay(true); });
await page.waitForFunction(() => window.__vb.match()?.phase === 'fight', null, { timeout: 20000 });
await page.waitForTimeout(8000);
const state = await page.evaluate(() => window.__vb.devices());
await browser.close();
const ok = outside.size === 0 && readings > 0 && heard.size > 0 && state.camera === 'ready' && state.mic === 'ready';
console.log(`${ok ? 'PASS' : 'FAIL'} quiet for ${seconds} s and a fight: ${inside} requests to this laptop, ${[...outside.values()].reduce((a, b) => a + b, 0)} to other places, hands seen in ${readings} of ${Math.floor(seconds / 5)} looks, ${heard.size} different things heard, camera ${state.camera}, mic ${state.mic}`);
for (const [u, n] of outside) console.log(`    TRIED TO LEAVE: ${u} (${n}x)`);
for (const p of problems) console.log(`    ${p}`);
process.exit(ok ? 0 : 1);
