import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { DeviceStatus, GraphicsState, MatchChoice, MenuAction, PlaceId, RoomSetup, ScreenId, Settings, StageStats, UiHandlers, UltView } from '../../src/core/contracts';
import { DEFAULT_SETTINGS, PRESETS, SETTINGS_KEY, writeSettings } from '../../src/core/settings';
import type { FighterId } from '../../src/core/types';
import { PLACE_IDS } from '../../src/render/arena/places/names';
import { startGame } from '../../src/game/app';
import type { Seats } from '../../src/input/seats';
import { DEFAULT_ROOM } from '../../src/ui/fightOptions';

class FakeUi {
  screen: ScreenId = 'loading';
  readonly setNotice = vi.fn((_message: string | null) => {});
  readonly showError = vi.fn((_message: string) => { this.screen = 'error'; });
  show(screen: ScreenId): void { this.screen = screen; }
  readonly setSettings = vi.fn((_settings: Settings) => {});
  seats: Seats | null = null;
  setSeats(seats: Seats): void { this.seats = seats; }
  setPads(): void {}
  two = false;
  readonly handleMenu = vi.fn((_action: MenuAction, _slot: number | null) => {});
  setDevices(): void {}
  readonly setRoomPlace = vi.fn((_place: PlaceId) => {});
  setRoomDevice(): void {}
  readonly setLoading = vi.fn((_progress: number, _label: string) => {});
  openUlt(): void {}
  closeUlt(): void {}
  readonly updateUlt = vi.fn((_view: UltView) => {});
}

class FakeRecognizer {
  camera: DeviceStatus = 'off';
  mic: DeviceStatus = 'off';
  readonly prepare = vi.fn(async () => {});
  readonly start = vi.fn((_fighter: FighterId) => {});
  readonly stop = vi.fn(() => {});
  readonly dispose = vi.fn(() => {});
  poll() { return { sign: {}, shout: {} }; }
}

class FakeFight {
  active = false;
  readonly pause = vi.fn(() => {});
  readonly frame = vi.fn(() => {});
  match: { phase: string } | null = null;
  readonly start = vi.fn((_choice: MatchChoice) => { this.active = true; });
  readonly step = vi.fn(() => {});
  readonly resume = vi.fn(() => {});
  readonly setPractice = vi.fn((_setup: RoomSetup) => {});
  readonly restart = vi.fn(() => {});
  readonly showCombo = vi.fn(() => {});
  end(): void { this.active = false; }
  timeScale(): number { return 1; }
}

interface Parts {
  ui: FakeUi;
  recognizer: FakeRecognizer;
  fight: FakeFight;
  handlers: UiHandlers;
  graphics(state: GraphicsState): void;
  /** The pad in use has been pulled out. */
  padLost(): void;
  seatLost(): void;
  /** Which controllers are plugged in, and who the input was told has which. */
  pads: boolean[];
  seated: Seats | null;
  /** Whether the menus hear every controller, and what the input tells of them. */
  shared: boolean | null;
  /** Whether the input was told that the practice room's fight is on. */
  roomKeys: boolean | null;
  menu(action: MenuAction, slot: number | null): void;
  /** What the world was loaded with. */
  loaded: Settings;
  stats: StageStats;
  setGraphics: Mock<(...args: unknown[]) => void>;
  setAmount: Mock<(...args: unknown[]) => void>;
  setVolume: Mock<(...args: unknown[]) => void>;
  /** When the effects were stopped. */
  heard: string[];
  restore: Mock<() => Promise<boolean>>;
  resample: Mock<() => Promise<boolean>>;
  complete: Mock<() => Promise<boolean> | null>;
  render: Mock<(frameMs: number) => void>;
  want: Mock<(...args: unknown[]) => Promise<void>>;
  warmUp: Mock<() => void>;
  /** The arena that stands, and the one way to change it. */
  stands: PlaceId;
  setPlace: Mock<(id: PlaceId) => Promise<boolean>>;
}

/** What the app has joined together. The loop and the rules for the devices are the real ones. */
const parts = vi.hoisted(() => ({}) as Parts);

vi.mock('../../src/input/input', () => ({
  createGameInput: (_press: () => void, lost: () => void) => {
    parts.padLost = lost;
    return {
      onMenu: (cb: Parts['menu']) => { parts.menu = cb; },
      shareMenus: (on: boolean) => { parts.shared = on; },
      onSeatLost: (cb: () => void) => { parts.seatLost = cb; },
      pads: parts.pads,
      down: [false, false, false, false],
      setSeats: (seats: Seats | null) => { parts.seated = seats; },
      setRoom: (on: boolean) => { parts.roomKeys = on; },
      device: 'keys',
    };
  },
}));
vi.mock('../../src/ultimate/recognizer', () => ({ createRecognizer: () => parts.recognizer }));
vi.mock('../../src/ui/ui', () => ({
  createUi: (_host: HTMLElement, handlers: UiHandlers) => {
    parts.handlers = handlers;
    return parts.ui;
  },
}));
vi.mock('../../src/game/backdrop', () => ({ createBackdrop: () => ({ frame: () => {}, invalidate: () => {} }) }));
vi.mock('../../src/game/fight', () => ({ createFight: () => parts.fight }));
vi.mock('../../src/game/contacts', () => ({ createContacts: () => () => {} }));
vi.mock('../../src/game/sound', () => ({
  createSound: () => ({
    unlock: () => {}, play: () => {},
    stopEffects: () => { parts.heard.push('effects stopped'); },
    setVolume: (value: number) => parts.setVolume(value),
  }),
}));
vi.mock('../../src/game/boot', () => ({
  MissingFile: class extends Error {},
  loadWorld: async (_canvas: unknown, _ui: unknown, settings: Settings) => {
    parts.loaded = settings;
    return {
      stage: {
        stats: parts.stats, camera: {}, contacts: [], casters: [], resize: () => {}, render: parts.render,
        setGraphics: parts.setGraphics,
        onGraphics: (tell: Parts['graphics']) => { parts.graphics = tell; },
      },
      arena: { update: () => {}, get place() { return parts.stands; } },
      setPlace: parts.setPlace,
      fx: { update: () => {}, setAmount: parts.setAmount },
      cast: { want: parts.want, has: () => true, present: [] },
      restore: parts.restore,
      resample: parts.resample,
      complete: parts.complete,
      isDrawn: () => parts.warmUp.mock.calls.length > 0,
      warmUp: parts.warmUp,
    };
  },
}));

