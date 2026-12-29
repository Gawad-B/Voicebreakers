import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MenuAction } from '../../src/core/contracts';
import type { InputFrame } from '../../src/core/types';
import { ControlState, createButtons, deadZone, fillFrame, keyDown } from '../../src/input/controls';
import { applyPads, PadInUse, PadMenu, type PadSnapshot } from '../../src/input/gamepad';
import { createGameInput } from '../../src/input/input';
import { GAME_KEYS, LEFT_KEYS, RIGHT_KEYS, type Control } from '../../src/input/keymap';
import type { Seats } from '../../src/input/seats';

const press = (code: string, extra: Partial<{ ctrlKey: boolean; altKey: boolean; metaKey: boolean; repeat: boolean }> = {}) =>
  ({ code, ctrlKey: false, altKey: false, metaKey: false, repeat: false, ...extra });

const frame = (): InputFrame => ({ moveX: 0, moveZ: 0, jump: false, attack: false, heavy: false, special: false, dash: false, guard: false, slip: false, ult: false, tag: false });

function sample(state: ControlState) {
  const buttons = createButtons();
  state.sample(buttons);
  return buttons;
}

function pad(pressed: readonly number[], axes: readonly number[] = [0, 0]): PadSnapshot {
  return { mapping: 'standard', axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })) };
}

