import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UiHandlers, UltView } from '../../src/core/contracts';
import type { FighterId } from '../../src/core/types';
import { practiceScreen } from '../../src/ui/screens/practice';

interface FakeElement { className: string; textContent: string }
const made: FakeElement[] = [];

beforeEach(() => {
  made.length = 0;
  vi.stubGlobal('document', {
    createElement() {
      const el = {
        className: '', textContent: '', dataset: {}, setAttribute: () => {}, toggleAttribute: () => {}, addEventListener: () => {},
        appendChild: <T>(child: T): T => child,
      };
      made.push(el);
      return el;
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

const said = (fighter: FighterId, heard: string): UltView => ({
  fighter, camera: 'ready', mic: 'ready', hold: 0, time: 1,
  sign: { ok: false, progress: 0, hint: '', hands: [] },
  shout: { ok: false, progress: 0, heard, level: 0, power: 0 },
});

describe('what Practice says it heard', () => {
  it('names only the fighter\'s own word, since the voice model turns any noise into one it knows', () => {
    const screen = practiceScreen({} as UiHandlers, () => {}, () => {});
    const line = made.find((el) => el.className === 'vb-heard')!;
    const reads = (fighter: FighterId, heard: string): string => {
      screen.setFighter(fighter);
      screen.update(said(fighter, heard));
      return line.textContent;
    };
    expect(line.textContent).toBe('Heard: nothing yet');
    expect(reads('tamsin', '')).toBe('Heard: nothing yet');
    expect(reads('tamsin', 'お前 本当')).toBe('Heard something else');
    expect(reads('tamsin', 'マグマ')).toBe('Heard something else');
    expect(reads('tamsin', '真夜中')).toBe('Heard: 真夜中');
    expect(reads('tamsin', 'はい 真夜中 です')).toBe('Heard: 真夜中');
    expect(reads('juno', '')).toBe('Heard: nothing yet');
    expect(reads('juno', '真夜中')).toBe('Heard something else');
    expect(reads('juno', 'マグマ')).toBe('Heard: マグマ');
  });
});