/** In the tower, which stands from the start: nothing has to be put up. */
const CHOICE: MatchChoice = { player: 'tamsin', cpu: 'juno', difficulty: 'normal', options: { clock: true, rounds: 3, place: 'tower' } };
const at = (place: PlaceId | 'any'): MatchChoice => ({ ...CHOICE, options: { clock: true, rounds: 3, place } });
const page = Object.assign(new EventTarget(), { hidden: false, createElement: () => ({ getContext: () => ({}) }) });
let queued: ((now: number) => void) | null = null;
let now = 0;
const stored = new Map<string, string>();

function frame(): void {
  const next = queued!;
  queued = null;
  now += 16;
  next(now);
}

function hide(hidden: boolean): void {
  page.hidden = hidden;
  page.dispatchEvent(new Event('visibilitychange'));
}

/** Drawing that takes until the test says how it ended. */
function drawing(of: Mock<() => Promise<boolean>> | Mock<() => Promise<boolean> | null>): { end(whole: boolean): Promise<void>; fail(error: Error): Promise<void> } {
  let resolve!: (whole: boolean) => void;
  let reject!: (error: Error) => void;
  of.mockImplementationOnce(() => new Promise<boolean>((yes, no) => {
    resolve = yes;
    reject = no;
  }));
  const heard = () => new Promise<void>((done) => setTimeout(done, 0));
  return {
    end: (whole) => (resolve(whole), heard()),
    fail: (error) => (reject(error), heard()),
  };
}

const notice = () => parts.ui.setNotice.mock.lastCall?.[0] ?? null;

const open = () => startGame({} as HTMLCanvasElement, {} as HTMLElement);

async function openFight(): Promise<void> {
  parts.recognizer.camera = parts.recognizer.mic = 'ready';
  await open();
  parts.handlers.onStart(CHOICE);
  expect(parts.ui.screen).toBe('fight');
}

/** The error screen, and nothing going on behind it. */
function expectEnded(why: string): void {
  expect(parts.ui.showError.mock.calls).toEqual([[expect.stringContaining(why)]]);
  expect(parts.recognizer.dispose).toHaveBeenCalled();
  expect(queued).toBeNull();
  expect(parts.heard.at(-1)).toBe('effects stopped');
}