describe('keys', () => {
  it('maps game keys, with two keys for guard', () => {
    const state = new ControlState();
    for (const code of ['KeyJ', 'KeyO', 'KeyK', 'KeyL', 'Space', 'ShiftLeft', 'KeyU']) keyDown(state, press(code));
    expect(sample(state)).toMatchObject({ attack: true, heavy: true, special: true, dash: true, jump: true, guard: true, ult: true });
    state.release('ShiftLeft');
    expect(sample(state).guard).toBe(false);
    keyDown(state, press('KeyI'));
    expect(sample(state).guard).toBe(true);
  });

  it('has the slip on a key of its own, which counts a short tap and not a key held from before', () => {
    const state = new ControlState();
    const out = frame();
    expect(keyDown(state, press('KeyE'))).toEqual({ menu: null });
    state.release('KeyE');
    const tap = sample(state);
    expect(tap).toMatchObject({ slip: true, guard: false });
    fillFrame(tap, 0, 0, 0, out);
    expect(out.slip).toBe(true);
    fillFrame(sample(state), 0, 0, 0, out);
    expect(out.slip).toBe(false);

    keyDown(state, press('KeyE'));
    state.holdBack();
    expect(sample(state).slip).toBe(false);
    state.release('KeyE');
    keyDown(state, press('KeyE'));
    expect(sample(state).slip).toBe(true);
  });

  it('has the change of partners on Q and on a press of the right stick', () => {
    const state = new ControlState();
    const out = frame();
    expect(keyDown(state, press('KeyQ'))).toEqual({ menu: null });
    state.release('KeyQ');
    fillFrame(sample(state), 0, 0, 0, out);
    expect(out.tag).toBe(true);
    fillFrame(sample(state), 0, 0, 0, out);
    expect(out.tag).toBe(false);

    const inUse = new PadInUse();
    inUse.update([pad([11])]);
    applyPads(inUse, state, { x: 0, y: 0 });
    fillFrame(sample(state), 0, 0, 0, out);
    expect(out).toMatchObject({ tag: true, slip: false, ult: false });
  });

  it('maps menu keys and repeats only directions', () => {
    const state = new ControlState();
    expect(keyDown(state, press('Space'))?.menu).toBe('confirm');
    expect(keyDown(state, press('Escape'))?.menu).toBe('pause');
    expect(keyDown(state, press('KeyB'))?.menu).toBe('options');
    expect(keyDown(state, press('KeyB', { repeat: true }))?.menu).toBeNull();
    // Ctrl+B and the like are the browser's.
    for (const held of ['ctrlKey', 'altKey', 'metaKey']) expect(keyDown(state, press('KeyB', { [held]: true }))).toBeNull();
    expect(keyDown(state, press('Backspace'))?.menu).toBe('back');
    expect(keyDown(state, press('ArrowDown', { repeat: true }))?.menu).toBe('down');
    expect(keyDown(state, press('Enter', { repeat: true }))?.menu).toBeNull();
  });

  it('leaves browser shortcuts and other keys alone', () => {
    const state = new ControlState();
    expect(keyDown(state, press('KeyW', { ctrlKey: true }))).toBeNull();
    expect(keyDown(state, press('KeyL', { metaKey: true }))).toBeNull();
    expect(keyDown(state, press('KeyD', { altKey: true }))).toBeNull();
    expect(keyDown(state, press('Tab'))).toBeNull();
    expect(sample(state)).toEqual(createButtons());
  });

  it('counts a tap shorter than one tick once', () => {
    const state = new ControlState();
    keyDown(state, press('KeyJ'));
    state.release('KeyJ');
    expect(sample(state).attack).toBe(true);
    expect(sample(state).attack).toBe(false);
  });

  it('treats the heavy attack like the light one', () => {
    const state = new ControlState();
    const out = frame();
    keyDown(state, press('KeyO'));
    state.release('KeyO');
    const tap = sample(state);
    expect(tap).toMatchObject({ heavy: true, attack: false });
    fillFrame(tap, 0, 0, 0, out);
    expect(out).toMatchObject({ heavy: true, attack: false, special: false });
    expect(sample(state).heavy).toBe(false);

    keyDown(state, press('KeyO'));
    state.releaseAll();
    expect(sample(state).heavy).toBe(false);

    keyDown(state, press('KeyO'));
    state.holdBack();
    expect(sample(state).heavy).toBe(false);
    state.release('KeyO');
    keyDown(state, press('KeyO'));
    expect(sample(state).heavy).toBe(true);
  });

  it('shows a key let go and pressed again within one tick as a new press', () => {
    const state = new ControlState();
    keyDown(state, press('KeyJ'));
    expect(sample(state).attack).toBe(true);
    state.release('KeyJ');
    keyDown(state, press('KeyJ'));
    state.release('KeyJ');
    expect([sample(state).attack, sample(state).attack, sample(state).attack]).toEqual([false, true, false]);
  });

  it('releases every key on focus loss', () => {
    const state = new ControlState();
    keyDown(state, press('KeyW'));
    keyDown(state, press('KeyJ'));
    state.releaseAll();
    expect(sample(state)).toEqual(createButtons());
  });

  it('ignores a held key until it has been released', () => {
    const state = new ControlState();
    keyDown(state, press('Space'));
    state.holdBack();
    expect(sample(state).jump).toBe(false);
    keyDown(state, press('Space', { repeat: true }));
    expect(sample(state).jump).toBe(false);
    state.release('Space');
    keyDown(state, press('Space'));
    expect(sample(state).jump).toBe(true);
  });
});

describe('movement', () => {
  const moved = (codes: readonly string[], yaw: number): InputFrame => {
    const state = new ControlState();
    for (const code of codes) keyDown(state, press(code));
    const out = frame();
    fillFrame(sample(state), 0, 0, yaw, out);
    return out;
  };

  it('is relative to the camera', () => {
    expect(moved(['KeyW'], 0).moveZ).toBeCloseTo(1);
    expect(moved(['KeyD'], 0).moveX).toBeCloseTo(-1);
    expect(moved(['KeyW'], Math.PI / 2).moveX).toBeCloseTo(1);
    expect(moved(['KeyD'], Math.PI / 2).moveZ).toBeCloseTo(1);
  });

  it('never exceeds length 1', () => {
    const out = moved(['KeyW', 'KeyD'], 0.7);
    expect(Math.hypot(out.moveX, out.moveZ)).toBeCloseTo(1);
  });

  it('has a dead zone of 0.2', () => {
    const out = { x: 0, y: 0 };
    deadZone(0.12, 0.12, out);
    expect(out).toEqual({ x: 0, y: 0 });
    deadZone(1, 0, out);
    expect(out.x).toBeCloseTo(1);
    deadZone(0.6, 0, out);
    expect(out.x).toBeCloseTo(0.5);
  });
});

