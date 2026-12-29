// Shared by the browser checks: a throwaway local file server and a Chromium that uses this laptop's real GPU.
import { chromium } from 'playwright-core';
import http from 'node:http';
import path from 'node:path';
import { createReadStream, statSync } from 'node:fs';

const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.wav': 'audio/wav', '.jpg': 'image/jpeg', '.png': 'image/png', '.gz': 'application/gzip' };
export const GPU_FLAGS = ['--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl-egl'];
// Automated browsers never see the laptop's real camera or mic: only Chromium's fake ones exist for them.
// They cannot reach another computer either: every other name fails to resolve. The attempt still shows up as a request.
const SAFE_FLAGS = ['--use-fake-device-for-media-stream', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'];
const open = new Set();
export async function launch(extra = []) {
  const browser = await chromium.launch({ executablePath: '/usr/bin/chromium-browser', headless: true, args: [...GPU_FLAGS, ...SAFE_FLAGS, ...extra] });
  open.add(browser);
  browser.on('disconnected', () => open.delete(browser));
  return browser;
}
/** For a case that broke off: its browser would hold a gigabyte beside the next one's. */
export const closeAll = () => Promise.all([...open].map((browser) => browser.close()));

export async function serve(root) {
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/blank') { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!doctype html><title>check</title>'); return; }
    const file = path.join(root, path.normalize(p === '/' ? '/index.html' : p));
    try {
      if (!file.startsWith(root + path.sep)) throw new Error('outside root');
      res.writeHead(200, { 'content-type': mime[path.extname(file)] ?? 'application/octet-stream', 'content-length': statSync(file).size });
      createReadStream(file).pipe(res);
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}
