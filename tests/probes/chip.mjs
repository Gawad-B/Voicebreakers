// What a frame costs the graphics chip, setting by setting. Usage: node tests/probes/chip.mjs [name=query ...]   Needs a dev server (BASE).
// The chip slows its clock when it has little to do, so at 60 frames a second a light picture looks almost as dear as a heavy one.
// Here nothing holds the frames back: the chip is always busy and at full speed, and the numbers can be compared.
import { readFileSync } from 'node:fs';
import { launch } from '../helpers/browser.mjs';

const base = process.env.BASE ?? 'http://localhost:5174';
const [width, height] = (process.env.SIZE ?? '1920x1080').split('x').map(Number);
const asked = process.argv.slice(2).map((a) => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]);
const views = asked.length ? asked : ['low', 'medium', 'high', 'ultra'].map((g) => [g, `gfx=${g}`]);
const clock = () => { try { return Number(readFileSync('/sys/class/drm/card1/gt_act_freq_mhz', 'utf8')); } catch { return NaN; } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? NaN;

const browser = await launch(['--disable-frame-rate-limit', '--disable-gpu-vsync']);
const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
for (const [name, query] of views) {
  await page.goto(`${base}/arena.html?cam=fight&adaptive=0&stats=1&settle=1.5&${query}`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
  const clocks = [];
  let done = false;
  const measured = page.evaluate(() => new Promise((resolve) => {
    const from = performance.now();
    let frames = 0;
    const step = () => {
      frames++;
      const spent = performance.now() - from;
      if (spent < 3000) requestAnimationFrame(step); else resolve({ perFrame: spent / frames, chip: window.__stats?.gpuMs ?? NaN });
    };
    requestAnimationFrame(step);
  })).finally(() => { done = true; });
  while (!done) { clocks.push(clock()); await wait(50); }
  const { perFrame, chip } = await measured;
  console.log(`${name.padEnd(14)} ${perFrame.toFixed(2).padStart(6)} ms a frame   chip ${chip.toFixed(2).padStart(6)} ms   clock ${Math.round(middle(clocks))} MHz`);
}
await browser.close();