describe('gamepad', () => {
  it('maps the standard layout and needs both triggers for the ultimate', () => {
    const state = new ControlState();
    const inUse = new PadInUse();
    const stick = { x: 0, y: 0 };
    const apply = (pads: readonly (PadSnapshot | null)[]): void => {
      inUse.update(pads);
      applyPads(inUse, state, stick);
    };
    apply([pad([2, 3, 6], [0, -1])]);
    expect(sample(state)).toMatchObject({ attack: true, heavy: true, special: false, ult: false });
    expect(stick.y).toBeCloseTo(1);
    apply([pad([4])]);
    expect(sample(state)).toMatchObject({ attack: false, heavy: false, special: true });
    apply([pad([6, 7])]);
    expect(sample(state)).toMatchObject({ attack: false, ult: true });
    apply([null]);
    expect(sample(state)).toEqual(createButtons());
  });

  it('has the slip on the left trigger, also as the first of the two for the ultimate', () => {
    const state = new ControlState();
    const inUse = new PadInUse();
    const stick = { x: 0, y: 0 };
    const apply = (held: readonly number[]) => {
      inUse.update([pad(held)]);
      applyPads(inUse, state, stick);
      return sample(state);
    };
    expect(apply([6])).toMatchObject({ slip: true, ult: false, guard: false });
    expect(apply([6, 7])).toMatchObject({ slip: true, ult: true });
    expect(apply([7])).toMatchObject({ slip: false, ult: false });
    expect(apply([5])).toMatchObject({ slip: false, guard: true });
  });

  it('confirms once and repeats a held direction', () => {
    const inUse = new PadInUse();
    const menu = new PadMenu();
    const seen: MenuAction[] = [];
    const update = (held: readonly number[], now: number): void => {
      inUse.update([pad(held)]);
      menu.update(inUse, now, (a) => void seen.push(a));
    };
    for (const now of [0, 100, 399]) update([0, 13], now);
    expect(seen).toEqual(['confirm', 'down']);
    update([13], 401);
    update([13], 530);
    expect(seen).toEqual(['confirm', 'down', 'down', 'down']);
  });

  it('notices each new press once, on any pad', () => {
    const inUse = new PadInUse();
    const other: PadSnapshot = { ...pad([0]), mapping: '' };
    const pressed = (pads: readonly (PadSnapshot | null)[]): boolean => {
      inUse.update(pads);
      return inUse.pressed;
    };
    expect(pressed([null, pad([], [1, 0])])).toBe(false);
    expect(pressed([null, pad([7])])).toBe(true);
    expect(pressed([null, pad([7])])).toBe(false);
    expect(pressed([null, pad([6])])).toBe(true);
    expect(pressed([other, pad([6])])).toBe(true);
    expect(inUse.pad).not.toBe(other);
    expect(pressed([])).toBe(false);
    expect(pressed([null, pad([7])])).toBe(true);
  });
});

