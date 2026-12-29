/**
 * One match from the first intro to the results, or the practice room's fight without one. The person is fighter 0; the CPU,
 * a second person or the room's opponent is fighter 1.
 */
import type {
  ArenaView, CameraRig, CameraShot, Fx, GameUi, MatchChoice, PressedButton, RoomSetup, Stage, UltRecognizer,
} from '../core/contracts';
import type { ComboRecipe, Difficulty, Dummy, FighterId, GameEvent, InputFrame, MatchConfig, MatchState, PlayerIndex } from '../core/types';
import type { GameInput } from '../input/input';
import { FIGHT_BPM, toBeat } from '../audio/notes';
import { createCameraRig } from '../render/cameraRig';
import { frames, moveDef } from '../sim/actions';
import { ARENA_RADIUS, METER_MAX, OVERHEAT_TICKS, TICKS_PER_SECOND } from '../sim/constants';
import { cpuInput, cpuPower, createCpu, type CpuBrain } from '../sim/cpu';
import { dummyInput } from '../sim/dummy';
import { FIGHTERS } from '../sim/fighters';
import { copyMatch, createMatch, stepMatch } from '../sim/match';
import { newRecipeRun, startRecipe, stepRecipe } from '../sim/recipe';
import { restart as restartMatch } from '../sim/rounds';
import { resetFighter, type SimFighter, type SimMatch } from '../sim/state';
import { FIGHTER_IDS } from '../ui/fighterInfo';
import { DEFAULT_OPTIONS, DEFAULT_ROOM, ROUND_SECONDS } from '../ui/fightOptions';
import type { RoomUi } from '../ui/ui';
import { resetActors, type Cast } from './cast';
import { createDirector } from './director/director';
import { createEffects } from './effects';
import { createFightCamera } from './fightCamera';
import { createFighterFx } from './fighterFx';
import { clearInput, idleInput } from './inputFrame';
import { lineUp } from './lineUp';
import type { Sound } from './sound';
import { createTeamStage } from './teamStage';
import { createUltWindow } from './ultWindow';

const KO_SLOW_SECONDS = 0.9;
const KO_SCALE = 0.3;
const WIND_UP_SCALE = 0.5;
const RESULTS_DELAY = 1.5;
/** How far apart the two stand for a taught combo that the game shows or that needs the wall, and how far the foe then stands from it. */
const SHOW_GAP = 1.2;
const SHOW_WALL = 2;
/** What the practice room tells of the person's presses. */
const PRESSES: readonly (readonly [Exclude<keyof InputFrame, 'moveX' | 'moveZ'>, PressedButton])[] = [
  ['attack', 'light'], ['heavy', 'heavy'], ['special', 'special'], ['dash', 'dash'], ['jump', 'jump'], ['guard', 'guard'], ['slip', 'slip'], ['ult', 'ult'],
];

type Setup = Pick<RoomSetup, 'dummy' | 'meter' | 'health'>;
const computes = (dummy: Dummy): dummy is Difficulty => dummy === 'easy' || dummy === 'normal' || dummy === 'hard';

export interface FightDeps {
  stage: Stage;
  arena: ArenaView;
  cast: Cast;
  fx: Fx;
  sound: Sound;
  ui: GameUi & RoomUi;
  recognizer: UltRecognizer;
  input: GameInput;
  /** The results screen is up; the match is over. */
  onResults(winner: FighterId): void;
}

export type ComboState = 'going' | 'done' | 'dropped';

interface Running {
  match: MatchState;
  prev: MatchState;
  rig: CameraRig;
  cpu: CpuBrain;
  stand: CpuBrain;
  /** Two people play: the second is read like the first. */
  friend: boolean;
  /** The practice room. */
  room: boolean;
}

