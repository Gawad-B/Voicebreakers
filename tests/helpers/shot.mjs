// Review screenshots from the running dev server, drawn on the real GPU.
// Usage: node tests/helpers/shot.mjs 'name=/viewer.html?fighter=tamsin&sheet=moves' [...]   Saves downloads/shots/<name>.png
// SIZE=1280x720 changes the window. One page at a time: each takes up to a gigabyte, and timings are only honest alone.
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';

const base = process.env.BASE ?? 'http://localhost:5173';
mkdirSync('downloads/shots', { recursive: true });
const browser = await launch();
const [width, height] = (process.env.SIZE ?? '1600x1000').split('x').map(Number);
const ctx = await browser.newContext({ viewport: { width, height } });
let failed = 0;
async function shoot(arg) {
  const cut = arg.indexOf('=');
  const name = arg.slice(0, cut), url = arg.slice(cut + 1), file = `downloads/shots/${name}.png`;
  const page = await ctx.newPage();
  const notes = new Set(), lines = [];
  page.on('pageerror', (e) => notes.add(`page error: ${e.message.slice(0, 300)}`));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') notes.add(`${m.type()}: ${m.text().slice(0, 300)}`); });
  page.on('response', (r) => { if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) notes.add(`${r.status()}: ${r.url().slice(0, 200)}`); });
  const t = Date.now();
  try {
    await page.goto(base + url, { timeout: 15000 });
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 15000 });
    await page.waitForTimeout(url.includes('stats=1') ? 2500 : 400);
    const stats = await page.evaluate(() => (window.__stats ? JSON.stringify(window.__stats) : ''));
    await page.screenshot({ path: file });
    lines.push(`${name}: ok in ${Date.now() - t} ms${stats ? `\n    stats: ${stats}` : ''}`);
  } catch (e) {
    failed += 1;
    lines.push(`${name}: FAILED, ${e.message.split('\n')[0].slice(0, 200)}`);
    await page.screenshot({ path: file }).catch(() => {});
  }
  for (const n of [...notes].slice(0, 8)) lines.push(`    ${n}`);
  console.log(lines.join('\n'));
  await Promise.race([page.close(), new Promise((done) => setTimeout(done, 3000))]);
}
for (const job of process.argv.slice(2)) await shoot(job);
// Closing can hang when the laptop runs slowly on its battery; the job takes away whatever is left.
await Promise.race([browser.close(), new Promise((done) => setTimeout(done, 5000))]);
process.exit(failed ? 1 : 0);