describe('the wired input', () => {
  let next: (now: number) => void = () => {};
  let pads: (PadSnapshot | null)[] = [];
  let now = 0;
  const seen: string[] = [];

  beforeEach(() => {
    pads = [pad([]), pad([])];
    seen.length = now = 0;
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal('navigator', { getGamepads: () => pads });
    vi.stubGlobal('requestAnimationFrame', (cb: (now: number) => void) => {
      next = cb;
      return 1;
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  function wired() {
    const input = createGameInput(() => seen.push('press'), () => seen.push('lost'));
    input.onMenu((action) => seen.push(action));
    const out = frame();
    return {
      input,
      /** One picture and one tick of the fight. */
      read(): InputFrame {
        next((now += 16));
        input.read(0, out);
        return out;
      },
    };
  }

  // The first press starts the sound, and its own click should be heard.
  it('reports a pad press before the menus act on it', () => {
    const { read } = wired();
    read();
    expect(seen).toEqual([]);
    pads = [pad([0]), null];
    read();
    read();
    expect(seen).toEqual(['press', 'confirm']);
  });

  it('listens to the first pad until a button goes down on another, and from that press on to that one alone', () => {
    const { read } = wired();
    pads = [pad([], [1, 0]), pad([], [0, 1])];
    expect(read()).toMatchObject({ moveX: -1 });
    expect(read().moveZ).toBeCloseTo(0);
    pads = [pad([5], [1, 0]), pad([2], [0, 1])];
    // Both in one moment: the one already in use keeps its place.
    expect(read()).toMatchObject({ guard: true, attack: false, moveX: -1 });
    pads = [pad([5], [1, 0]), pad([])];
    read();
    pads = [pad([5], [1, 0]), pad([2], [0, 1])];
    expect(read()).toMatchObject({ guard: false, attack: true, moveZ: -1 });
    // Only its stick from now on, however far the other is pushed.
    pads = [pad([5], [1, 0]), pad([])];
    const still = read();
    expect(still).toMatchObject({ guard: false, attack: false });
    expect(Math.hypot(still.moveX, still.moveZ)).toBe(0);
  });

  it('takes the menus along to the pad pressed last, whatever the other one holds', () => {
    const { read } = wired();
    pads = [pad([0, 13]), pad([])];
    read();
    seen.length = 0;
    pads = [pad([0, 13]), pad([0, 13])];
    read();
    expect(seen).toEqual(['press', 'confirm', 'down']);
    seen.length = 0;
    pads = [pad([0, 13]), pad([9])];
    read();
    pads = [pad([]), pad([])];
    read();
    expect(seen).toEqual(['press', 'start']);
  });

  it('counts a press on the new pad as a press though the old one still holds the same button', () => {
    const { read } = wired();
    pads = [pad([2]), pad([])];
    expect(read().attack).toBe(true);
    pads = [pad([2]), pad([2])];
    // The fight sees presses only as a button that was up the tick before.
    expect([read().attack, read().attack]).toEqual([false, true]);
  });

  it('lets go of everything when the pad in use is pulled out, and says so once', () => {
    const { read } = wired();
    pads = [pad([5], [1, 0]), pad([0], [0, 1])];
    read();
    pads = [pad([5, 1], [1, 0]), pad([0], [0, 0])];
    expect(read()).toMatchObject({ guard: true, dash: true, moveX: -1 });
    seen.length = 0;
    pads = [null, pad([0])];
    // What lay on the other pad all along was not pressed.
    expect(read()).toEqual(frame());
    read();
    expect(seen).toEqual(['lost']);
    pads = [null, pad([])];
    read();
    pads = [null, pad([0])];
    expect(read().jump).toBe(true);
    expect(seen).toEqual(['lost', 'press', 'confirm']);
    pads = [];
    read();
    read();
    expect(seen).toEqual(['lost', 'press', 'confirm', 'lost']);
  });

  it('does not miss a pad nobody has touched, but one whose stick has been used', () => {
    const { read } = wired();
    read();
    pads = [null, pad([])];
    read();
    expect(seen).toEqual([]);
    pads = [null, pad([], [0.4, 0])];
    read();
    pads = [null, null];
    read();
    expect(seen).toEqual(['lost']);
  });

  it('works without anyone listening for a lost pad', () => {
    const input = createGameInput();
    const out = frame();
    pads = [pad([0])];
    next(16);
    input.read(0, out);
    expect(out.jump).toBe(true);
    pads = [];
    next(32);
    input.read(0, out);
    expect(out).toEqual(frame());
  });

  it("has the practice room's keys only while it is told it is there, and Tab keeps its own work elsewhere", () => {
    const { input, read } = wired();
    const key = (code: string): boolean => {
      const e = Object.assign(new Event('keydown', { cancelable: true }), { code, ctrlKey: false, altKey: false, metaKey: false, repeat: false });
      window.dispatchEvent(e);
      return e.defaultPrevented;
    };
    expect([key('Tab'), key('KeyH'), key('Backspace')]).toEqual([false, false, true]);
    expect(seen).toEqual(['back']);
    seen.length = 0;
    input.setRoom(true);
    expect([key('Tab'), key('KeyH'), key('Backspace')]).toEqual([true, true, true]);
    expect(seen).toEqual(['nextCombo', 'showCombo', 'restart']);
    read();
  });

  it("reports the controller's Back button and the two stick presses", () => {
    const { read } = wired();
    for (const button of [8, 10, 11]) {
      pads = [pad([button]), null];
      read();
      pads = [pad([]), null];
      read();
    }
    expect(seen.filter((a) => a !== 'press')).toEqual(['restart', 'nextCombo', 'showCombo']);
  });

  it('says which was used last, the keys or a controller', () => {
    const { input, read } = wired();
    expect(input.device).toBe('keys');
    pads = [pad([2]), null];
    read();
    expect(input.device).toBe('pad');
    window.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { code: 'KeyJ', ctrlKey: false, altKey: false, metaKey: false, repeat: false }));
    pads = [pad([]), null];
    read();
    expect(input.device).toBe('keys');
    pads = [pad([], [0, 1]), null];
    read();
    expect(input.device).toBe('pad');
  });
});

describe('two people', () => {
  let next: (now: number) => void = () => {};
  let pads: (PadSnapshot | null)[] = [];
  let now = 0;
  let page: EventTarget;
  const seen: string[] = [];

  beforeEach(() => {
    pads = [];
    seen.length = now = 0;
    page = new EventTarget();
    vi.stubGlobal('window', page);
    vi.stubGlobal('navigator', { getGamepads: () => pads });
    vi.stubGlobal('requestAnimationFrame', (cb: (now: number) => void) => {
      next = cb;
      return 1;
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  const key = (type: 'keydown' | 'keyup', code: string): void => {
    page.dispatchEvent(Object.assign(new Event(type), { code, ctrlKey: false, altKey: false, metaKey: false, repeat: false }));
  };
  function two(seats: Seats) {
    const input = createGameInput(() => {}, () => seen.push('pad lost'));
    input.onMenu((action) => seen.push(action));
    input.onSeatLost((who) => seen.push(`lost ${who}`));
    input.setSeats(seats);
    const out = [frame(), frame()] as const;
    return {
      input,
      read(): readonly [InputFrame, InputFrame] {
        next((now += 16));
        input.read(0, out[0], 0);
        input.read(0, out[1], 1);
        return out;
      },
    };
  }

  it('each have their own half of the keyboard, at the same time', () => {
    const { read } = two(['keysLeft', 'keysRight']);
    for (const code of ['KeyD', 'KeyF', 'ArrowUp', 'KeyK', 'KeyM']) key('keydown', code);
    const [one, other] = read();
    expect(one).toMatchObject({ moveX: -1, moveZ: 0, attack: true, heavy: false, ult: false });
    expect(other).toMatchObject({ moveZ: 1, attack: false, heavy: true, ult: true });
  });

  it('are never moved by a key of the other half', () => {
    const { read } = two(['keysLeft', 'keysRight']);
    for (const code of Object.keys(LEFT_KEYS)) key('keydown', code);
    expect(read()[1]).toEqual(frame());
    for (const code of Object.keys(LEFT_KEYS)) key('keyup', code);
    for (const code of Object.keys(RIGHT_KEYS)) key('keydown', code);
    read();
    expect(read()[0]).toEqual(frame());
    expect(Object.keys(LEFT_KEYS).filter((code) => code in RIGHT_KEYS)).toEqual([]);
  });

  it('each have their own controller, and the other one does nothing', () => {
    pads = [pad([2], [1, 0]), null, pad([3], [0, -1])];
    const { read, input } = two([0, 2]);
    const [one, other] = read();
    expect(one).toMatchObject({ attack: true, heavy: false, moveX: -1 });
    expect(other).toMatchObject({ attack: false, heavy: true, moveZ: 1 });
    expect(input.pads).toEqual([true, false, true, false]);
    expect(input.down).toEqual([true, false, true, false]);
    key('keydown', 'KeyJ');
    expect(read()[0].attack).toBe(true);
    expect(read()[1]).toMatchObject({ attack: false });
  });

  it('count what is held at the start only after a release, both of them', () => {
    pads = [pad([2])];
    const { read, input } = two(['keysLeft', 0]);
    key('keydown', 'KeyF');
    input.holdBack();
    const [one, other] = read();
    expect([one.attack, other.attack]).toEqual([false, false]);
    key('keyup', 'KeyF');
    key('keydown', 'KeyF');
    pads = [pad([])];
    read();
    pads = [pad([2])];
    const [again, too] = read();
    expect([again.attack, too.attack]).toEqual([true, true]);
  });

  it('are told whose controller has been pulled out, once, and not of one that nobody has', () => {
    pads = [pad([]), pad([])];
    const { read } = two(['keys', 1]);
    read();
    pads = [null, pad([])];
    read();
    expect(seen).toEqual([]);
    pads = [null, null];
    read();
    read();
    expect(seen).toEqual(['lost 1']);
    pads = [null, pad([])];
    read();
    pads = [null, null];
    read();
    expect(seen).toEqual(['lost 1', 'lost 1']);
  });

  it('hear the Start of either controller, also when the other presses at the same moment', () => {
    pads = [pad([]), pad([])];
    const { read, input } = two([0, 1]);
    input.shareMenus(true);
    pads = [pad([2]), pad([])];
    read();
    seen.length = 0;
    pads = [pad([2, 3]), pad([9])];
    read();
    expect(seen).toEqual(['start']);
  });

  it('are one person again on everything without seats', () => {
    const { read, input } = two(['keysLeft', 'keysRight']);
    input.setSeats(null);
    key('keydown', 'KeyJ');
    const [one, other] = read();
    expect([one.attack, other.attack]).toEqual([true, false]);
  });

  /** The controls a frame shows, with the camera looking along +z. */
  function shown(f: InputFrame): Control[] {
    const on: Control[] = [];
    if (f.moveZ > 0.5) on.push('forward');
    if (f.moveZ < -0.5) on.push('back');
    if (f.moveX > 0.5) on.push('left');
    if (f.moveX < -0.5) on.push('right');
    for (const c of ['attack', 'heavy', 'special', 'dash', 'jump', 'guard', 'slip', 'ult', 'tag'] as const) if (f[c]) on.push(c);
    return on;
  }

  it('find every key as their seat of now has it, whatever it meant before', () => {
    const { read, input } = two(['keysLeft', 'keysRight']);
    const none = {};
    const turns: readonly [Seats | null, Readonly<Record<string, Control>>, Readonly<Record<string, Control>>][] = [
      [null, GAME_KEYS, none],
      [['keysRight', 'keysLeft'], RIGHT_KEYS, LEFT_KEYS],
      [null, GAME_KEYS, none],
      [['keysLeft', 'keysRight'], LEFT_KEYS, RIGHT_KEYS],
      [[0, 'keys'], none, GAME_KEYS],
      [['keysLeft', 'keysRight'], LEFT_KEYS, RIGHT_KEYS],
    ];
    turns.forEach(([seats, first, second], turn) => {
      input.setSeats(seats);
      for (const code of new Set([GAME_KEYS, LEFT_KEYS, RIGHT_KEYS].flatMap((keys) => Object.keys(keys)))) {
        key('keydown', code);
        const is = read().map(shown);
        key('keyup', code);
        read();
        const should = [first, second].map((keys) => (keys[code] ? [keys[code]] : []));
        expect(is, `${code} in turn ${turn}`).toEqual(should);
      }
    });
  });

  it('take nothing held along to other seats, neither a key nor a button nor the stick', () => {
    pads = [pad([2, 5], [1, 0])];
    const { read, input } = two(['keysLeft', 0]);
    key('keydown', 'KeyF');
    key('keydown', 'KeyD');
    expect(read().map(shown)).toEqual([['right', 'attack'], ['right', 'attack', 'guard']]);
    input.setSeats([0, 'keys']);
    input.holdBack();
    // The stick counts at once, as at the start of a fight.
    expect(read().map(shown)).toEqual([['right'], []]);
    key('keydown', 'KeyD');
    key('keyup', 'KeyF');
    pads = [pad([5])];
    expect(read().map(shown)).toEqual([[], ['right']]);
    pads = [pad([2, 5])];
    expect(read().map(shown)).toEqual([['attack'], ['right']]);
    pads = [pad([])];
    input.setSeats(['keysLeft', 'keysRight']);
    input.holdBack();
    expect(read().map(shown)).toEqual([[], []]);
  });
});

describe('the menus', () => {
  let next: (now: number) => void = () => {};
  let pads: (PadSnapshot | null)[] = [];
  let now = 0;
  const seen: string[] = [];

  beforeEach(() => {
    pads = [pad([]), pad([])];
    seen.length = now = 0;
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal('navigator', { getGamepads: () => pads });
    vi.stubGlobal('requestAnimationFrame', (cb: (now: number) => void) => {
      next = cb;
      return 1;
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  function menus(shared: boolean) {
    const input = createGameInput();
    input.onMenu((action, slot) => seen.push(`${slot} ${action}`));
    input.shareMenus(shared);
    const frames = (ms: number): void => {
      for (const until = now + ms; now < until;) next((now += 20));
    };
    frames(20);
    return { input, frames };
  }

  it('of two people hear both controllers at once, stick and d-pad, each with a repeat of its own', () => {
    const { frames } = menus(true);
    pads = [pad([]), pad([], [0, 1])];
    frames(200);
    expect(seen).toEqual(['1 down']);
    pads = [pad([15]), pad([], [0, 1])];
    frames(180);
    expect(seen).toEqual(['1 down', '0 right']);
    // The second has now been down for 400 ms and the first for 200.
    frames(40);
    expect(seen).toEqual(['1 down', '0 right', '1 down']);
    pads = [pad([15]), pad([])];
    frames(200);
    expect(seen).toEqual(['1 down', '0 right', '1 down', '0 right']);
    seen.length = 0;
    pads = [pad([15, 0]), pad([1])];
    frames(20);
    expect(seen).toEqual(['0 confirm', '1 back']);
  });

  it('of one person hear only the pad in use, as ever', () => {
    const { frames } = menus(false);
    pads = [pad([]), pad([], [0, 1])];
    frames(1000);
    expect(seen).toEqual([]);
    pads = [pad([], [1, 0]), pad([0], [0, 1])];
    frames(20);
    expect(seen).toEqual(['1 confirm', '1 down']);
  });

  it('do not hear a button twice when a second person comes in or goes', () => {
    const { input, frames } = menus(false);
    pads = [pad([0]), pad([])];
    frames(40);
    input.shareMenus(true);
    frames(40);
    expect(seen).toEqual(['0 confirm']);
    pads = [pad([]), pad([1])];
    frames(40);
    input.shareMenus(false);
    frames(40);
    expect(seen).toEqual(['0 confirm', '1 back']);
  });

  it('name no controller for a key', () => {
    const page = new EventTarget();
    vi.stubGlobal('window', page);
    menus(true);
    page.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Escape', ctrlKey: false, altKey: false, metaKey: false, repeat: false }));
    expect(seen).toEqual(['null pause']);
  });
});
