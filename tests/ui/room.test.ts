/** The practice room as a person plays it: the real fight, displays and input, joined as the app joins them. */
import { PerspectiveCamera } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RoomSetup, UiHandlers } from '../../src/core/contracts';
import type { ComboRecipe, FighterId } from '../../src/core/types';
import { createFight, type FightDeps } from '../../src/game/fight';
import { createGameInput } from '../../src/input/input';
import { isFree } from '../../src/sim/actions';
import { FIGHTERS } from '../../src/sim/fighters';
import type { SimFighter } from '../../src/sim/state';
import { DEFAULT_ROOM } from '../../src/ui/fightOptions';
import { createUi } from '../../src/ui/ui';
import { fakeCast } from '../game/fakeCast';
import { roomActors } from '../game/roomFakes';
import { fakePage, FakeElement } from './fakeDom';

const part = vi.hoisted(() => () => ({ el: document.createElement('div'), enter() {}, back() {} }));
vi.mock('../../src/ui/hud/hud', () => ({ createHud: () => ({ ...part(), showFps() {}, update() {}, onEvents() {}, reset() {} }) }));
vi.mock('../../src/ui/hud/callouts', () => ({ createCallouts: () => ({ ...part(), clear() {}, warn() {}, onEvents() {} }) }));
vi.mock('../../src/ui/ult/ultPanel', () => ({ ultPanel: () => ({ ...part(), attach() {}, update() {}, reset() {}, setPractice() {}, setFighter() {}, setOwner() {}, detach() {} }) }));
vi.mock('../../src/ui/ult/cutIn', () => ({ buildCutIn: () => document.createElement('div') }));
vi.mock('../../src/ui/screens/practice', () => ({ practiceScreen: () => part() }));
vi.mock('../../src/ui/screens/results', () => ({ resultsScreen: () => part() }));
vi.mock('../../src/ui/screens/settings', () => ({ settingsScreen: () => ({ ...part(), set() {} }) }));
vi.mock('../../src/ui/screens/moves', () => ({ movesScreen: () => ({ ...part(), setFighter() {} }) }));

const DT = 1 / 60;
let page: EventTarget;
let next: (now: number) => void = () => {};

beforeEach(() => {
  fakePage();
  page = Object.assign(new EventTarget(), { innerWidth: 1280, innerHeight: 720, setTimeout: () => 0, clearTimeout: () => {} });
  vi.stubGlobal('window', page);
  vi.stubGlobal('navigator', { getGamepads: () => [] });
  vi.stubGlobal('requestAnimationFrame', (cb: (now: number) => void) => {
    next = cb;
    return 1;
  });
  Object.assign(document, { fonts: { load: () => Promise.resolve() } });
});
afterEach(() => vi.unstubAllGlobals());