beforeEach(() => {
  Object.assign(parts, {
    ui: new FakeUi(), recognizer: new FakeRecognizer(), fight: new FakeFight(), pads: [false, false, false, false], seated: null, shared: null, roomKeys: null,
    stats: { fps: 60, frameMs: 16, onePercentLowFps: 60, gpuMs: -1, rhythmMs: 1000 / 60, renderScale: 1, drawCalls: 0, triangles: 0 },
    setGraphics: vi.fn(), setAmount: vi.fn(), setVolume: vi.fn(), restore: vi.fn(async () => true), resample: vi.fn(async () => true), complete: vi.fn(() => null), render: vi.fn(), heard: [], want: vi.fn(async () => {}), warmUp: vi.fn(), stands: 'tower',
    setPlace: vi.fn(async (id: PlaceId) => {
      parts.stands = id;
      return true;
    }),
  });
  stored.clear();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => { stored.set(key, value); },
  });
  page.hidden = false;
  queued = null;
  vi.stubGlobal('document', page);
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('location', { search: '' });
  // A browser that remembers that the player allowed both.
  vi.stubGlobal('navigator', { permissions: { query: async () => ({ state: 'granted' }) } });
  vi.stubGlobal('requestAnimationFrame', (cb: (now: number) => void) => {
    queued = cb;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', () => {
    queued = null;
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the running game', () => {
  it('leaves the camera and mic off when the page opens', async () => {
    await open();
    frame();
    await new Promise((resolve) => setTimeout(resolve, 0));
    frame();
    expect(parts.ui.screen).toBe('title');
    expect(parts.recognizer.prepare).not.toHaveBeenCalled();
  });

  it('pauses while the graphics are away, and says so', async () => {
    await openFight();
    parts.graphics('lost');
    expect(parts.fight.pause).toHaveBeenCalled();
    expect(parts.ui.screen).toBe('pause');
    expect(parts.ui.setNotice.mock.lastCall).toEqual([expect.stringContaining('graphics stopped')]);
    parts.graphics('back');
    await vi.waitFor(() => expect(parts.ui.setNotice.mock.lastCall).toEqual([null]));
    // The player goes on when ready.
    expect(parts.ui.screen).toBe('pause');
    expect(parts.restore).toHaveBeenCalledTimes(1);
  });

  it('waits under the same notice until everything has been drawn again, whatever is pressed', async () => {
    await openFight();
    const again = drawing(parts.restore);
    parts.graphics('lost');
    const said = notice();
    parts.graphics('back');
    parts.fight.step.mockClear();
    for (let k = 0; k < 5; k++) {
      frame();
      parts.handlers.onResume();
    }
    expect(parts.ui.screen).toBe('pause');
    expect(notice()).toBe(said);
    expect(parts.fight.resume).not.toHaveBeenCalled();
    expect(parts.fight.step).not.toHaveBeenCalled();
    // Frames that wait for this say nothing about how fast the game runs.
    expect(parts.render.mock.lastCall).toEqual([0]);
    await again.end(true);
    expect(notice()).toBeNull();
    expect(parts.ui.screen).toBe('pause');
    parts.handlers.onResume();
    expect(parts.ui.screen).toBe('fight');
    expect(parts.fight.resume).toHaveBeenCalledTimes(1);
    frame();
    expect(parts.render.mock.lastCall).toEqual([16]);
  });

  it('goes on waiting when they go again before that', async () => {
    await openFight();
    const [first, second] = [drawing(parts.restore), drawing(parts.restore)];
    parts.graphics('lost');
    parts.graphics('back');
    parts.graphics('lost');
    await first.end(false);
    expect(notice()).toContain('graphics stopped');
    parts.graphics('back');
    parts.handlers.onResume();
    expect(parts.ui.screen).toBe('pause');
    expect(notice()).toContain('graphics stopped');
    await second.end(true);
    expect(notice()).toBeNull();
    expect(parts.restore).toHaveBeenCalledTimes(2);
  });

  it('starts a fight paused while everything is drawn again', async () => {
    parts.recognizer.camera = 'ready';
    await open();
    const again = drawing(parts.restore);
    parts.graphics('lost');
    parts.graphics('back');
    parts.handlers.onStart(CHOICE);
    expect(parts.ui.screen).toBe('pause');
    await again.end(true);
    expect([parts.ui.screen, notice()]).toEqual(['pause', null]);
    expect(parts.resample).not.toHaveBeenCalled();
  });

  it.each(['title', 'settings', 'results', 'loading'] as const)('stays on the %s screen when they come back there', async (screen) => {
    await open();
    parts.ui.screen = screen;
    const again = drawing(parts.restore);
    parts.graphics('lost');
    parts.graphics('back');
    expect(notice()).toContain('graphics stopped');
    await again.end(true);
    expect([parts.ui.screen, notice()]).toEqual([screen, null]);
  });

  it('ends once when they stay away after all, and says nothing more', async () => {
    await openFight();
    const again = drawing(parts.restore);
    parts.graphics('lost');
    parts.graphics('back');
    parts.graphics('lost');
    parts.graphics('gone');
    parts.ui.setNotice.mockClear();
    await again.end(false);
    expectEnded('did not come back');
    expect(parts.ui.setNotice).not.toHaveBeenCalled();
  });

  it('ends with a message when it cannot be drawn again', async () => {
    await openFight();
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const again = drawing(parts.restore);
    parts.graphics('lost');
    parts.graphics('back');
    const broken = new Error('broken');
    await again.fail(broken);
    expect(log).toHaveBeenCalledWith(broken);
    expectEnded('had to stop');
  });

  it('pauses when the pad in use is pulled out in a fight, and does nothing elsewhere', async () => {
    await open();
    parts.ui.screen = 'title';
    parts.padLost();
    expect(parts.ui.screen).toBe('title');
    parts.recognizer.camera = parts.recognizer.mic = 'ready';
    parts.handlers.onStart(CHOICE);
    expect(parts.ui.screen).toBe('fight');
    parts.padLost();
    expect(parts.fight.pause).toHaveBeenCalledTimes(1);
    expect(parts.ui.screen).toBe('pause');
  });

  it('starts a fight paused if the graphics went before it', async () => {
    parts.recognizer.camera = 'ready';
    await open();
    parts.graphics('lost');
    parts.handlers.onStart(CHOICE);
    expect(parts.ui.screen).toBe('pause');
  });

  it('plays a rematch by the same clock and rounds', async () => {
    await open();
    parts.recognizer.camera = parts.recognizer.mic = 'ready';
    const choice: MatchChoice = { ...CHOICE, options: { clock: false, rounds: 1, place: 'tower' } };
    parts.handlers.onStart(choice);
    parts.handlers.onRematch();
    expect(parts.fight.start.mock.calls).toEqual([[choice], [choice]]);
  });

  /** The page's clock, which letting a frame be drawn waits on. */
  const clock = (): void => { Object.assign(window, { setTimeout, clearTimeout }); };

  it('has all four of a team fight built and drawn once behind the loading screen', async () => {
    parts.recognizer.camera = parts.recognizer.mic = 'ready';
    await open();
    clock();
    const choice: MatchChoice = { ...CHOICE, partners: ['ibo', 'quill'] };
    parts.handlers.onStart(choice);
    expect(parts.ui.screen).toBe('loading');
    expect(parts.fight.start).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(parts.ui.screen).toBe('fight'));
    expect(parts.want).toHaveBeenLastCalledWith(['tamsin', 'juno', 'ibo', 'quill'], 4);
    expect(parts.warmUp).toHaveBeenCalledTimes(1);
    // A rematch keeps the teams, who are all drawn already.
    parts.handlers.onRematch();
    expect(parts.fight.start.mock.calls).toEqual([[choice], [choice]]);
    expect(parts.ui.screen).toBe('fight');
  });

  it('begins once when another fight is asked for while the first is still getting ready', async () => {
    parts.recognizer.camera = parts.recognizer.mic = 'ready';
    await open();
    clock();
    const second: MatchChoice = { ...CHOICE, partners: ['quill', 'ibo'] };
    parts.handlers.onStart({ ...CHOICE, partners: ['ibo', 'quill'] });
    parts.handlers.onStart(second);
    await vi.waitFor(() => expect(parts.fight.start).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(parts.fight.start.mock.calls).toEqual([[second]]);
    expect(parts.warmUp).toHaveBeenCalledTimes(1);
  });

  it('starts a fight of one against one after one of teams at once, and asks for no more than those two', async () => {
    parts.recognizer.camera = parts.recognizer.mic = 'ready';
    await open();
    clock();
    parts.handlers.onStart({ ...CHOICE, partners: ['ibo', 'quill'] });
    await vi.waitFor(() => expect(parts.ui.screen).toBe('fight'));
    parts.handlers.onQuit();
    parts.ui.show('title');
    parts.handlers.onStart(CHOICE);
    expect(parts.ui.screen).toBe('fight');
    expect(parts.want.mock.lastCall).toEqual([['tamsin', 'juno']]);
    expect(parts.fight.start.mock.lastCall).toEqual([CHOICE]);
    expect(parts.warmUp).toHaveBeenCalledTimes(1);
  });

  it('lets nobody stand on both sides of a team fight', async () => {
    parts.recognizer.camera = parts.recognizer.mic = 'ready';
    await open();
    clock();
    parts.handlers.onStart({ ...CHOICE, partners: ['tamsin', 'juno'] });
    await vi.waitFor(() => expect(parts.fight.start).toHaveBeenCalled());
    const { player, cpu, partners } = parts.fight.start.mock.lastCall![0];
    expect(new Set([player, cpu, ...partners!]).size).toBe(4);
  });

  it('ends with a message when the graphics stay away', async () => {
    await openFight();
    parts.graphics('lost');
    parts.graphics('gone');
    expectEnded('did not come back');
  });

  it('ends with a message when a frame throws, and logs the error', async () => {
    await openFight();
    const broken = new Error('broken');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    parts.fight.frame.mockImplementation(() => { throw broken; });
    frame();
    expect(log).toHaveBeenCalledWith(broken);
    expectEnded('had to stop');
  });

  it('stops reading in Practice while the page is hidden, and goes on after', async () => {
    await open();
    parts.ui.show('practice');
    parts.handlers.onPractice('juno');
    const { start, stop } = parts.recognizer;
    start.mockClear();
    stop.mockClear();
    hide(true);
    expect(stop).toHaveBeenCalled();
    expect(start).not.toHaveBeenCalled();
    hide(false);
    expect(start.mock.calls).toEqual([['juno']]);
  });
});

