/** Joins the parts into the game: start-up, screen flow and the one frame loop. */
import type { Graphics, MatchChoice, PlaceId, RoomSetup, ScreenId, Settings, StageStats, UiHandlers } from '../core/contracts';
import { startLoop, type LoopHandle } from '../core/loop';
import { PRESETS } from '../core/settings';
import type { FighterId } from '../core/types';
import { createGameInput } from '../input/input';
import { defaultSeats } from '../input/seats';
import { createRecognizer } from '../ultimate/recognizer';
import { PLACE_IDS, PLACE_NAMES } from '../render/arena/places/names';
import { FIGHTERS } from '../sim/fighters';
import { FIGHTER_IDS } from '../ui/fighterInfo';
import { DEFAULT_OPTIONS, DEFAULT_ROOM } from '../ui/fightOptions';
import { createUi } from '../ui/ui';
import { createAuto } from './auto';
import { createBackdrop } from './backdrop';
import { breathe } from './breathe';
import { loadWorld, MissingFile, type World } from './boot';
import { createContacts } from './contacts';
import { createDevices } from './devices';
import { createFight, type Fight } from './fight';
import { lineUp } from './lineUp';
import { PAIR, ROSTER } from './roster';
import { loadSettings, storeSettings } from './prefs';
import { createSound } from './sound';
import type { TestApi } from './testHook';

const NO_WEBGL = 'This browser cannot draw the game: WebGL 2 is not available. Try a recent Chromium or Firefox with hardware acceleration turned on.';
const MISSING = 'A game file is missing. Run npm run setup and npm run build, then reload.';
const BROKEN = 'The game could not start. Reload to try again.';
const TEAMS_LOADING = 'Four fighters are getting ready';
const STOPPED = 'Something went wrong and the game had to stop. Reload to play again.';
const LOST = 'The graphics stopped. Waiting for the browser to bring them back.';
const GONE = 'The graphics stopped and did not come back. Reload to play again.';
const WINDING = 'Winding the clocks';
const SMOOTHING = 'The new picture is getting ready.';
const NO_STATS: StageStats = { fps: 0, frameMs: 0, onePercentLowFps: 0, gpuMs: -1, rhythmMs: 1000 / 60, renderScale: 1, drawCalls: 0, triangles: 0 };
/** What Practice shows of the camera and mic while they wait for the rest. */
const LOADING = { camera: 'loading', mic: 'loading' } as const;
/** The screens that lie over a paused fight. */
const OVER_FIGHT: readonly ScreenId[] = ['pause', 'room', 'seats', 'settings', 'moves'];

/** Samples a pixel, as far as programs go: the driver builds them again for each number, and the filter takes one like none. */
const samples = ({ smoothing }: Graphics): Graphics['smoothing'] => (smoothing === 'filter' ? 'off' : smoothing);

interface Game {
  world: World;
  fight: Fight;
  loop: LoopHandle;
}

