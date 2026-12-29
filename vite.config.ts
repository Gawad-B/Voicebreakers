import { defineConfig } from 'vitest/config';

const PORT = 5173;

/** Page and workers can only reach this origin. The voice library loads itself from `data:` and `blob:`, which go nowhere. */
const policy = (extra = '') => ({ 'Content-Security-Policy': `connect-src 'self' data: blob:${extra}` });

export default defineConfig({
  // The dev server tells the page to reload over a socket of its own.
  server: { port: PORT, strictPort: true, host: 'localhost', headers: policy(' ws://localhost:*') },
  preview: { port: PORT, strictPort: true, host: 'localhost', headers: policy() },
  build: { target: 'es2023', chunkSizeWarningLimit: 7000 },
  worker: { format: 'es' },
  // Some tests play thousands of fights: the usual 5 s is too short when the laptop is busy.
  test: { include: ['tests/**/*.test.{ts,mjs}'], environment: 'node', testTimeout: 60000 },
});