const KEPT: Settings = { preset: 'low', graphics: { ...PRESETS.low }, custom: null, autoMost: 'high', showFps: false, sfx: 0.3 };

describe('what loading left for later', () => {
  const OTHER: MatchChoice = { player: 'ibo', cpu: 'quill', difficulty: 'hard' };

  it('is done behind the title, which is up meanwhile, and is not counted as slow', async () => {
    const rest = drawing(parts.complete);
    await open();
    expect([parts.ui.screen, notice()]).toEqual(['title', null]);
    frame();
    frame();
    expect(parts.render.mock.lastCall).toEqual([0]);
    await rest.end(true);
    frame();
    expect(parts.render.mock.lastCall).toEqual([16]);
  });

  it('is waited for by a fight, on the loading screen', async () => {
    const rest = drawing(parts.complete);
    await open();
    parts.recognizer.camera = 'ready';
    parts.handlers.onStart(CHOICE);
    frame();
    expect(parts.ui.screen).toBe('loading');
    expect(parts.fight.start).not.toHaveBeenCalled();
    await rest.end(true);
    expect(parts.ui.screen).toBe('fight');
    expect(parts.fight.start).toHaveBeenCalledTimes(1);
  });

  it('is done before the camera and mic are asked for, which take as much memory to load', async () => {
    Object.assign(window, { setTimeout, clearTimeout });
    const rest = drawing(parts.complete);
    await open();
    parts.handlers.onStart(CHOICE);
    expect(parts.ui.screen).toBe('loading');
    expect(parts.recognizer.prepare).not.toHaveBeenCalled();
    await rest.end(true);
    expect(parts.recognizer.prepare).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(parts.ui.screen).toBe('fight'));
    expect(parts.fight.start).toHaveBeenCalledTimes(1);
  });

  it('asks for neither, and leaves the error on the screen, when it cannot be drawn', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const rest = drawing(parts.complete);
    await open();
    parts.handlers.onStart(CHOICE);
    parts.handlers.onAllowDevices();
    await rest.fail(new Error('broken'));
    expectEnded('had to stop');
    expect(parts.ui.screen).toBe('error');
    expect(parts.recognizer.prepare).not.toHaveBeenCalled();
  });

  it('is done before Practice asks for them, which says meanwhile that they are loading', async () => {
    const rest = drawing(parts.complete);
    await open();
    parts.ui.screen = 'practice';
    frame();
    expect(parts.ui.updateUlt.mock.lastCall).toEqual([expect.objectContaining({ camera: 'off', mic: 'off' })]);
    // Twice, as by a double click.
    parts.handlers.onAllowDevices();
    parts.handlers.onAllowDevices();
    frame();
    expect(parts.ui.updateUlt.mock.lastCall).toEqual([expect.objectContaining({ camera: 'loading', mic: 'loading' })]);
    expect(parts.recognizer.prepare).not.toHaveBeenCalled();
    await rest.end(true);
    expect(parts.recognizer.prepare).toHaveBeenCalledTimes(1);
    parts.recognizer.camera = 'asking';
    frame();
    expect(parts.ui.updateUlt.mock.lastCall).toEqual([expect.objectContaining({ camera: 'asking', mic: 'off' })]);
  });

  it('is followed by no question for them once Practice was left', async () => {
    const rest = drawing(parts.complete);
    await open();
    parts.ui.screen = 'practice';
    parts.handlers.onAllowDevices();
    parts.ui.screen = 'title';
    await rest.end(true);
    expect(parts.recognizer.prepare).not.toHaveBeenCalled();
    // Back there, the button is to be pressed again.
    parts.ui.screen = 'practice';
    frame();
    expect(parts.ui.updateUlt.mock.lastCall).toEqual([expect.objectContaining({ camera: 'off', mic: 'off' })]);
    parts.handlers.onAllowDevices();
    expect(parts.recognizer.prepare).toHaveBeenCalledTimes(1);
  });

  it('is waited for once by the last of several fights asked for', async () => {
    const rest = drawing(parts.complete);
    await open();
    parts.recognizer.camera = 'ready';
    parts.handlers.onStart(CHOICE);
    parts.handlers.onStart(OTHER);
    await rest.end(true);
    expect(parts.fight.start.mock.calls.map(([choice]) => choice.player)).toEqual(['ibo']);
  });

  it('comes before another number of samples, which is then drawn too', async () => {
    const rest = drawing(parts.complete);
    await open();
    parts.recognizer.camera = 'ready';
    parts.handlers.onSettings({ ...DEFAULT_SETTINGS, preset: 'custom', graphics: { ...PRESETS.ultra, smoothing: DEFAULT_SETTINGS.graphics.smoothing === 'x2' ? 'x4' : 'x2' } });
    parts.handlers.onStart(CHOICE);
    expect(parts.resample).not.toHaveBeenCalled();
    await rest.end(true);
    expect(parts.resample).toHaveBeenCalledTimes(1);
    expect(parts.ui.screen).toBe('fight');
  });

  it('is drawn again before a fight when the samples were changed and changed back meanwhile', async () => {
    const rest = drawing(parts.complete);
    await open();
    parts.recognizer.camera = 'ready';
    const { graphics } = DEFAULT_SETTINGS;
    const other = graphics.smoothing === 'x2' ? 'x4' : 'x2';
    parts.handlers.onSettings({ ...DEFAULT_SETTINGS, preset: 'custom', graphics: { ...graphics, smoothing: other } });
    parts.handlers.onSettings(DEFAULT_SETTINGS);
    await rest.end(true);
    parts.handlers.onStart(CHOICE);
    await vi.waitFor(() => expect(parts.ui.screen).toBe('fight'));
    expect(parts.resample).toHaveBeenCalledTimes(1);
    // From then on it is the same for all of it.
    parts.handlers.onStart(CHOICE);
    expect(parts.resample).toHaveBeenCalledTimes(1);
  });

  it('is not drawn again for any other setting', async () => {
    const rest = drawing(parts.complete);
    await open();
    parts.recognizer.camera = 'ready';
    parts.handlers.onSettings({ ...DEFAULT_SETTINGS, sfx: 0.1 });
    await rest.end(true);
    parts.handlers.onStart(CHOICE);
    expect(parts.ui.screen).toBe('fight');
    expect(parts.resample).not.toHaveBeenCalled();
  });

  it.each([['ready', 0], ['off', 1]] as const)('ends the game with a message when the fight after it cannot start, devices %s', async (camera, asked) => {
    Object.assign(window, { setTimeout, clearTimeout });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const rest = drawing(parts.complete);
    await open();
    parts.recognizer.camera = camera;
    const broken = new Error('broken');
    parts.fight.start.mockImplementationOnce(() => { throw broken; });
    parts.handlers.onStart(CHOICE);
    await rest.end(true);
    await vi.waitFor(() => expect(parts.ui.screen).toBe('error'));
    expect(log).toHaveBeenCalledWith(broken);
    expectEnded('could not start');
    expect(parts.recognizer.prepare).toHaveBeenCalledTimes(asked);
  });

  it('is left to what brings the graphics back when they go meanwhile, and a fight then starts paused', async () => {
    const [rest, again] = [drawing(parts.complete), drawing(parts.restore)];
    await open();
    parts.recognizer.camera = 'ready';
    parts.handlers.onStart(CHOICE);
    parts.graphics('lost');
    await rest.end(false);
    expect(parts.ui.screen).toBe('pause');
    parts.graphics('back');
    expect(notice()).toContain('graphics stopped');
    await again.end(true);
    expect([parts.ui.screen, notice()]).toEqual(['pause', null]);
    parts.handlers.onResume();
    expect(parts.ui.screen).toBe('fight');
  });

  it('ends the game with a message when it cannot be drawn', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const rest = drawing(parts.complete);
    await open();
    const broken = new Error('broken');
    await rest.fail(broken);
    expect(log).toHaveBeenCalledWith(broken);
    expectEnded('had to stop');
  });
});

