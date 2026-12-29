/** One table from fight events to effects, sound and camera shake. */
import { Vector3 } from 'three';
import type { ArenaView, Fx, FxKind, SfxId } from '../core/contracts';
import type { FighterDef, FighterId, FighterState, GameEvent, HitStrength, MatchState, MoveSlot, PlayerIndex } from '../core/types';
import { FIGHTERS } from '../sim/fighters';
import { other } from '../sim/state';
import type { Cast } from './cast';
import { WET } from './fighterFx';
import { ROSTER } from './roster';
import type { OwnEvent } from './roster/types';
import type { Sound } from './sound';

interface HitLook { fx: FxKind; scale: number; sfx: Record<FighterDef['strikes'], SfxId>; shake: number; extra: FxKind | null }

const HITS: Readonly<Record<HitStrength, HitLook>> = {
  light: { fx: 'impactLight', scale: 0.9, sfx: { blade: 'cutLight', fist: 'hitLight' }, shake: 0.22, extra: null },
  heavy: { fx: 'impactHeavy', scale: 1, sfx: { blade: 'cutHeavy', fist: 'hitHeavy' }, shake: 0.55, extra: 'spark' },
  launch: { fx: 'impactHeavy', scale: 1.45, sfx: { blade: 'hitLaunch', fist: 'hitLaunch' }, shake: 1, extra: 'ring' },
};

/** How much higher each further hit of a combo sounds, and the hit from which it stops climbing. */
const PITCH_STEP = 0.012;
const PITCH_HITS = 11;
/** A counter hit shakes this much harder, and its ring is inside the one of a launch. */
const COUNTER_SHAKE = 4 / 3;
const COUNTER_RING = 0.7;
/** From this hit on the bursts shrink, so the fighters stay visible. */
const SHRINK_AFTER = 4;
const SHRINK_STEP = 0.075;
const SMALLEST = 0.7;
/** A blow lands low enough to break the floor under someone this close to it. */
const ON_FLOOR = 0.5;
/** Wetter than this, and not yet water, is the edge of a puddle: a little water and a little less stone. */
const DAMP = 0.25;
/** Where the wall breaks, below the point the body hit it with, so that the face stays free; the dust comes out at both sides. */
const WALL_CHIPS_DOWN = 0.55;
const WALL_DUST_DOWN = 0.7;
const WALL_DUST_ASIDE = 0.55;
/** The dust of a body that stays where it falls comes out at both sides of it, so that it can be seen lying there. */
const FALL_DUST_ASIDE = 0.8;
const AIR_MOVES: readonly MoveSlot[] = ['air1', 'air2', 'air3', 'air4', 'slam'];
const AIR_RATE = 1.2;
const AFTERIMAGE_SECONDS = 0.35;
const STEP_AFTERIMAGE_SECONDS = 0.15;
/** Sooner than this after the last one, a move of the same kind by the same fighter throws up nothing new. */
const AGAIN_TICKS = 8;
/** A gauge filling or emptying is heard this long after a blow, so as not to cover it. */
const AFTER_BLOW = 8;
/** Where along the flight of a thrown body the dust comes up. */
const FLIGHT_DUST = [0.4, 1, 1.6] as const;
/** A switch is a leap and a drop: these two at these rates each way, heavy and still under a light blow. */
const LEAVE_RATE = 0.75;
const LAND_RATE = 0.7;

export interface EffectsDeps {
  fx: Fx;
  sound: Sound;
  arena: ArenaView;
  cast: Cast;
  /** The one who was hit hard shakes while the blow holds. */
  tremble(who: PlayerIndex): void;
}