function open(player: FighterId = 'tamsin', cpu: FighterId = 'juno') {
  let now = 0;
  const handlers = {
    onRestart: () => fight.restart(),
    onShowCombo: (combo: ComboRecipe) => fight.showCombo(combo),
    onRoom: (setup: RoomSetup) => fight.setPractice(setup),
    onRoomSettings() {
      fight.pause();
      ui.show('room');
    },
    onPause() {
      fight.pause();
      ui.show('pause');
    },
    onResume() {
      ui.show('fight');
      fight.resume();
    },
    onQuit: () => fight.end(),
    onSound: () => {},
  } as unknown as UiHandlers;
  const input = createGameInput();
  const host = new FakeElement();
  const ui = createUi(host as unknown as HTMLElement, handlers);
  input.onMenu((action, slot) => ui.handleMenu(action, slot));
  const fight = createFight({
    stage: { camera: new PerspectiveCamera(50, 16 / 9, 0.2, 900), stats: {} }, arena: { setMood: () => {}, wetness: () => 0, ripple: () => {} },
    cast: fakeCast(roomActors()), fx: { burst: () => {}, trail: () => {}, update: () => {}, clear: () => {}, setAmount: () => {} },
    sound: { play: () => {}, stopEffects: () => {} }, ui,
    recognizer: { start: () => {}, stop: () => {}, poll: () => ({ sign: {}, shout: {} }), video: {} }, input, onResults: () => {},
  } as unknown as FightDeps);

  const send = (type: string, code: string): void => {
    page.dispatchEvent(Object.assign(new Event(type), { code, ctrlKey: false, altKey: false, metaKey: false, repeat: false }));
  };
  const all = (name: string): FakeElement[] => host.find('vb-room').querySelectorAll(`.${name}`);
  const g = {
    ui, fight, host,
    /** `ticks`: of the fight in each picture. More than one where the laptop cannot keep up. */
    frames(count: number, ticks = 1): void {
      for (let k = 0; k < count; k++) {
        next((now += 16));
        input.setRoom(ui.screen === 'fight' && fight.active);
        const on = ui.screen === 'fight';
        for (let t = 0; t < ticks && on; t++) fight.step();
        fight.frame(0.5, on ? DT * ticks : 0, on ? DT * ticks : 0);
      }
    },
    until(what: string, test: () => boolean, most = 900): void {
      for (let k = 0; k < most; k++) {
        if (test()) return;
        g.frames(1);
      }
      throw new Error(`never: ${what}`);
    },
    down: (code: string) => send('keydown', code),
    up: (code: string) => send('keyup', code),
    tap(...codes: string[]): void {
      for (const code of codes) {
        send('keydown', code);
        send('keyup', code);
      }
    },
    start(): void {
      fight.setPractice(DEFAULT_ROOM);
      fight.start({ player, cpu, difficulty: 'normal', practice: true });
      ui.show('fight');
      g.frames(1);
    },
    /** Close enough to strike, in the middle. */
    near: () => fight.place(0, -0.6, 0, 0.6),
    me: () => fight.match!.fighters[0] as SimFighter,
    foe: () => fight.match!.fighters[1] as SimFighter,
    places: () => fight.match!.fighters.map((f) => f.z),
    lit: () => all('vb-lit').length,
    done: () => all('vb-room-done').some((d) => !d.hidden),
    numbers: () => all('vb-room-number').map((n) => Number(n.textContent)),
    presses: () => all('vb-room-key').filter((k) => !k.hidden).length,
    chosen: () => all('vb-room-combo').findIndex((r) => r.getAttribute('aria-pressed') === 'true'),
    /** Goes on to this combo in the list. */
    choose(name: string): void {
      for (let k = FIGHTERS[player].combos.findIndex((c) => c.name === name); k > 0; k--) g.tap('Tab');
    },
    /** As the panel does it. */
    set: (patch: Partial<RoomSetup>) => host.find('vb-room-settings').querySelectorAll('button').find((b) => b.textContent === ('combos' in patch ? 'Combos' : 'Your keys'))!.click(),
  };
  g.start();
  return g;
}

/** The two stand still, neither in the middle of anything. */
const rest = (g: ReturnType<typeof open>): boolean => g.me().action === 'idle' && g.foe().action === 'idle';

