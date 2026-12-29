import { describe, expect, it, vi } from 'vitest';
import notFound from '../../public/404.html?raw';
import headers from '../../public/_headers?raw';
import config from '../../vite.config';

vi.mock('vitest/config', () => ({ defineConfig: (written: unknown) => written }));

describe('where the page and its workers can connect to', () => {
  it('is this game only, plus the reload socket in development', () => {
    expect(config.preview?.headers).toEqual({ 'Content-Security-Policy': "connect-src 'self' data: blob:" });
    // Any port, because a second development server beside the game has its own. Never another machine.
    expect(config.server?.headers).toEqual({ 'Content-Security-Policy': "connect-src 'self' data: blob: ws://localhost:*" });
  });

  it('is the same on the hosted copy', () => {
    const rules = new Map(headers.trim().split('\n\n').map((block) => {
      const [path, ...lines] = block.split('\n');
      return [path, lines.map((line) => line.trim())];
    }));
    const [[name, value]] = Object.entries(config.preview!.headers!) as [[string, string]];
    expect(rules.get('/*')).toEqual([`${name}: ${value}`]);
    // A long-lived rule for /assets/* could keep an error page in place of a file that a new version removed.
    expect([...rules.keys()]).toEqual(['/*']);
  });
});

// Without this page the host answers a missing file with the game's own page and status 200.
it('has a page for a missing file, which leads back to the game', () => {
  expect(notFound).toContain('<a href="/">');
  expect(notFound).not.toContain('<script');
});