describe('the arena', () => {
  const clock = (): void => { Object.assign(window, { setTimeout, clearTimeout }); };
  const ready = async (): Promise<void> => {
    parts.recognizer.camera = parts.recognizer.mic = 'ready';
    await open();
    clock();
  };
  const fought = (): (PlaceId | 'any' | undefined)[] => parts.fight.start.mock.calls.map(([choice]) => choice.options?.place);
  const inFight = (times: number) => vi.waitFor(() => expect(parts.fight.start).toHaveBeenCalledTimes(times));

  it('is changed behind the loading screen, which says its name, and then stays for a rematch', async () => {
    await ready();
    parts.handlers.onStart(at('harbour'));
    expect(parts.ui.screen).toBe('loading');
    expect(parts.ui.setLoading.mock.lastCall![1]).toBe('Drowned harbour');
    expect(parts.fight.start).not.toHaveBeenCalled();
    await inFight(1);
    expect(parts.ui.screen).toBe('fight');
    parts.handlers.onRematch();
    expect(fought()).toEqual(['harbour', 'harbour']);
    expect(parts.setPlace.mock.calls).toEqual([['harbour']]);
  });

  it('is another than the last fight\'s when it is left open, and the same for that fight\'s rematch', async () => {
    await ready();
    for (let k = 1; k <= 12; k++) {
      parts.handlers.onStart(at('any'));
      await inFight(2 * k - 1);
      parts.handlers.onRematch();
      parts.handlers.onQuit();
    }
    const places = fought();
    for (let k = 0; k < places.length; k += 2) {
      expect(PLACE_IDS).toContain(places[k]);
      expect(places[k + 1]).toBe(places[k]);
      if (k > 0) expect(places[k]).not.toBe(places[k - 1]);
    }
  });

  it('is the last one asked for, when another is asked for while one is being put up', async () => {
    await ready();
    const first = drawing(parts.setPlace as unknown as Mock<() => Promise<boolean>>);
    parts.handlers.onStart(at('harbour'));
    await vi.waitFor(() => expect(parts.setPlace).toHaveBeenCalled());
    parts.handlers.onStart(at('grove'));
    expect(parts.ui.screen).toBe('loading');
    expect(parts.fight.start).not.toHaveBeenCalled();
    parts.stands = 'harbour';
    await first.end(true);
    await inFight(1);
    expect(fought()).toEqual(['grove']);
    expect(parts.setPlace.mock.calls).toEqual([['harbour'], ['grove']]);
  });

  it('is waited for by a fight whose graphics went while it was put up, which then starts paused', async () => {
    await ready();
    const change = drawing(parts.setPlace as unknown as Mock<() => Promise<boolean>>);
    parts.handlers.onStart(at('station'));
    await vi.waitFor(() => expect(parts.setPlace).toHaveBeenCalled());
    parts.graphics('lost');
    parts.stands = 'station';
    await change.end(false);
    await inFight(1);
    expect(parts.ui.screen).toBe('pause');
  });
});