describe('the steps of a combo that has been dropped', () => {
  it.each([1, 4])('go dark once the foe is free, though nothing else happens (%i ticks a picture)', (ticks) => {
    const g = open();
    g.near();
    g.tap('KeyJ');
    let most = 0;
    for (let k = 0; k < 120; k++) {
      g.frames(1, ticks);
      most = Math.max(most, g.lit());
    }
    expect([most, g.lit(), g.foe().action]).toEqual([1, 0, 'idle']);
  });

  it('go dark after a dash that led to nothing, but not while the blow out of it can still come', () => {
    const g = open('ibo', 'tamsin');
    g.choose('Harvest Home');
    g.fight.place(0, -8, 0, 8);
    g.tap('KeyL');
    g.frames(2);
    expect(g.lit()).toBe(1);
    g.until('the dash is over', () => rest(g));
    g.frames(15);
    expect(g.lit()).toBe(0);

    // The heavy on the very last tick on which the dash leads on to it, and the first on which it no longer does.
    const led = [0, 0];
    for (let wait = 1; wait < 24; wait++) {
      g.fight.restart();
      g.fight.place(0, -2.5, 0, 0);
      g.frames(40);
      g.tap('KeyL');
      g.frames(wait);
      g.tap('KeyO');
      let most = 0;
      let out = false;
      for (let k = 0; k < 150; k++) {
        g.frames(1);
        out ||= g.me().move === 'dashHeavy';
        most = Math.max(most, g.lit());
      }
      led[out ? 0 : 1]!++;
      expect([wait, most === 2]).toEqual([wait, out]);
      expect([wait, g.lit()]).toEqual([wait, 0]);
    }
    expect(Math.min(...led)).toBeGreaterThan(3);
  });
});

describe('what is tapped while the game shows a combo', () => {
  const TAPS = ['KeyJ', 'KeyO', 'KeyU', 'KeyL'];
  /** Nobody touches anything any more: nothing may go off. */
  function quiet(g: ReturnType<typeof open>): void {
    for (let k = 0; k < 90; k++) {
      g.frames(1);
      expect([g.fight.match!.phase, g.me().action, g.presses()]).toEqual(['fight', expect.stringMatching(/^(idle|attack|land|fall|jump)$/), 0]);
    }
    expect(g.me().action).toBe('idle');
  }

  it('is forgotten when it ends', () => {
    const g = open();
    g.tap('KeyH');
    g.frames(10);
    g.tap(...TAPS);
    g.until('the end of it', () => g.fight.combo !== 'going');
    expect(g.fight.combo).toBe('done');
    quiet(g);
  });

  it('is forgotten too with the panel or the pause in between', () => {
    for (const [there, back] of [['KeyB', 'KeyB'], ['Escape', 'Escape']] as const) {
      const g = open();
      g.tap('KeyH');
      g.frames(10);
      g.tap(...TAPS);
      g.tap(there);
      expect(g.ui.screen).not.toBe('fight');
      g.frames(5);
      g.tap(...TAPS);
      g.tap(back);
      expect(g.ui.screen).toBe('fight');
      g.tap(...TAPS);
      g.until('the end of it', () => g.fight.combo !== 'going');
      quiet(g);
    }
  });

  it('is forgotten when it is broken off, by starting again or by leaving', () => {
    const g = open();
    g.tap('KeyH');
    g.frames(10);
    g.tap(...TAPS);
    g.tap('Backspace');
    quiet(g);
    g.tap('KeyH');
    g.frames(10);
    g.tap(...TAPS);
    g.fight.end();
    g.start();
    quiet(g);
    // By whatever else may put the two somewhere.
    g.tap('KeyH');
    g.frames(10);
    g.tap(...TAPS);
    g.near();
    quiet(g);
  });
});