export async function startGame(canvas: HTMLCanvasElement, uiHost: HTMLElement): Promise<void> {
  const sound = createSound();
  const recognizer = createRecognizer();
  const input = createGameInput(sound.unlock, pause);
  let game: Game | null = null;
  let choice: MatchChoice = { player: PAIR[0], cpu: PAIR[1], difficulty: 'normal' };
  let highlighted: FighterId = PAIR[0];
  let own: FighterId = PAIR[0];
  let winner: FighterId = PAIR[0];
  /** From the loss of the graphics, or a new number of samples, until everything has been drawn: no fight goes on before. */
  let held = false;
  /** What loading left for later, until it is done. A fight waits for it. */
  let rest: Promise<void> | null = null;
  /** Practice has asked for the camera and mic, which come after the rest. */
  let allowed = false;
  /** Another arena is being put up behind the loading screen. */
  let moving = false;
  /** Where the last fight was, for "Any" to take another. */
  let fought: PlaceId | null = null;
  /** What the settings screen explains, for the picture beside it. */
  let shownRow: keyof Graphics | null = null;
  /** What the practice room's settings hold. */
  let room: RoomSetup = DEFAULT_ROOM;
  /** The pause is there because a controller was pulled out: it ends when that one is back. */
  let lostPad = false;
  let settings = loadSettings();
  /** The samples a pixel everything has been drawn with, null when that is not the same for all of it. */
  let drawnWith: Graphics['smoothing'] | null = samples(settings.graphics);

  function setVolumes(): void {
    sound.setVolume(settings.sfx);
  }

  /** In force at once, and kept. */
  function change(next: Settings): void {
    settings = next;
    // Some of the rest may be drawn with these, also if they are changed back before it is done.
    if (rest && samples(next.graphics) !== drawnWith) drawnWith = null;
    game?.world.stage.setGraphics(next.graphics);
    game?.world.fx.setAmount(next.graphics.particles);
    setVolumes();
    storeSettings(next);
  }
  setVolumes();

  /**
   * Leaves the notice up until this has drawn everything, and then does `next`. That comes also when it was cut short,
   * but then all is still held: the graphics are away again, or a later call has it in hand.
   */
  function hold(drawing: Promise<boolean>, next?: () => void): void {
    held = true;
    const using = samples(settings.graphics);
    drawing.then((whole) => {
      if (!game) return;
      if (whole) {
        held = false;
        drawnWith = using;
        ui.setNotice(null);
      }
      next?.();
    }).catch((error: unknown) => {
      console.error(error);
      if (game) crash(STOPPED);
    });
  }

  /** Before a fight goes on, or its first change of mood would stutter. False when nothing has to be drawn for it. */
  function redrawn(next: () => void): boolean {
    if (!game || held || samples(settings.graphics) === drawnWith) return false;
    ui.setNotice(SMOOTHING);
    hold(game.world.resample(), next);
    return true;
  }

  /** Shows the loading screen until what was left for later is done. False when nothing is. */
  function finished(next: () => void): boolean {
    if (!rest) return false;
    ui.setLoading(0.9, WINDING);
    ui.show('loading');
    rest.then(() => { if (game) next(); }).catch(failed);
    return true;
  }

  /** The fight as it was asked for, with "Any" decided: from here on it has its arena, also for a rematch. */
  function decided(next: MatchChoice): MatchChoice {
    // The practice room is in the arena chosen there, or else in the one that stands.
    if (next.practice) return { ...next, options: { ...DEFAULT_OPTIONS, place: room.place ?? game?.world.arena.place ?? 'tower' } };
    // Without options, as only a test starts one: the tower.
    const options = next.options ?? { ...DEFAULT_OPTIONS, place: 'tower' };
    if (options.place !== 'any') return { ...next, options };
    const others = PLACE_IDS.filter((id) => id !== fought);
    return { ...next, options: { ...options, place: others[Math.floor(Math.random() * others.length)]! } };
  }

  /** Behind the loading screen, under its name. Whoever waits there afterwards gets the fight they asked for last. */
  function move(to: PlaceId): void {
    moving = true;
    game!.fight.end();
    ui.setLoading(0.8, PLACE_NAMES[to]);
    ui.show('loading');
    const { world } = game!;
    // So that the loading screen is on the screen while the building holds everything up.
    hold(breathe().then(() => world.setPlace(to)), () => {
      moving = false;
      if (game && ui.screen === 'loading') begin(choice);
    });
  }

  function begin(next: MatchChoice): void {
    if (!game) return;
    const asked = choice = lineUp(next);
    if (moving) return ui.show('loading');
    if (finished(() => { if (choice === asked) begin(asked); })) return;
    if (redrawn(() => { if (choice === asked) begin(asked); })) return;
    const { world } = game;
    const { cast } = world;
    const { player, cpu, partners } = choice;
    const all = partners ? [player, cpu, ...partners] : [player, cpu];
    const missing = all.find((id) => !cast.has(id));
    // A change of fighters lets go of models, so no fight may still be using them.
    if (missing !== undefined) game.fight.end();
    // Also when all are there: it lets go of any other and stops any building, which a fight has no room for.
    const ready = partners ? cast.want(all, all.length) : cast.want(all);
    const absent = all.find((id) => !cast.has(id));
    // A switch in mid-fight must not stutter, so all of a team fight have been drawn once before it starts.
    const undrawn = partners !== undefined && (absent !== undefined || !world.isDrawn(all));
    if (absent !== undefined || undrawn) {
      if (undrawn) game.fight.end();
      ui.setLoading(0.6, partners ? TEAMS_LOADING : ROSTER[absent!].loading);
      ui.show('loading');
      // Asked again after it, in case something else was asked of the cast meanwhile.
      ready.then(async () => {
        if (undrawn && choice === asked && all.every((id) => cast.has(id))) {
          // So that the loading screen is on the screen while the drawing holds everything up.
          await breathe();
          world.warmUp();
        }
        // Whoever has asked for another fight meanwhile gets that one, by its own way here.
        if (choice === asked) begin(asked);
      }).catch(failed);
      return;
    }
    const place = choice.options?.place;
    if (place !== undefined && place !== 'any') {
      if (place !== world.arena.place) return move(place);
      fought = place;
    }
    lostPad = false;
    seat();
    if (choice.practice) {
      game.fight.setPractice(room);
      ui.setRoomPlace(world.arena.place);
    }
    game.fight.start(choice);
    ui.show('fight');
    // They can go while the camera and mic are being asked for, or while the models are built. So can the person.
    if (held || document.hidden) pause();
    else seatLost();
  }

  /** Gives each their keys or their controller, or one person everything. */
  function seat(): void {
    if (!choice.friend) return input.setSeats(null);
    if (!ui.seats) ui.setSeats(defaultSeats(input.pads));
    input.setSeats(ui.seats);
  }

  /** Whether one of the two is without their controller. */
  function missing(): boolean {
    const seats = choice.friend ? ui.seats : null;
    if (!seats) return false;
    const one = seats[0];
    const two = seats[1];
    return (typeof one === 'number' && !input.pads[one]) || (typeof two === 'number' && !input.pads[two]);
  }

  function seatLost(): void {
    if (!missing() || ui.screen !== 'fight' || !game?.fight.active) return;
    pause();
    lostPad = true;
  }

  function pause(): void {
    if (!game?.fight.active || ui.screen !== 'fight') return;
    game.fight.pause();
    ui.show('pause');
  }

  function resume(): void {
    // The person may have left the fight or the page while everything was drawn.
    if (held || !game?.fight.active || (ui.screen !== 'pause' && ui.screen !== 'room') || document.hidden || missing()) return;
    lostPad = false;
    // Another arena was asked for in the practice room: it starts there anew.
    const { place } = room;
    if (choice.practice && place !== null && place !== game.world.arena.place) return begin({ ...choice, options: { ...choice.options!, place } });
    // They may have been changed meanwhile.
    seat();
    ui.show('fight');
    game.fight.resume();
  }

  /** The end of this page's game. Nothing of it may go on behind the error screen, least of all the camera and mic. */
  function crash(message: string): void {
    game?.loop.stop();
    game = null;
    recognizer.dispose();
    sound.stopEffects();
    ui.showError(message);
  }

  /** Of whatever was to start a fight: nobody may be left on the loading screen. */
  function failed(error: unknown): void {
    console.error(error);
    if (game) crash(BROKEN);
  }

  function stopPractice(): void {
    recognizer.stop();
    ui.closeUlt();
  }

  const handlers: UiHandlers = {
    onStart(asked) {
      const next = decided(asked);
      if (!devices.shouldAsk()) return begin(next);
      choice = next;
      // One after the other: reading hands and voice takes as much memory to load as the programs do.
      if (finished(() => { if (choice === next) handlers.onStart(next); })) return;
      devices.ask().then(() => begin(next)).catch(failed);
    },
    onPractice(fighter) {
      highlighted = fighter;
      recognizer.stop();
      ui.openUlt(recognizer.video, true);
      recognizer.start(fighter);
    },
    onHighlight(fighter, picked = fighter) {
      highlighted = fighter;
      own = picked;
    },
    onLeavePractice: stopPractice,
    onAllowDevices() {
      if (!rest) return devices.prepare();
      allowed = true;
      void rest.then(() => {
        const asked = allowed;
        allowed = false;
        // Nobody is to be asked for them on another screen.
        if (asked && game && ui.screen === 'practice') devices.prepare();
      });
    },
    onPause: pause,
    onResume() {
      if (!redrawn(resume)) resume();
    },
    onRematch: () => begin(choice),
    onQuit() {
      game?.fight.end();
      input.setSeats(null);
    },
    onRoomSettings() {
      if (!game?.fight.active || ui.screen !== 'fight') return;
      game.fight.pause();
      ui.show('room');
    },
    onRoom(next) {
      room = next;
      game?.fight.setPractice(next);
    },
    onRestart: () => game?.fight.restart(),
    onShowCombo: (combo) => game?.fight.showCombo(combo),
    onSettings: change,
    onSettingShown(row) {
      shownRow = row;
    },
    onSound: (id) => sound.play(id),
  };

  const ui = createUi(uiHost, handlers);
  ui.setSettings(settings);
  const devices = createDevices(recognizer, ui);
  input.onMenu((action, slot) => ui.handleMenu(action, slot));
  input.onSeatLost(seatLost);

  if (new URLSearchParams(location.search).get('test') === '1') {
    const api: TestApi = {
      get ready() {
        return game !== null;
      },
      screen: () => ui.screen,
      match: () => game?.fight.match ?? null,
      stats: () => game?.world.stage.stats ?? NO_STATS,
      counts: () => ({ ...game?.fight.counts }),
      drawn() {
        const cast = game?.world.cast;
        return Object.fromEntries(FIGHTER_IDS.map((id) => [id, (cast?.has(id) && cast.get(id).model.root.visible) ?? false])) as Record<FighterId, boolean>;
      },
      present: () => game?.world.cast.present.map((a) => a.id) ?? [],
      keep: (ids) => game?.world.cast.want(ids) ?? Promise.resolve(),
      memory() {
        const info = game?.world.stage.renderer.info;
        return { geometries: info?.memory.geometries ?? 0, textures: info?.memory.textures ?? 0, programs: info?.programs?.length ?? 0 };
      },
      devices: () => ({ camera: recognizer.camera, mic: recognizer.mic }),
      reading() {
        const { sign, shout } = recognizer.poll();
        return { sign: sign.ok, shout: shout.ok, heard: shout.heard };
      },
      fillMeter: (who) => game?.fight.fillMeter(who),
      autoplay: (on) => game?.fight.setAutoplay(on),
      holdCpu: (on) => game?.fight.holdCpu(on),
      start: (next) => begin(decided(next)),
      arena: () => game?.world.arena.place ?? 'tower',
      settings: () => settings,
      programs: () => game?.world.stage.renderer.info.programs?.length ?? 0,
      place: (ax, az, bx, bz) => game?.fight.place(ax, az, bx, bz),
      overheat: (who) => game?.fight.overheat(who),
      combo(index) {
        const match = game?.fight.match;
        const taught = match && FIGHTERS[match.fighters[0].id].combos[index];
        if (taught) game?.fight.playCombo(taught);
      },
      comboState: () => game?.fight.combo ?? null,
    };
    const { installTestHook } = await import('./testHook');
    installTestHook(api);
  }

  if (!document.createElement('canvas').getContext('webgl2')) return ui.showError(NO_WEBGL);
  let world: World;
  try {
    world = await loadWorld(canvas, ui, settings);
  } catch (error) {
    console.error(error);
    return ui.showError(error instanceof MissingFile ? MISSING : BROKEN);
  }

  const { stage, arena, cast, fx } = world;
  const backdrop = createBackdrop(cast, stage.camera, () => world.arena.place);
  const contacts = createContacts(cast, stage.contacts, stage.casters);
  const auto = createAuto();
  const fight = createFight({
    stage, arena, cast, fx, sound, ui, recognizer, input,
    onResults(id) {
      winner = id;
    },
  });

  let time = 0;
  const loop = startLoop({
    step() {
      if (ui.screen === 'fight') fight.step();
    },
    render(alpha, dt, frameMs) {
      devices.update();
      ui.setPads(input.pads, input.down);
      input.shareMenus(ui.two);
      input.setRoom(ui.screen === 'fight' && choice.practice === true && fight.active);
      ui.setRoomDevice(input.device);
      if (ui.screen !== 'pause') lostPad = false;
      else if (lostPad && !missing()) handlers.onResume();
      const screen = ui.screen;
      const paused = fight.active && OVER_FIGHT.includes(screen);
      const inFight = paused || (fight.active && screen === 'fight');
      const real = Math.min(frameMs, 250) / 1000;
      const gameDt = paused ? 0 : dt;
      time += gameDt;
      if (inFight) {
        fight.frame(alpha, gameDt, paused ? 0 : real);
        backdrop.invalidate();
      } else {
        backdrop.frame(screen, real, highlighted, winner, !allowed && recognizer.camera === 'off' && recognizer.mic === 'off', shownRow, own);
        fx.update(real);
      }
      if (screen === 'practice') practise();
      contacts();
      arena.update(gameDt, time);
      // Frames that wait for the drawing in between say nothing about how fast the game runs.
      stage.render(held || rest || moving ? 0 : frameMs);
      const pick = rest || moving ? null : auto.frame(ui.screen, fight.match?.phase ?? null, real, stage.stats, settings);
      if (pick) {
        change({ ...settings, graphics: { ...PRESETS[pick.preset] }, autoMost: pick.most });
        ui.setSettings(settings);
      }
      // Read by the loop on its next frame.
      loop.timeScale = fight.active && OVER_FIGHT.includes(ui.screen) ? 0 : ui.screen === 'fight' ? fight.timeScale() : 1;
    },
    onError(error) {
      console.error(error);
      crash(STOPPED);
    },
  });
  game = { world, fight, loop };

  function practise(): void {
    const { sign, shout } = recognizer.poll();
    const { camera, mic } = allowed ? LOADING : recognizer;
    ui.updateUlt({ fighter: highlighted, sign, shout, camera, mic, hold: 0, time: 1 });
  }

  window.addEventListener('resize', () => stage.resize());
  // The window may have changed size while loading.
  stage.resize();
  document.addEventListener('visibilitychange', () => {
    const { hidden } = document;
    if (hidden) pause();
    if (ui.screen !== 'practice') return;
    if (hidden) recognizer.stop();
    else recognizer.start(highlighted);
  });

  ui.show('title');
  // Last, because they can go while the game loads, and the error screen must stay on top.
  stage.onGraphics((state) => {
    if (!game) return;
    if (state === 'gone') return crash(GONE);
    // Photographs, programs and uploads went too.
    if (state === 'back') return hold(game.world.restore());
    held = true;
    pause();
    ui.setNotice(LOST);
  });
  // Also when it was cut short: whoever did that draws everything.
  rest = world.complete()?.then(() => {
    rest = null;
  }, (error: unknown) => {
    console.error(error);
    rest = null;
    if (game) crash(STOPPED);
  }) ?? null;
}
