// Loads every effect in a real browser: levels and start times. Then plays a pile of blows and
// measures what leaves the browser, which nothing else does.
import { readdirSync } from 'node:fs';
import { launch } from '../helpers/browser.mjs';
const base = process.env.BASE ?? 'http://localhost:5173';
const browser = await launch(['--autoplay-policy=no-user-gesture-required']);
const page = await browser.newPage(); const notes = [];
page.on('pageerror', (e) => notes.push(`page error: ${e.message.slice(0, 200)}`));
const t = Date.now();
await page.addInitScript(() => {
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to instanceof AudioDestinationNode && !(this.context instanceof OfflineAudioContext)) {
      window.__out = new AnalyserNode(this.context, { fftSize: 32768 });
      connect.call(this, window.__out);
    }
    return connect.call(this, to, ...rest);
  };
});
await page.goto(`${base}/audio.html?render=1`);
await page.waitForFunction(() => window.__ready === true, null, { timeout: 45000 }).catch(() => notes.push('never became ready'));
const { audio, totals } = await page.evaluate(() => ({ audio: window.__audio ?? {}, totals: window.__audioTotals ?? {} }));
const EFFECTS = readdirSync(new URL('../../public/sounds/', import.meta.url)).length;
if (Object.keys(audio).length !== EFFECTS) notes.push(`${Object.keys(audio).length} effect files loaded, not ${EFFECTS}`);
const press = (...ids) => page.evaluate((names) => { for (const b of document.querySelectorAll('button')) if (names.includes(b.textContent)) b.click(); }, ids);
const leaving = async (...ids) => {
  await press(...ids); await page.waitForTimeout(450);
  return page.evaluate(() => {
    const x = new Float32Array(32768), n = 2880; window.__out.getFloatTimeDomainData(x);
    let top = 0, sum = 0, most = 0;
    for (let i = 0; i < x.length; i++) { top = Math.max(top, Math.abs(x[i])); sum += x[i] ** 2 - (i >= n ? x[i - n] ** 2 : 0); most = Math.max(most, sum / n); }
    return { top, loud: 10 * Math.log10(most + 1e-12) };
  });
};
await press('uiMove'); await page.waitForTimeout(3500);
const heard = [], loud = {};
for (const ids of [['hitLight'], ['cutLight'], ['hitHeavy'], ['cutHeavy'], ['hitLaunch'], ['ultBoom'], ['hitHeavy', 'hitLaunch', 'cutHeavy', 'counter', 'guardBreak', 'splat', 'blast', 'ko', 'ultBoom', 'shoutOk']]) {
  const { top, loud: db } = await leaving(...ids), name = ids.length > 1 ? `${ids.length} at once` : ids[0]; loud[name] = db; heard.push(`${name} ${top.toFixed(2)} / ${db.toFixed(1)} dB`);
  if (top < 0.05) notes.push(`${ids[0]} was not heard`); if (top > 1) notes.push(`${ids.length} at once clip: ${top.toFixed(2)}`);
  await page.waitForTimeout(700);
}
// The mix must not iron a heavy blow down to a light one.
for (const [heavy, light] of [['hitHeavy', 'hitLight'], ['cutHeavy', 'cutLight'], ['hitLaunch', 'hitLight']]) if (loud[heavy] < loud[light] + 3) notes.push(`${heavy} is hardly louder than ${light}`);
await browser.close();
let failed = notes.length;
console.log('leaving the browser:', heard.join(', '));
for (const [id, a] of Object.entries(audio)) {
  const bad = [];
  if (!(a.peak > 0.05 && a.peak <= 0.985)) bad.push('peak'); if (Math.abs(a.dcOffset) > 0.02) bad.push('dc');
  if (/^(hit|cut|clash|counter|guard|perfectGuard|fall|land|dash|ui|tick|chase|bounce|splat|slip|blast|shoutOk|signOk|ultBoom|ko)/.test(id) && a.firstAudibleMs > 5) bad.push('late');
  failed += bad.length ? 1 : 0;
  console.log(`${bad.length ? 'FAIL' : 'ok  '} ${id.padEnd(15)} ${a.seconds.toFixed(2)} s  peak ${a.peak.toFixed(2)}  rms ${a.rms.toFixed(3)}  first ${Math.round(a.firstAudibleMs)} ms ${bad.join(', ')}`);
}
console.log('totals:', JSON.stringify(totals), `wall ${Date.now() - t} ms`); for (const n of notes) console.log(n);
process.exit(failed ? 1 : 0);
