// Runs the sign and shout reader in a real browser against a fake camera and mic.
// Usage: node tests/e2e/recognizer.mjs [case ...]   Needs the dev server and ffmpeg.
import { launch } from '../helpers/browser.mjs';
import { buildFeeds, feedFlags, refuseDevices } from '../helpers/fake-feeds.mjs';

const base = process.env.BASE ?? 'http://localhost:5173';
const CASES = {
  tamsin: { fighter: 'tamsin', video: 'one.mjpeg', audio: 'tamsin-a.wav', sign: true, shout: true, seconds: 12 },
  juno: { fighter: 'juno', video: 'fist.mjpeg', audio: 'juno-a.wav', sign: true, shout: true, seconds: 12 },
  wrong: { fighter: 'tamsin', video: 'fist.mjpeg', audio: 'juno-a.wav', sign: false, shout: false, seconds: 9 },
  decoy: { fighter: 'juno', video: 'one.mjpeg', audio: 'decoy-a.wav', sign: false, shout: false, seconds: 9 },
  refused: { fighter: 'tamsin', refuse: 'NotAllowedError', sign: false, shout: false, seconds: 1, camera: 'denied', mic: 'denied' },
  missing: { fighter: 'tamsin', refuse: 'NotFoundError', sign: false, shout: false, seconds: 1, camera: 'off', mic: 'off' },
  cameraOnly: { fighter: 'tamsin', refuse: 'NotFoundError', only: 'video', video: 'one.mjpeg', audio: 'tamsin-a.wav', sign: true, shout: false, seconds: 5, camera: 'ready', mic: 'off' },
};
const wanted = process.argv.slice(2);
await buildFeeds();
let failed = 0;
for (const [name, c] of Object.entries(CASES)) {
  if (wanted.length && !wanted.includes(name)) continue;
  const browser = await launch(c.video ? feedFlags(c.video, c.audio) : []);
  const page = await browser.newPage();
  const notes = new Set(), outside = new Set();
  page.on('response', (r) => { if (r.status() >= 400) notes.add(`${r.status()}: ${r.url()}`); });
  page.on('pageerror', (e) => notes.add(`page error: ${e.message.slice(0, 200)}`));
  page.on('console', (m) => { if (m.type() === 'error') notes.add(`console: ${m.text().slice(0, 200)}`); });
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(base) && !/^(blob|data):/.test(u)) outside.add(u.slice(0, 120)); });
  if (c.refuse) await refuseDevices(page, c.refuse, c.only);
  const t0 = Date.now();
  await page.goto(`${base}/recognizer.html?fighter=${c.fighter}`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 }).catch(() => notes.add('never became ready'));
  const ready = Date.now() - t0;
  const r = await page.evaluate(async (seconds) => {
    const out = { signAt: null, shoutAt: null, heard: [], hints: [], hands: 0, peakLevel: 0, power: 0, worstFrame: 0 };
    let last = performance.now(); const start = last;
    while (performance.now() - start < seconds * 1000 && !(out.signAt !== null && out.shoutAt !== null)) {
      await new Promise(requestAnimationFrame);
      const now = performance.now(); out.worstFrame = Math.max(out.worstFrame, now - last); last = now;
      const x = window.__reading; if (!x) continue;
      if (x.sign.ok && out.signAt === null) out.signAt = Math.round(now - start);
      if (x.shout.ok && out.shoutAt === null) { out.shoutAt = Math.round(now - start); out.power = +x.shout.power.toFixed(2); }
      if (x.shout.heard && out.heard.at(-1) !== x.shout.heard) out.heard.push(x.shout.heard);
      if (x.sign.hint && out.hints.at(-1) !== x.sign.hint) out.hints.push(x.sign.hint);
      out.hands = Math.max(out.hands, x.sign.hands); out.peakLevel = Math.max(out.peakLevel, x.shout.level);
    }
    out.camera = window.__reading?.camera; out.mic = window.__reading?.mic; out.worstFrame = Math.round(out.worstFrame); out.peakLevel = +out.peakLevel.toFixed(2);
    return out;
  }, c.seconds);
  await browser.close();
  const ok = (r.signAt !== null) === c.sign && (r.shoutAt !== null) === c.shout && r.camera === (c.camera ?? 'ready') && r.mic === (c.mic ?? 'ready') && outside.size === 0 && ![...notes].some((n) => n.startsWith('page error'));
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ready ${ready} ms, sign ${r.signAt ?? 'no'}, shout ${r.shoutAt ?? 'no'}, power ${r.power}, hands ${r.hands}, level ${r.peakLevel}, worst frame ${r.worstFrame} ms, camera ${r.camera}, mic ${r.mic}`);
  console.log(`    heard: ${r.heard.slice(0, 6).join(' | ') || '-'}   hints: ${r.hints.slice(0, 5).join(' | ') || '-'}`);
  for (const n of notes) console.log(`    ${n}`);
  for (const u of outside) console.log(`    LEFT THE LAPTOP: ${u}`);
}
process.exit(failed ? 1 : 0);
