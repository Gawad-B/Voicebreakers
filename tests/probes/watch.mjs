// Films the running game as a sheet of frames. Usage: node tests/probes/watch.mjs <name> <player> <skip s> [frames=16] [gap ms=130] [difficulty]
import { mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { launch } from '../helpers/browser.mjs';
import { refuseDevices } from '../helpers/fake-feeds.mjs';
const [name, player, skip, frames = '16', gap = '130', difficulty = 'normal'] = process.argv.slice(2);
const dir = `downloads/shots/watch-${name}`; mkdirSync(dir, { recursive: true });
const browser = await launch(['--autoplay-policy=no-user-gesture-required']); const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.on('pageerror', (e) => console.log('page error:', e.message)); await refuseDevices(page);
await page.goto(`${process.env.BASE ?? 'http://localhost:5173'}/?test=1`); await page.waitForFunction(() => window.__vb?.ready, null, { timeout: 30000 });
await page.evaluate(([p, d]) => { window.__vb.start({ player: p, cpu: p === 'tamsin' ? 'juno' : 'tamsin', difficulty: d }); window.__vb.autoplay(true); }, [player, difficulty]);
await page.waitForTimeout(Number(skip) * 1000);
const notes = [];
for (let i = 0; i < Number(frames); i++) {
  const t = Date.now(); await page.screenshot({ path: `${dir}/${String(i).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 80 });
  notes.push(await page.evaluate(() => { const m = window.__vb.match(); return m ? `${m.phase}:${m.fighters.map((f) => f.action + (f.move ? `(${f.move})` : '')).join('/')}` : '-'; }));
  await page.waitForTimeout(Math.max(0, Number(gap) - (Date.now() - t)));
}
await browser.close();
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${dir}/%02d.jpg`, '-vf', `scale=480:-1,tile=4x${Math.ceil(Number(frames) / 4)}`, '-frames:v', '1', '-update', '1', `downloads/shots/watch-${name}.png`]);
rmSync(dir, { recursive: true }); console.log(notes.map((n, i) => `${i} ${n}`).join('\n'));
