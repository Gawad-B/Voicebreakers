// Captures one page several times and tiles the frames, to review things that move.
// Usage: node tests/helpers/strip.mjs <name> <path> [frames=6] [gapMs=200] [columns=2] [x,y,w,h]   Saves downloads/shots/<name>.png
import { mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { launch } from './browser.mjs';

const [name, url, frames = '6', gap = '200', columns = '2', crop] = process.argv.slice(2);
const dir = `downloads/shots/strip-${name}`;
mkdirSync(dir, { recursive: true });
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
page.on('pageerror', (e) => console.log('page error:', e.message.slice(0, 300)));
await page.goto((process.env.BASE ?? 'http://localhost:5173') + url, { timeout: 15000 });
await page.waitForFunction(() => window.__ready === true, null, { timeout: 15000 });
const clip = crop ? Object.fromEntries(crop.split(',').map((v, i) => [['x', 'y', 'width', 'height'][i], +v])) : undefined;
for (let i = 0; i < +frames; i += 1) { await page.waitForTimeout(+gap); await page.screenshot({ path: `${dir}/${String(i).padStart(2, '0')}.png`, clip }); }
await browser.close();
const cols = +columns, rows = Math.ceil(+frames / cols);
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${dir}/%02d.png`, '-vf', `scale=${Math.floor(1600 / cols)}:-1,tile=${cols}x${rows}:padding=4`, '-frames:v', '1', '-update', '1', `downloads/shots/${name}.png`]);
rmSync(dir, { recursive: true });
console.log(`${name}: ${frames} frames -> downloads/shots/${name}.png`);
