// Turns the sample hand photos into landmark fixtures for the sign checker's unit tests.
import { writeFileSync } from 'node:fs';
import { launch, serve } from '../helpers/browser.mjs';
const site = await serve(process.cwd()); const browser = await launch(); const page = await browser.newPage();
await page.goto(`${site.base}/blank`);
const out = await page.evaluate(async () => {
  // A scene is one photo fitted into the camera's frame, or parts of photos side by side: [photo, from, to, mirrored] with from and to as shares of its width.
  const scenes = {
    oneUp: [['pointing_up']], pointSide: [['pointing_up_rotated']], fist: [['fist']], twoUp: [['victory']], thumbUp: [['thumb_up']],
    openHand: [['left_hands', 0, 0.5]], bothOpen: [['left_hands', 0, 0.5], ['left_hands', 0, 0.5, true]], empty: [],
  };
  const load = (n) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `/downloads/hand-photos/${n}.jpg`; });
  const w = new Worker('/tests/probes/hand-probe-worker.js', { type: 'module' });
  const ask = (m, tr = []) => new Promise((res, rej) => { w.onmessage = (e) => (e.data.error ? rej(new Error(e.data.error)) : res(e.data)); w.onerror = () => rej(new Error('worker failed')); w.postMessage(m, tr); });
  await ask({ init: true, delegate: 'GPU' });
  const result = {}; let ts = 0;
  for (const [name, parts] of Object.entries(scenes)) {
    const c = document.createElement('canvas'); c.width = 640; c.height = 480; const g = c.getContext('2d');
    // The open hands are cut out on white, the others stand before a light wall.
    g.fillStyle = parts.length > 1 ? '#fff' : '#777'; g.fillRect(0, 0, 640, 480);
    const read = async () => {
      let last; for (let i = 0; i < 6; i += 1) { const bmp = await createImageBitmap(c); ts += 80; last = await ask({ bitmap: bmp, ts }, [bmp]); }
      return last;
    };
    // A bare wall first: a hand still tracked from the scene before can keep a second one from being found.
    await read();
    for (const [k, [photo, from = 0, to = 1, flip = false]] of parts.entries()) {
      const img = await load(photo);
      const sw = img.width * (to - from), box = 640 / parts.length, scale = Math.min(box / sw, 480 / img.height) * (parts.length > 1 ? 0.75 : 1);
      g.save();
      g.translate(box * (k + 0.5), 240);
      if (flip) g.scale(-1, 1);
      g.drawImage(img, img.width * from, 0, sw, img.height, -sw * scale / 2, -img.height * scale / 2, sw * scale, img.height * scale);
      g.restore();
    }
    const last = await read();
    result[name] = { aspect: 640 / 480, hands: last.landmarks.map((h) => h.map((p) => ({ x: +p.x.toFixed(4), y: +p.y.toFixed(4), z: +p.z.toFixed(4) }))) };
  }
  w.terminate(); return result;
});
for (const [name, data] of Object.entries(out)) { writeFileSync(`tests/fixtures/landmarks/${name}.json`, JSON.stringify(data)); console.log(name, '->', data.hands.length, 'hand(s)'); }
await browser.close(); site.close();