export function createEffects({ fx, sound, arena, cast, tremble }: EffectsDeps) {
  const at = new Vector3();
  const dir = new Vector3();
  const opts: { dir: Vector3; color: number | undefined; scale: number } = { dir, color: undefined, scale: 1 };
  const slipPlace = { x: 0, y: 0, z: 0 };

  const last: Partial<Record<GameEvent['type'], [number, number]>> = {};
  /** Each side's action of the tick before, null when it says nothing about what comes now. */
  const was: [FighterState['action'] | null, FighterState['action'] | null] = [null, null];
  let blowAt = -AFTER_BLOW;
  /** A gauge's sound that waits for a blow to have been heard. */
  let heldSfx: SfxId | null = null;
  let heldRate = 1;
  /** Whether this side is on its way down from a switch, and has done nothing but fall and strike since. */
  const arriving: [boolean, boolean] = [false, false];
  /** Who was on the court on this side for what is still to be played, where a switch in the same picture followed it. */
  const gone: [FighterId | null, FighterId | null] = [null, null];
  const idOf = (s: MatchState, who: PlayerIndex): FighterId => gone[who] ?? s.fighters[who].id;

  /** Whether this fighter's last one of these was long enough ago for another cloud. */
  function fresh(type: GameEvent['type'], who: PlayerIndex, tick: number): boolean {
    const ticks = (last[type] ??= [-AGAIN_TICKS, -AGAIN_TICKS]);
    const since = tick - ticks[who];
    if (since >= 0 && since < AGAIN_TICKS) return false;
    ticks[who] = tick;
    return true;
  }

  function burst(kind: FxKind, scale: number, color?: number): void {
    opts.scale = scale;
    opts.color = color;
    fx.burst(kind, at, opts);
  }

  /** Horizontal direction from one fighter to the other. */
  function toward(s: MatchState, from: PlayerIndex, to: PlayerIndex): void {
    const a = s.fighters[from];
    const b = s.fighters[to];
    dir.set(b.x - a.x, 0.15, b.z - a.z).normalize();
  }

  function atFeet(s: MatchState, who: PlayerIndex, height: number): void {
    const f = s.fighters[who];
    at.set(f.x, f.y + height, f.z);
    dir.set(-Math.sin(f.facing), 0.1, -Math.cos(f.facing));
  }

  /**
   * What the floor throws up under a fighter: dust and broken stone, or water and a ring where it lies under water.
   * With `aside` the dust comes up that far to the left and to the right of them.
   */
  function floor(s: MatchState, who: PlayerIndex, dust: number, chips = 0, aside = 0, offX = 0, offZ = 0): void {
    const f = s.fighters[who];
    const x = f.x + offX;
    const z = f.z + offZ;
    const wet = arena.wetness(x, z);
    const size = Math.max(dust, chips);
    at.set(x, 0.08, z);
    if (wet > WET) {
      burst('splash', size);
      arena.ripple(x, z, Math.min(1, size * 0.6));
      return;
    }
    const dry = wet > DAMP ? 0.6 : 1;
    if (dry < 1) burst('splash', size * 0.5);
    if (dust > 0 && aside === 0) burst('dust', dust * dry);
    if (chips > 0) burst('chips', chips * dry);
    if (aside === 0) return;
    for (let side = -aside; side <= aside; side += 2 * aside) {
      at.set(f.x + Math.cos(f.facing) * side, 0.08, f.z - Math.sin(f.facing) * side);
      burst('dust', dust * dry);
    }
  }

  /**
   * The cue of `who` for this, at `x`, `y`, `z`: the fighter's middle unless the event has a place. With `after`, a
   * sound that would fall on a blow is held back.
   */
  function cue(s: MatchState, who: PlayerIndex, name: OwnEvent, shake: (strength: number) => void,
    place?: { x: number; y: number; z: number }, on = who, after = false): void {
    const own = ROSTER[idOf(s, who)].cues?.[name];
    if (!own) return;
    if (own.fx) {
      atFeet(s, on, 1);
      if (place) at.set(place.x, place.y, place.z);
      for (let k = 0; k < own.fx.length; k++) {
        const { kind, scale, color } = own.fx[k]!;
        burst(kind, scale ?? 1, color);
      }
    }
    if (own.sfx) {
      if (after && s.tick - blowAt < AFTER_BLOW) {
        heldSfx = own.sfx;
        heldRate = own.rate ?? 1;
      } else sound.play(own.sfx, own.rate);
    }
    if (own.shake) shake(own.shake);
  }

  function hit(e: Extract<GameEvent, { type: 'hit' }>, s: MatchState, shake: (strength: number) => void): void {
    const look = HITS[e.strength];
    const hits = s.fighters[e.by].comboHits;
    const size = look.scale * Math.max(SMALLEST, 1 - SHRINK_STEP * Math.max(0, hits - SHRINK_AFTER));
    if (e.move === 'blast') {
      // All round, so it goes off at the one who fired it.
      const { blast } = ROSTER[idOf(s, e.by)];
      atFeet(s, e.by, 1);
      burst(blast?.fx ?? 'blast', 1, blast?.color);
    }
    at.set(e.x, e.y, e.z);
    toward(s, e.by, e.on);
    if (e.move !== 'blast') burst(look.fx, size);
    if (look.extra) burst(look.extra, size);
    // Before the floor is broken, which moves `at` away from the point of contact.
    if (e.counter) burst('ring', size * COUNTER_RING);
    if ((e.strength === 'launch' || e.move === 'slam') && s.fighters[e.on].y < ON_FLOOR) floor(s, e.on, 0, 1);
    sound.play(look.sfx[FIGHTERS[idOf(s, e.by)].strikes], 1 + PITCH_STEP * Math.max(0, Math.min(PITCH_HITS, hits) - 1));
    if (e.counter) sound.play('counter');
    shake(e.counter ? Math.min(1, look.shake * COUNTER_SHAKE) : look.shake);
    if (e.strength !== 'light') tremble(e.on);
    blowAt = s.tick;
    if (e.accent) cue(s, e.by, e.accent, shake, e);
  }

  function swing(s: MatchState, who: PlayerIndex, move: MoveSlot): void {
    const id = idOf(s, who);
    const def = FIGHTERS[id];
    const own = move === 'special' ? ROSTER[id].specialSfx : null;
    if (move === 'blast') sound.play(ROSTER[id].blast?.sfx ?? 'blast');
    else if (own) sound.play(own);
    else if (AIR_MOVES.includes(move)) sound.play('swingLight', AIR_RATE);
    else sound.play(def.moves[move]?.strength === 'light' ? 'swingLight' : 'swingHeavy');
  }

  return {
    /** Forgets what went before: for a new match, or fighters set down anew. */
    reset(): void {
      was[0] = was[1] = null;
      blowAt = -AFTER_BLOW;
      heldSfx = null;
      arriving[0] = arriving[1] = false;
      gone[0] = gone[1] = null;
    },

    /** Call with all that is about to be played, so that what came before a switch is told of the one who left. */
    ahead(events: readonly GameEvent[]): void {
      for (let k = events.length - 1; k >= 0; k--) {
        const e = events[k]!;
        if (e.type === 'tag') gone[e.who] = e.from;
      }
    },

    /** After each sim step: what no event tells of. */
    watch(s: MatchState, shake: (strength: number) => void): void {
      // The intro and a cinematic are cuts.
      if (s.phase === 'intro' || s.phase === 'ultCinematic') {
        this.reset();
        return;
      }
      if (heldSfx && s.tick - blowAt >= AFTER_BLOW) {
        sound.play(heldSfx, heldRate);
        heldSfx = null;
      }
      for (let k = 0; k < 2; k++) {
        const i = k as PlayerIndex;
        const { action, y } = s.fighters[i];
        // Anything else done or suffered in the air ends the drop. Down on the floor its landing is still to be played, and
        // they may have run on before the next picture.
        if (y > 0 && action !== 'fall' && action !== 'attack') arriving[i] = false;
        if (was[i] !== null && was[i] !== action && (action === 'hover' || action === 'glide')) cue(s, i, action, shake);
        was[i] = action;
      }
    },

    /** Sound and ring for the CPU winding up its ultimate. */
    windUp(s: MatchState, who: PlayerIndex): void {
      atFeet(s, who, 0.05);
      burst('ring', 1.5, ROSTER[idOf(s, who)].colour);
      sound.play('ultOpen', 1.4);
    },

    /** Call before the fighters are posed for this frame: a slip leaves behind the pose last shown. */
    play(e: GameEvent, s: MatchState, shake: (strength: number) => void): void {
      switch (e.type) {
        case 'hit':
          hit(e, s, shake);
          break;
        case 'guarded':
          at.set(e.x, e.y, e.z);
          toward(s, e.by, e.on);
          burst('guard', 1);
          sound.play('guard');
          shake(0.2);
          blowAt = s.tick;
          break;
        case 'perfectGuard': {
          const { perfect } = ROSTER[idOf(s, e.who)];
          at.set(e.x, e.y, e.z);
          toward(s, e.who, e.against);
          burst('perfect', 1);
          burst(perfect.fx, 1.2, perfect.color);
          sound.play(perfect.sfx);
          shake(0.35);
          break;
        }
        case 'guardBreak':
          atFeet(s, e.who, 1.1);
          burst('guard', 1.8);
          burst('ring', 1.2);
          sound.play('guardBreak');
          shake(0.7);
          break;
        case 'swing':
          swing(s, e.who, e.move);
          break;
        case 'dash': {
          const own = ROSTER[idOf(s, e.who)].dash;
          atFeet(s, e.who, 0.15);
          if (s.fighters[e.who].y < ON_FLOOR) floor(s, e.who, 1);
          if (own.fx) {
            atFeet(s, e.who, 0.15);
            burst(own.fx, 0.8);
          }
          sound.play(own.sfx);
          break;
        }
        case 'jump':
          atFeet(s, e.who, 0.1);
          floor(s, e.who, 0.6);
          sound.play('jump');
          break;
        case 'land':
          atFeet(s, e.who, 0.1);
          dir.set(0, 1, 0);
          // Hard is a body falling.
          if (e.hard) floor(s, e.who, 0.6, 0, FALL_DUST_ASIDE);
          else floor(s, e.who, 0.7);
          sound.play(e.hard ? 'fall' : 'land');
          if (e.hard) shake(0.35);
          if (arriving[e.who]) {
            arriving[e.who] = false;
            floor(s, e.who, 1.1);
            sound.play('roll', LAND_RATE);
            shake(0.25);
          }
          break;
        case 'tag': {
          gone[e.who] = null;
          arriving[e.who] = true;
          const { colour } = ROSTER[e.to];
          at.set(e.x, 1.1, e.z);
          dir.set(0, 1, 0);
          burst('ring', 1.3, colour);
          burst('gears', 1, colour);
          at.y = 0.08;
          burst('dust', 0.8);
          sound.play('jump', LEAVE_RATE);
          sound.play('swingHeavy', LEAVE_RATE);
          break;
        }
        case 'chase':
          atFeet(s, e.who, 0.1);
          floor(s, e.who, 0.9);
          at.y = 0.05;
          burst('ring', 0.6);
          sound.play('chase');
          break;
        case 'bounce':
          atFeet(s, e.who, 0.1);
          dir.set(0, 1, 0);
          floor(s, e.who, 1.2, 1);
          sound.play('bounce');
          shake(0.6);
          break;
        case 'splat':
          // Out of the wall, toward the middle of the court.
          dir.set(-e.x, 0, -e.z).normalize();
          for (let side = -WALL_DUST_ASIDE; side <= WALL_DUST_ASIDE; side += 2 * WALL_DUST_ASIDE) {
            at.set(e.x - dir.z * side, Math.max(0.1, e.y - WALL_DUST_DOWN), e.z + dir.x * side);
            burst('dust', 0.75);
          }
          at.set(e.x, Math.max(0.1, e.y - WALL_CHIPS_DOWN), e.z);
          dir.y = 0.2;
          burst('chips', 1.1);
          sound.play('splat');
          shake(0.95);
          break;
        case 'sidestep': {
          if (fresh(e.type, e.who, s.tick)) {
            atFeet(s, e.who, 0.1);
            const { facing } = s.fighters[e.who];
            const id = idOf(s, e.who);
            // The foot that pushes off is the one away from where they go; `side` 1 is toward their own left.
            const x = -Math.cos(facing) * e.side * 0.25;
            const z = Math.sin(facing) * e.side * 0.25;
            dir.set(x * 4, 0.1, z * 4);
            floor(s, e.who, 0.55, 0, 0, x, z);
            cast.get(id).model.leaveAfterimage(STEP_AFTERIMAGE_SECONDS);
          }
          sound.play('sidestep');
          break;
        }
        case 'roll':
          if (fresh(e.type, e.who, s.tick)) {
            atFeet(s, e.who, 0.1);
            floor(s, e.who, 0.8);
          }
          sound.play('roll');
          break;
        case 'grab':
          sound.play('grab');
          break;
        case 'grabbed':
          if (fresh(e.type, e.by, s.tick)) {
            at.set(e.x, e.y, e.z);
            toward(s, e.by, e.on);
            burst('ring', 0.55);
            burst('spark', 0.6);
          }
          sound.play('hold');
          shake(0.15);
          tremble(e.on);
          break;
        case 'thrown': {
          if (fresh(e.type, e.by, s.tick)) {
            at.set(e.x, e.y, e.z);
            toward(s, e.by, e.on);
            burst('impactHeavy', 1.25);
            burst('ring', 1.1);
            for (let k = 0; k < FLIGHT_DUST.length; k++) {
              toward(s, e.by, e.on);
              floor(s, e.on, 0.7 - k * 0.15, 0, 0, dir.x * FLIGHT_DUST[k]!, dir.z * FLIGHT_DUST[k]!);
            }
          }
          sound.play('throwHit');
          shake(0.8);
          tremble(e.on);
          break;
        }
        case 'throwBreak':
          if (fresh(e.type, 0, s.tick)) {
            at.set(e.x, e.y, e.z);
            toward(s, 0, 1);
            burst('guard', 0.75);
            burst('ring', 0.8);
          }
          sound.play('throwBreak');
          shake(0.35);
          break;
        case 'slip': {
          const id = idOf(s, e.who);
          cast.get(id).model.leaveAfterimage(AFTERIMAGE_SECONDS);
          at.set(e.x, e.y + 1, e.z);
          dir.set(0, 1, 0);
          burst('slip', 1, ROSTER[id].colour);
          sound.play('slip');
          // What this fighter leaves behind, at the middle of the old place.
          slipPlace.x = e.x;
          slipPlace.y = e.y + 1;
          slipPlace.z = e.z;
          cue(s, e.who, 'slip', shake, slipPlace);
          break;
        }
        case 'overheatStart':
          atFeet(s, e.who, 0.1);
          burst('ring', 1.4, ROSTER[idOf(s, e.who)].colour);
          burst('steam', 1.8);
          sound.play('overheat');
          shake(0.4);
          break;
        case 'overheatEnd':
          atFeet(s, e.who, 1.2);
          burst('steam', 1);
          break;
        case 'meterFull':
          sound.play('meterFull', e.who === 0 ? 1 : 0.75);
          break;
        case 'ultWindowOpen':
          atFeet(s, e.who, 0.05);
          burst('ring', 1.2, ROSTER[idOf(s, e.who)].colour);
          sound.play('ultOpen');
          break;
        case 'ultSign':
          sound.play('signOk');
          break;
        case 'ultShout':
          sound.play('shoutOk');
          break;
        case 'ultFizzle':
          sound.play('uiBack');
          break;
        case 'roundStart':
          sound.play('announce');
          break;
        case 'fightStart':
          sound.play('fight');
          break;
        case 'ko':
          atFeet(s, other(e.winner), 1);
          burst('impactHeavy', 1.8);
          sound.play('ko');
          shake(1);
          break;
        case 'timeUp':
          sound.play('bell');
          break;
        // The fight goes on: what says that a round is over is all at the feet of whoever lost it.
        case 'roundLost':
          for (let k = 0; k < 2; k++) {
            if (e.who !== null && e.who !== k) continue;
            atFeet(s, k as PlayerIndex, 0.1);
            burst('impactHeavy', 1.8);
          }
          sound.play(e.onTime ? 'bell' : 'ko');
          shake(1);
          break;
        case 'shot':
        case 'airJump':
          cue(s, e.who, e.type, shake);
          break;
        case 'double':
        case 'swap':
          cue(s, e.who, e.type, shake, e);
          break;
        case 'doubleGone':
          cue(s, e.who, e.struck ? 'doubleStruck' : 'doubleGone', shake, e);
          break;
        case 'shotClash':
          cue(s, e.winner ?? 0, 'shotClash', shake, e);
          break;
        // Seeds are the other one's doing.
        case 'seedPlanted':
          cue(s, e.on === 0 ? 1 : 0, 'seedPlanted', shake, undefined, e.on);
          break;
        case 'seedSprout':
          cue(s, e.on === 0 ? 1 : 0, 'seedSprout', shake, e, e.on);
          break;
        case 'ownFull':
        case 'ownSpent':
          cue(s, e.who, e.type, shake, undefined, e.who, true);
          break;
        default:
          break;
      }
    },
  };
}

export type Effects = ReturnType<typeof createEffects>;
