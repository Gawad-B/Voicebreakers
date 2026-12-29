import { describe, expect, it, vi } from 'vitest';
import config from '../../vite.config';

vi.mock('vitest/config', () => ({ defineConfig: (written: unknown) => written }));

describe('where the page and its workers can connect to', () => {
  it('is this game only, plus the reload socket in development', () => {
    expect(config.preview?.headers).toEqual({ 'Content-Security-Policy': "connect-src 'self' data: blob:" });
    // Any port, because a second development server beside the game has its own. Never another machine.
    expect(config.server?.headers).toEqual({ 'Content-Security-Policy': "connect-src 'self' data: blob: ws://localhost:*" });
  });
});