describe('the numbers', () => {
  it('leave out what the game has shown, also for the first own blow after it', () => {
    const g = open();
    g.tap('KeyH');
    g.until('the end of it', () => g.fight.combo !== 'going');
    const shown = g.numbers();
    expect(shown).toEqual([3, expect.any(Number), 0]);
    g.until('the foe is up', () => rest(g));
    expect(g.numbers()).toEqual(shown);
    g.near();
    g.tap('KeyJ');
    g.until('the blow', () => g.foe().action === 'hit');
    const { damage } = FIGHTERS.tamsin.moves.light1!;
    expect(g.numbers()).toEqual([1, damage, damage]);
  });

  it('count for no best what the person adds while the foe is still held by the shown one', () => {
    const g = open('quill', 'tamsin');
    g.choose('Paper Cut');
    g.tap('KeyH');
    g.until('the end of it', () => g.fight.combo !== 'going');
    const [shown] = g.numbers();
    while (!isFree(g.foe())) {
      g.tap('KeyJ');
      g.frames(1);
    }
    expect(g.numbers()[0]).toBeGreaterThan(shown!);
    expect(g.numbers()[2]).toBe(0);
  });

  it('leave out the seeds a shown combo has planted, when they sprout into an own one', () => {
    const g = open('ibo', 'tamsin');
    g.choose('First Furrow');
    g.tap('KeyH');
    g.until('the end of it', () => g.fight.combo !== 'going');
    g.until('the foe is up', () => rest(g));
    const planted = g.foe().seeds;
    expect(planted).toBeGreaterThan(0);
    const { damage, startup } = FIGHTERS.ibo.moves.light1!;
    /** Until the oldest seed sprouts. */
    const left = (): number => Math.min(...[g.me().memA, g.me().memB, g.me().memC].filter((clock) => clock > 0));
    g.until('it is nearly time', () => left() <= startup + 8);
    g.me().z = g.foe().z - 1.2;
    g.tap('KeyJ');
    g.until('one has sprouted', () => g.foe().seeds < planted);
    expect([isFree(g.foe()), g.numbers()]).toEqual([false, [1, damage, damage]]);
  });

  it('end with each combo of someone who only presses light, whatever the pictures a second', () => {
    const seen = [1, 4].map((ticks) => {
      const g = open('quill', 'tamsin');
      g.near();
      let most = 0;
      for (let k = 0; k < 1800; k += ticks) {
        // Four down, four up, always towards the foe.
        if (k % 8 === 0) g.down('KeyJ');
        if (k % 8 === 4) g.up('KeyJ');
        if (k === 0) g.down('KeyW');
        g.frames(1, ticks);
        most = Math.max(most, g.numbers()[0]!);
      }
      return [most, g.numbers()[2]!] as const;
    });
    const [[hits, best], slow] = seen as [readonly [number, number], readonly [number, number]];
    // The fifteenth hit throws clear, so no combo is longer; one more may be on its way.
    expect(hits).toBeGreaterThan(2);
    expect(hits).toBeLessThanOrEqual(16);
    expect(best).toBeLessThan(600);
    expect(slow).toEqual([hits, best]);
  });

  it('stay until the next blow', () => {
    const g = open();
    g.near();
    g.tap('KeyJ');
    g.until('the blow', () => g.numbers()[0] === 1);
    const one = g.numbers();
    g.frames(300);
    expect(g.numbers()).toEqual(one);
  });
});

describe('starting again', () => {
  it('puts both near the wall for a combo that needs it, as showing it does, and else in the middle', () => {
    const g = open();
    const middle = g.places();
    g.choose('Against the Clock');
    g.tap('KeyH');
    const wall = g.places();
    expect(wall[1]).toBeGreaterThan(14);
    g.frames(20);
    g.tap('Backspace');
    expect(g.places()).toEqual(wall);
    g.frames(5);
    expect([g.fight.combo, rest(g)]).toEqual([null, true]);
    g.tap('Tab', 'Backspace');
    expect([g.chosen(), g.places()]).toEqual([0, middle]);
  });

  it('is what Backspace does on the panel too', () => {
    const g = open();
    const middle = g.places();
    g.near();
    g.tap('KeyB');
    g.frames(2);
    expect(g.ui.screen).toBe('room');
    g.tap('Backspace');
    expect([g.ui.screen, g.places()]).toEqual(['fight', middle]);
  });
});

describe('with the list put away', () => {
  it('its keys do nothing, and starting again is from the middle', () => {
    const g = open();
    const middle = g.places();
    g.choose('Against the Clock');
    g.tap('KeyB');
    g.set({ combos: false });
    g.tap('KeyB');
    g.frames(2);
    expect(g.ui.screen).toBe('fight');
    g.tap('Tab', 'KeyH');
    g.frames(3);
    expect([g.chosen(), g.fight.combo]).toEqual([5, null]);
    g.tap('Backspace');
    expect(g.places()).toEqual(middle);
  });
});