describe('the settings', () => {
  it('are read before the world is loaded, and shown', async () => {
    stored.set(SETTINGS_KEY, writeSettings(KEPT));
    await open();
    expect(parts.loaded).toEqual(KEPT);
    expect(parts.ui.setSettings.mock.calls).toEqual([[KEPT]]);
    expect(parts.setVolume.mock.calls).toEqual([[0.3]]);
  });

  it('are in force at once when changed, and stored', async () => {
    await open();
    expect(parts.loaded).toEqual(DEFAULT_SETTINGS);
    parts.setVolume.mockClear();
    parts.handlers.onSettings(KEPT);
    expect(parts.setGraphics).toHaveBeenLastCalledWith(KEPT.graphics);
    expect(parts.setAmount).toHaveBeenLastCalledWith('few');
    expect(parts.setVolume.mock.calls).toEqual([[0.3]]);
    expect(JSON.parse(stored.get(SETTINGS_KEY)!)).toEqual(KEPT);
  });

  it('do not stop the game in a browser that refuses its storage', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('refused'); },
      setItem: () => { throw new Error('refused'); },
    });
    await open();
    parts.handlers.onSettings(KEPT);
    frame();
    expect(parts.loaded).toEqual(DEFAULT_SETTINGS);
    expect(parts.setGraphics).toHaveBeenLastCalledWith(KEPT.graphics);
    expect(parts.ui.showError).not.toHaveBeenCalled();
  });

  it('are lowered by auto after two seconds of a slow title screen, shown and stored', async () => {
    await open();
    parts.stats.gpuMs = 14;
    for (let k = 0; k < 130; k++) frame();
    const medium = { ...DEFAULT_SETTINGS, graphics: { ...PRESETS.medium } };
    expect(parts.setGraphics.mock.calls).toEqual([[medium.graphics]]);
    expect(parts.ui.setSettings.mock.lastCall).toEqual([medium]);
    expect(JSON.parse(stored.get(SETTINGS_KEY)!)).toEqual(medium);
  });
});

