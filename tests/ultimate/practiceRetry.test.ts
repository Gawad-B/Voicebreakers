import { describe, expect, it, vi } from 'vitest';
import type { DeviceStatus, UiHandlers } from '../../src/core/contracts';
import { focusFirst } from '../../src/ui/menuNav';
import { practiceScreen } from '../../src/ui/screens/practice';

interface FakeButton { label: string; hidden: boolean }

const page = vi.hoisted(() => ({ buttons: [] as FakeButton[], focused: null as FakeButton | null }));

// The real screen on elements that only know whether they are hidden.
vi.mock('../../src/ui/dom', () => {
  const h = () => ({ hidden: false, dataset: {}, classList: { toggle: () => {} }, setAttribute: () => {}, toggleAttribute: () => {} });
  return {
    h,
    add: (_parent: unknown, child: unknown) => child,
    button: (label: string) => {
      const el = { ...h(), label };
      page.buttons.push(el);
      return el;
    },
    setText: () => {},
  };
});
vi.mock('../../src/ui/menuNav', () => ({
  hasFocus: () => page.focused !== null && !page.focused.hidden,
  focusFirst: vi.fn(() => {}),
}));

const SETTLING: readonly DeviceStatus[] = ['asking', 'loading'];
const SETTLED: readonly DeviceStatus[] = ['off', 'ready', 'denied', 'failed'];

/** A new Practice screen, and the Retry of each row. */
function practice() {
  page.buttons = [];
  page.focused = null;
  const screen = practiceScreen({} as UiHandlers, () => {}, () => {});
  const [camera, mic] = page.buttons.filter(({ label }) => label === 'Retry');
  return { screen, camera: camera!, mic: mic! };
}

describe('Retry on the Practice screen', () => {
  it('is hidden in both rows while either device is asked for or loading', () => {
    const { screen, camera, mic } = practice();
    for (const busy of SETTLING) {
      for (const status of [...SETTLING, ...SETTLED]) {
        screen.setDevices(busy, status);
        expect([camera.hidden, mic.hidden], `${busy}, ${status}`).toEqual([true, true]);
        screen.setDevices(status, busy);
        expect([camera.hidden, mic.hidden], `${status}, ${busy}`).toEqual([true, true]);
      }
    }
  });

  it('is there for whatever does not work once both have settled', () => {
    const { screen, camera, mic } = practice();
    for (const first of SETTLED) {
      for (const second of SETTLED) {
        screen.setDevices(first, second);
        expect([camera.hidden, mic.hidden], `${first}, ${second}`).toEqual([first === 'ready', second === 'ready']);
      }
    }
  });

  it('hands the focus on when it goes away', () => {
    const { screen, camera } = practice();
    screen.setDevices('failed', 'ready');
    page.focused = camera;
    vi.mocked(focusFirst).mockClear();
    screen.setDevices('loading', 'ready');
    expect(focusFirst).toHaveBeenCalledWith(screen.el);
  });

  it('leaves the focus alone while its button stays, and when nothing has it', () => {
    const { screen } = practice();
    screen.setDevices('failed', 'failed');
    vi.mocked(focusFirst).mockClear();
    screen.setDevices('loading', 'failed');
    screen.setDevices('failed', 'failed');
    page.focused = page.buttons[0]!;
    screen.setDevices('loading', 'failed');
    expect(focusFirst).not.toHaveBeenCalled();
  });
});