export function createFight(deps: FightDeps) {
  const { stage, arena, cast, fx, sound, ui, recognizer, input } = deps;
  const director = createDirector({ cast, fx, sound, arena, ui });
  const ultWindow = createUltWindow(recognizer, ui);
  const fighterFx = createFighterFx(cast, fx, arena);
  const effects = createEffects({ fx, sound, arena, cast, tremble: fighterFx.tremble });
  const camera = createFightCamera();
  const teamStage = createTeamStage(cast);
  const inputs: [InputFrame, InputFrame] = [idleInput(), idleInput()];
  /** The taught combo the game is playing for the person, if any. */
  const recipe = newRecipeRun(FIGHTERS[FIGHTER_IDS[0]!].combos[0]!);
  let combo: ComboState | null = null;
  const queue: GameEvent[] = [];
  const counts: Record<string, number> = {};
  let run: Running | null = null;
  let koLeft = 0;
  let resultsLeft = 0;
  let autoplay = false;
  let hold = false;
  let frameAlpha = 0;
  let frameDt = 0;
  let setup: Setup = DEFAULT_ROOM;
  const down = PRESSES.map(() => false);

  const shake = (strength: number): void => run?.rig.shake(strength);
  const direct = (shot: CameraShot): void => director.frame(run!.match, frameAlpha, frameDt, shot);

  function setController(s: MatchState): void {
    s.fighters[0].controller = autoplay ? 'cpu' : 'human';
  }

  /** With the end of a shown combo the person has the fighter again. What they tapped while they watched was meant for nothing. */
  function setCombo(next: ComboState | null): void {
    if (combo === 'going' && next !== 'going') input.holdBack();
    combo = next;
  }

  /** Leaves nothing of a fight, or of the menus, on the models and the arena. */
  function clear(): void {
    ultWindow.close();
    director.end();
    effects.reset();
    queue.length = 0;
    koLeft = resultsLeft = 0;
    setCombo(null);
    fighterFx.reset();
    teamStage.reset();
    fx.clear();
    resetActors(cast);
    for (const { model } of cast.present) model.leaveAfterimage(0);
    arena.setMood('dusk', 0);
  }

  function end(): void {
    if (!run) return;
    const { match } = run;
    run = null;
    clear();
    // This may be in the middle of a picture that is still to be drawn: whoever waited their turn stays out of it.
    teamStage.update(match, 0);
  }

  /** The person's buttons that have just gone down. */
  function tellPresses(): void {
    for (let k = 0; k < PRESSES.length; k++) {
      const [key, button] = PRESSES[k]!;
      const now = inputs[0][key];
      if (now && !down[k]) ui.roomPress(button);
      down[k] = now;
    }
  }

  function opponent({ match, cpu }: Running): void {
    const { dummy } = setup;
    // It only stands while the game shows a combo on it.
    if (combo === 'going') clearInput(inputs[1]);
    else if (computes(dummy)) cpuInput(cpu, match, 1, inputs[1]);
    else dummyInput(dummy, match, 1, inputs[1]);
  }

  /** The settings that may change between two ticks. */
  function apply({ match }: Running): void {
    const { endless } = match.config;
    if (!endless) return;
    endless.meter = setup.meter;
    endless.health = setup.health;
    match.config.power = [1, computes(setup.dummy) ? cpuPower(setup.dummy) : 1];
  }

  /** Both stand at these places, whole and facing each other, as for a new exchange. */
  function place(ax: number, az: number, bx: number, bz: number): void {
    if (!run) return;
    const match = run.match as SimMatch;
    for (let k = 0; k < 2; k++) {
      const i = k as PlayerIndex;
      const f = match.fighters[i];
      resetFighter(f, i);
      f.action = 'idle';
      f.x = i === 0 ? ax : bx;
      f.z = i === 0 ? az : bz;
      f.facing = i === 0 ? Math.atan2(bx - ax, bz - az) : Math.atan2(ax - bx, az - bz);
    }
    match.hitStop = 0;
    match.projectiles.length = 0;
    setCombo(null);
    queue.length = 0;
    fighterFx.reset();
    effects.reset();
    teamStage.reset();
    // Nothing may be drawn on its way there from where they stood.
    copyMatch(match, run.prev);
  }

  function overheat(who: PlayerIndex): void {
    const f = run?.match.fighters[who];
    if (!f || FIGHTERS[f.id].gauge !== 'heat') return;
    f.heat = 100;
    f.overheat = OVERHEAT_TICKS;
    queue.push({ type: 'overheatStart', who });
  }

  /** Where a taught combo can be played: close to each other, in the middle or near the wall. */
  function placeFor(taught: ComboRecipe): void {
    const far = taught.wall ? ARENA_RADIUS - SHOW_WALL : SHOW_GAP / 2;
    place(0, far - SHOW_GAP, 0, far);
  }

  /** Both back to the middle of the practice room, or to the wall that the chosen combo needs, with nothing left of what went on. */
  function restart(): void {
    if (!run?.room) return;
    const { match, prev } = run;
    clear();
    sound.stopEffects();
    restartMatch(match);
    copyMatch(match, prev);
    const chosen = ui.roomCombo;
    if (chosen?.wall) placeFor(chosen);
    const seed = Date.now() >>> 0;
    run.cpu = createCpu(computes(setup.dummy) ? setup.dummy : 'normal', seed ^ 0x5bd1);
    run.rig = createCameraRig(stage.camera);
    camera.reset(false);
    run.rig.follow(prev, match, 1, 0, 0);
    teamStage.update(match, 0);
    input.holdBack();
  }

  function playCombo(taught: ComboRecipe): void {
    if (!run) return;
    startRecipe(recipe, taught);
    setCombo('going');
  }

  /** Ticks from the tick about to be played to the nearest beat, counted by the match itself. */
  function beat(match: MatchState): number {
    // `+ 0`: never minus nought.
    return Math.round(toBeat((match.tick + 1) / TICKS_PER_SECOND, FIGHT_BPM) * TICKS_PER_SECOND) + 0;
  }

  return {
    get active(): boolean {
      return run !== null;
    },
    get match(): MatchState | null {
      return run?.match ?? null;
    },
    counts,

    /** Everybody of the choice has to be there. */
    start(choice: MatchChoice): void {
      run = null;
      clear();
      sound.stopEffects();
      const { player, cpu: cpuId, partners } = lineUp(choice);
      const friend = choice.friend === true;
      const room = choice.practice === true;
      const seed = Date.now() >>> 0;
      const { clock, rounds } = choice.options ?? DEFAULT_OPTIONS;
      const config: MatchConfig = {
        fighters: [player, cpuId], partners, controllers: ['human', friend ? 'human' : 'cpu'], roundsToWin: Math.ceil(rounds / 2),
        roundSeconds: clock ? ROUND_SECONDS : 0, seed, power: [1, friend ? 1 : cpuPower(choice.difficulty)],
      };
      const difficulty = room && computes(setup.dummy) ? setup.dummy : choice.difficulty;
      if (room) {
        Object.assign(config, { roundsToWin: 1, roundSeconds: 0, endless: { meter: setup.meter, health: setup.health } });
      }
      const match = createMatch(config);
      const prev = createMatch(config);
      setController(match);
      // The practice room has no intro.
      if (room) restartMatch(match);
      copyMatch(match, prev);
      run = { match, prev, rig: createCameraRig(stage.camera), cpu: createCpu(difficulty, seed ^ 0x5bd1), stand: createCpu(difficulty, seed ^ 0x2a7f), friend, room };
      if (room) apply(run);
      down.fill(false);
      for (const key of Object.keys(counts)) delete counts[key];
      camera.reset(friend);
      // The first tick already turns the stick by the camera's yaw.
      run.rig.follow(prev, match, 1, 0, friend ? null : 0);
      teamStage.update(match, 0);
      input.holdBack();
      ui.updateHud(match, 0, stage.stats);
    },

    /** The person leaves before the results. */
    end(): void {
      sound.stopEffects();
      end();
    },

    pause(): void {
      ultWindow.pause();
      sound.stopEffects();
    },

    resume(): void {
      if (!run) return;
      input.holdBack();
      ultWindow.resume(run.match);
    },

    step(): void {
      if (!run) return;
      const { match, prev, rig, cpu, stand, friend, room } = run;
      copyMatch(match, prev);
      if (combo === 'going') setCombo(stepRecipe(recipe, match, 0, inputs[0]));
      else if (autoplay) cpuInput(stand, match, 0, inputs[0]);
      else {
        input.read(rig.yaw, inputs[0]);
        if (room) tellPresses();
      }
      if (friend) input.read(rig.yaw, inputs[1], 1);
      else if (room) opponent(run);
      else cpuInput(cpu, match, 1, inputs[1]);
      if (hold) clearInput(inputs[1]);
      const events = stepMatch(match, inputs, ultWindow.open ? ultWindow.signal : null, beat(match));
      for (let k = 0; k < events.length; k++) {
        const e = events[k]!;
        queue.push(e);
        counts[e.type] = (counts[e.type] ?? 0) + 1;
        if (e.type === 'ko') koLeft = KO_SLOW_SECONDS;
        if (e.type === 'matchEnd') resultsLeft = RESULTS_DELAY;
      }
      if (room) ui.roomTick(events, match);

      effects.watch(match, shake);

      if (match.phase === 'ultWindow') {
        if (!ultWindow.open) ultWindow.begin(match);
      } else ultWindow.close();
      if (match.phase === 'ultCinematic') director.step(match, shake);
      else director.end();
      if (match.phase === 'ultOpener' && prev.phase !== 'ultOpener') {
        const owner = match.ult!.owner;
        if (match.fighters[owner].controller === 'cpu') effects.windUp(match, owner);
      }
    },

    /** Draws one frame. `dt` is game time and `real` wall time; both are 0 while paused. */
    frame(alpha: number, dt: number, real: number): void {
      if (!run) return;
      const { match, prev, rig } = run;
      effects.ahead(queue);
      for (let k = 0; k < queue.length; k++) {
        const e = queue[k]!;
        // Before anyone is posed for this picture, so that what stays behind is the last pose shown.
        if (e.type === 'tag') teamStage.leave(e, match);
        effects.play(e, match, shake);
      }
      if (queue.length > 0) ui.onEvents(queue, match, 0);
      queue.length = 0;

      if (real > 0) ultWindow.frame(match);
      if (!director.active) fighterFx.update(prev, match, alpha, dt);
      teamStage.update(match, dt);
      frameAlpha = alpha;
      frameDt = dt;
      camera.update(rig, prev, match, alpha, dt, koLeft, direct);
      if (dt > 0) fx.update(dt);
      ui.updateHud(match, 0, stage.stats);

      koLeft = Math.max(0, koLeft - real);
      if (resultsLeft > 0 && real > 0) {
        resultsLeft -= real;
        if (resultsLeft <= 0) {
          const winner: PlayerIndex = match.wins[0] >= match.wins[1] ? 0 : 1;
          ui.showResults(match, 0);
          deps.onResults(match.fighters[winner].id);
          end();
        }
      }
    },

    timeScale(): number {
      if (!run) return 1;
      if (koLeft > 0) return KO_SCALE;
      const { match } = run;
      if (match.phase !== 'ultOpener' || !match.ult) return 1;
      const f = match.fighters[match.ult.owner] as SimFighter;
      const windingUp = f.controller === 'cpu' && f.actionTick < frames(f, moveDef(f, 'ultOpener').startup);
      return windingUp ? WIND_UP_SCALE : 1;
    },

    fillMeter(who: PlayerIndex): void {
      if (run) run.match.fighters[who].meter = METER_MAX;
    },
    setAutoplay(on: boolean): void {
      autoplay = on;
      if (run) setController(run.match);
    },
    holdCpu(on: boolean): void {
      hold = on;
    },

    /** The practice room's opponent and what does not run out there. In force from the next tick. */
    setPractice(next: Setup): void {
      const changed = next.dummy !== setup.dummy;
      setup = next;
      if (!run?.room) return;
      apply(run);
      if (changed && computes(next.dummy)) run.cpu = createCpu(next.dummy, (Date.now() >>> 0) ^ 0x5bd1);
    },

    /** Practice room only: both back to where they begin. */
    restart,

    /** Practice room only: from close by the game plays this combo once, and then the person has the fighter again. */
    showCombo(taught: ComboRecipe): void {
      if (!run?.room) return;
      restart();
      placeFor(taught);
      if (taught.hot) overheat(0);
      playCombo(taught);
    },

    /** The person's fighter plays one of its taught combos once, with buttons as a person would press them. */
    playCombo,
    /** How the last combo stands, or null when none has been asked for. */
    get combo(): ComboState | null {
      return combo;
    },

    place,
    /** Puts a fighter with a heat gauge into Overheat. */
    overheat,
  };
}

export type Fight = ReturnType<typeof createFight>;