describe('another number of samples a pixel', () => {
  const smooth = (smoothing: Settings['graphics']['smoothing'], also: Partial<Settings['graphics']> = {}) =>
    parts.handlers.onSettings({ ...DEFAULT_SETTINGS, preset: 'custom', graphics: { ...PRESETS.high, ...also, smoothing } });

  it('has everything drawn once more before the fight goes on, under a notice', async () => {
    await openFight();
    parts.handlers.onPause();
    const again = drawing(parts.resample);
    // The person tries one after the other.
    for (const each of ['x4', 'off', 'x4'] as const) smooth(each);
    expect(parts.resample).not.toHaveBeenCalled();
    parts.handlers.onResume();
    parts.fight.step.mockClear();
    frame();
    parts.handlers.onResume();
    expect(parts.resample).toHaveBeenCalledTimes(1);
    expect(notice()).not.toBeNull();
    expect(parts.ui.screen).toBe('pause');
    expect(parts.fight.step).not.toHaveBeenCalled();
    expect(parts.fight.resume).not.toHaveBeenCalled();
    await again.end(true);
    expect([parts.ui.screen, notice()]).toEqual(['fight', null]);
    expect(parts.fight.resume).toHaveBeenCalledTimes(1);
    // And not again for the same.
    parts.handlers.onPause();
    parts.handlers.onResume();
    expect(parts.ui.screen).toBe('fight');
    expect(parts.resample).toHaveBeenCalledTimes(1);
  });

  it('is no matter of any other row, nor of one changed back', async () => {
    await openFight();
    parts.handlers.onPause();
    smooth('x4');
    smooth('x2', { glow: 'off', reflections: 'low', resolution: 0.8, shadows: 'low', materials: 'plain' });
    parts.handlers.onResume();
    expect(parts.ui.screen).toBe('fight');
    expect(parts.resample).not.toHaveBeenCalled();
  });

  it('waits for the filter no more than for no smoothing at all', async () => {
    stored.set(SETTINGS_KEY, writeSettings(KEPT));
    await openFight();
    parts.handlers.onPause();
    smooth('off');
    parts.handlers.onResume();
    expect(parts.ui.screen).toBe('fight');
    expect(parts.resample).not.toHaveBeenCalled();
  });

  it('leaves the fight paused when the person has turned away meanwhile', async () => {
    await openFight();
    parts.handlers.onPause();
    smooth('x4');
    const again = drawing(parts.resample);
    parts.handlers.onResume();
    hide(true);
    await again.end(true);
    expect([parts.ui.screen, notice()]).toEqual(['pause', null]);
    expect(parts.fight.resume).not.toHaveBeenCalled();
  });

  it('gives way to graphics that go meanwhile, and to what is drawn once they are back', async () => {
    await openFight();
    parts.handlers.onPause();
    smooth('x4');
    const [again, back] = [drawing(parts.resample), drawing(parts.restore)];
    parts.handlers.onResume();
    parts.graphics('lost');
    await again.end(false);
    expect(notice()).toContain('graphics stopped');
    parts.graphics('back');
    await back.end(true);
    expect([parts.ui.screen, notice()]).toEqual(['pause', null]);
    parts.handlers.onResume();
    expect(parts.ui.screen).toBe('fight');
    expect(parts.resample).toHaveBeenCalledTimes(1);
  });

  it('begins the fight all the same when the graphics go meanwhile, paused, and never stays on the loading screen', async () => {
    parts.recognizer.camera = parts.recognizer.mic = 'ready';
    await open();
    smooth('x4');
    const [again, back] = [drawing(parts.resample), drawing(parts.restore)];
    parts.ui.show('loading');
    parts.handlers.onStart(CHOICE);
    parts.graphics('lost');
    await again.end(false);
    expect(parts.fight.start.mock.calls).toEqual([[CHOICE]]);
    expect(parts.ui.screen).toBe('pause');
    parts.graphics('back');
    expect(notice()).toContain('graphics stopped');
    await back.end(true);
    expect([parts.ui.screen, notice()]).toEqual(['pause', null]);
    expect(parts.resample).toHaveBeenCalledTimes(1);
  });

  it('begins the fight paused when the person has turned away meanwhile', async () => {
    parts.recognizer.camera = parts.recognizer.mic = 'ready';
    await open();
    smooth('x4');
    const again = drawing(parts.resample);
    parts.handlers.onStart(CHOICE);
    hide(true);
    await again.end(true);
    expect([parts.ui.screen, notice()]).toEqual(['pause', null]);
    expect(parts.fight.pause).toHaveBeenCalledTimes(1);
  });

  it('has it done before a fight that begins, also when auto picked it', async () => {
    parts.recognizer.camera = parts.recognizer.mic = 'ready';
    await open();
    parts.stats.gpuMs = 14;
    for (let k = 0; k < 130; k++) frame();
    expect(parts.setGraphics.mock.lastCall).toEqual([PRESETS.medium]);
    const again = drawing(parts.resample);
    parts.ui.show('select');
    parts.handlers.onStart(CHOICE);
    expect(notice()).not.toBeNull();
    expect(parts.fight.start).not.toHaveBeenCalled();
    await again.end(true);
    expect(parts.fight.start.mock.calls).toEqual([[CHOICE]]);
    expect([parts.ui.screen, notice()]).toEqual(['fight', null]);
  });
});

describe.each(['pause', 'settings', 'moves'] as const)('a paused fight under the %s screen', (screen) => {
  it('stays paused and in the picture, and no time passes', async () => {
    await openFight();
    frame();
    parts.handlers.onPause();
    parts.ui.show(screen);
    parts.fight.step.mockClear();
    frame();
    parts.fight.frame.mockClear();
    for (let k = 0; k < 10; k++) frame();
    expect(parts.fight.step).not.toHaveBeenCalled();
    expect(parts.fight.frame.mock.calls).toHaveLength(10);
    expect(parts.fight.frame.mock.lastCall!.slice(1)).toEqual([0, 0]);
    hide(true);
    parts.graphics('lost');
    parts.graphics('back');
    expect(parts.ui.screen).toBe(screen);
    expect(parts.fight.pause).toHaveBeenCalledTimes(1);
  });
});

describe('a fight of two people', () => {
  const two: MatchChoice = { ...CHOICE, friend: true };

  async function openTwo(): Promise<void> {
    parts.recognizer.camera = parts.recognizer.mic = 'ready';
    parts.pads[0] = true;
    await open();
    parts.handlers.onStart(two);
  }

  it('gives each their seat, by itself when none was chosen, and everything to one against the computer', async () => {
    await openTwo();
    expect([parts.seated, parts.ui.screen]).toEqual([['keys', 0], 'fight']);
    parts.handlers.onStart(CHOICE);
    expect(parts.seated).toBeNull();
  });

  it('pauses when a controller is pulled out, and goes on when it is back', async () => {
    await openTwo();
    parts.pads[0] = false;
    parts.seatLost();
    expect(parts.ui.screen).toBe('pause');
    frame();
    parts.handlers.onResume();
    expect(parts.ui.screen).toBe('pause');
    parts.pads[0] = true;
    frame();
    expect(parts.ui.screen).toBe('fight');
    expect(parts.fight.resume).toHaveBeenCalledTimes(1);
  });

  it('waits at the pause after other controls were chosen, and then takes those', async () => {
    await openTwo();
    parts.pads[0] = false;
    parts.seatLost();
    parts.ui.screen = 'seats';
    frame();
    parts.ui.setSeats(['keysLeft', 'keysRight']);
    parts.ui.screen = 'pause';
    frame();
    expect(parts.ui.screen).toBe('pause');
    parts.handlers.onResume();
    expect([parts.ui.screen, parts.seated]).toEqual(['fight', ['keysLeft', 'keysRight']]);
  });

  it('stays paused by hand when a controller is pulled out and comes back', async () => {
    await openTwo();
    parts.handlers.onPause();
    frame();
    parts.pads[0] = false;
    parts.seatLost();
    frame();
    parts.pads[0] = true;
    frame();
    frame();
    expect(parts.ui.screen).toBe('pause');
    expect(parts.fight.resume).not.toHaveBeenCalled();
    parts.handlers.onResume();
    expect(parts.ui.screen).toBe('fight');
  });

  it('has the menus heard from both controllers for as long as two are at them', async () => {
    await open();
    frame();
    expect(parts.shared).toBe(false);
    parts.ui.two = true;
    frame();
    expect(parts.shared).toBe(true);
    parts.ui.two = false;
    frame();
    expect(parts.shared).toBe(false);
  });

  it('hands on which controller a menu action came from', async () => {
    await open();
    parts.menu('start', 1);
    parts.menu('pause', null);
    expect(parts.ui.handleMenu.mock.calls).toEqual([['start', 1], ['pause', null]]);
  });
});

describe('the practice room', () => {
  const room: MatchChoice = { player: 'tamsin', cpu: 'juno', difficulty: 'normal', practice: true };

  async function openRoom(): Promise<void> {
    parts.recognizer.camera = parts.recognizer.mic = 'ready';
    await open();
    parts.handlers.onStart(room);
  }

  it('starts in the arena that stands, with its settings in force', async () => {
    parts.stands = 'grove';
    await openRoom();
    expect(parts.ui.screen).toBe('fight');
    expect(parts.setPlace).not.toHaveBeenCalled();
    expect(parts.ui.setRoomPlace.mock.lastCall).toEqual(['grove']);
    expect(parts.fight.setPractice.mock.lastCall).toEqual([DEFAULT_ROOM]);
  });

  it('stands still under its settings, takes each change, and goes on', async () => {
    await openRoom();
    frame();
    expect(parts.roomKeys).toBe(true);
    parts.handlers.onRoomSettings();
    expect([parts.ui.screen, parts.fight.pause.mock.calls.length]).toEqual(['room', 1]);
    parts.fight.step.mockClear();
    frame();
    frame();
    expect([parts.roomKeys, parts.fight.step.mock.calls.length]).toEqual([false, 0]);
    parts.handlers.onRoom({ ...DEFAULT_ROOM, dummy: 'jump' });
    expect(parts.fight.setPractice.mock.lastCall).toEqual([{ ...DEFAULT_ROOM, dummy: 'jump' }]);
    parts.handlers.onResume();
    expect([parts.ui.screen, parts.fight.resume.mock.calls.length, parts.fight.start.mock.calls.length]).toEqual(['fight', 1, 1]);
  });

  it('puts up another arena behind the loading screen when its settings are closed, and keeps it for the next visit', async () => {
    vi.stubGlobal('window', Object.assign(new EventTarget(), { setTimeout, clearTimeout }));
    await openRoom();
    parts.handlers.onRoomSettings();
    parts.handlers.onRoom({ ...DEFAULT_ROOM, place: 'harbour' });
    expect(parts.setPlace).not.toHaveBeenCalled();
    parts.handlers.onResume();
    expect(parts.ui.screen).toBe('loading');
    await vi.waitFor(() => expect(parts.ui.screen).toBe('fight'));
    expect([parts.stands, parts.fight.start.mock.calls.length, parts.ui.setRoomPlace.mock.lastCall]).toEqual(['harbour', 2, ['harbour']]);
    parts.handlers.onQuit();
    parts.stands = 'tower';
    parts.handlers.onStart(room);
    await vi.waitFor(() => expect(parts.stands).toBe('harbour'));
  });

  it('starts again and shows a combo when asked, and does neither in an ordinary fight', async () => {
    await openRoom();
    parts.handlers.onRestart();
    parts.handlers.onShowCombo({ name: 'x', steps: ['light'] });
    expect([parts.fight.restart.mock.calls.length, parts.fight.showCombo.mock.calls.length]).toEqual([1, 1]);
    parts.handlers.onStart(CHOICE);
    frame();
    expect(parts.roomKeys).toBe(false);
  });
});
