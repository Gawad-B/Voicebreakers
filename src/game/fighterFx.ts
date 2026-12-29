/** Everything that follows the fighters during a fight: poses, trails, their props, heat. */
import { Vector3 } from 'three';
import { isStyled } from '../characters/animator';
import type { ArenaView, Fx } from '../core/contracts';
import type { FighterState, MatchState, PlayerIndex } from '../core/types';
import { frames, moveDef, rollOf } from '../sim/actions';
import { HOLD_DRAW_TICKS, ROLL_TICKS } from '../sim/constants';
import { FIGHTERS } from '../sim/fighters';
import type { SimFighter } from '../sim/state';
import { pretend, type Cast } from './cast';
import { ROSTER } from './roster';

const TRAIL_MARGIN = 2;
/** How far the one who was hit shakes sideways during the hit-stop, in metres. */
const TREMBLE = 0.03;
const TREMBLE_RATE = 110;
/** Water deeper than this is splashed. */
export const WET = 0.5;
/** An ankle above this has left the floor, one back under the lower height has been put down again. */
const FOOT_UP = 0.24;
const FOOT_DOWN = 0.16;
const FEET = ['footL', 'footR'] as const;
/** The tick of everybody's roll at which the body comes down again. One that takes another time is the same roll, slower or quicker. */
const ROLL_LANDS = 20;

function swinging(f: FighterState): boolean {
  if (f.action !== 'attack' || f.move === null) return false;
  if (f.move === 'special' && (FIGHTERS[f.id].throwsWeapon || ROSTER[f.id].specialTrail === false)) return false;
  // Overheat shortens moves, and the sim fixes the speed when a move starts.
  const sim = f as SimFighter;
  const def = moveDef(sim, f.move);
  const startup = frames(sim, def.startup);
  return f.actionTick >= startup - TRAIL_MARGIN && f.actionTick <= startup + frames(sim, def.active) + TRAIL_MARGIN;
}

export function createFighterFx(cast: Cast, fx: Fx, arena: ArenaView) {
  const at = new Vector3();
  const burst: { scale: number } = { scale: 0.6 };
  const step: { scale: number } = { scale: 0.35 };
  const steamWait: [number, number] = [0, 0];
  const lifted: [boolean, boolean, boolean, boolean] = [false, false, false, false];
  const rolled: [boolean, boolean] = [false, false];
  let trembler: PlayerIndex | null = null;
  let phase = 0;

  /** Rings and a few drops where someone running through water puts a foot down. */
  function steps(i: PlayerIndex, f: FighterState): void {
    const { model } = cast.get(f.id);
    for (let k = 0; k < 2; k++) {
      const slot = i * 2 + k;
      model.bones[FEET[k]!].getWorldPosition(at);
      if (at.y > FOOT_UP) lifted[slot] = true;
      else if (at.y < FOOT_DOWN && lifted[slot]) {
        lifted[slot] = false;
        if ((f.action !== 'run' && f.action !== 'dash') || arena.wetness(at.x, at.z) <= WET) continue;
        arena.ripple(at.x, at.z, 0.3);
        at.y = 0.02;
        fx.burst('splash', at, step);
      }
    }
  }

  /** The dust, or the water, where a roll comes down. */
  function rollLands(i: PlayerIndex, f: FighterState): void {
    if (f.action !== 'roll' || f.actionTick < (ROLL_LANDS * rollOf(f).ticks) / ROLL_TICKS) {
      rolled[i] = false;
      return;
    }
    if (rolled[i]) return;
    rolled[i] = true;
    at.set(f.x, 0.08, f.z);
    burst.scale = 0.8;
    if (arena.wetness(f.x, f.z) <= WET) {
      fx.burst('dust', at, burst);
      return;
    }
    fx.burst('splash', at, burst);
    arena.ripple(f.x, f.z, 0.5);
  }

  function tremble(i: PlayerIndex, f: FighterState, hitStop: number, dt: number): void {
    if (trembler !== i || hitStop === 0) return;
    const { root } = cast.get(f.id).model;
    phase += dt * TREMBLE_RATE;
    const by = Math.sin(phase) * TREMBLE;
    // Sideways of the way the fighter faces. The animator sets the place anew every frame.
    root.position.x += Math.cos(f.facing) * by;
    root.position.z -= Math.sin(f.facing) * by;
  }

  function heat(i: PlayerIndex, f: FighterState, dt: number): void {
    const { model } = cast.get(f.id);
    if (FIGHTERS[f.id].gauge !== 'heat') {
      model.setGlow(f.action === 'ultPose' ? 0.5 : 0);
      return;
    }
    const over = f.overheat > 0;
    model.setGlow(over ? 1 : (f.heat / 100) * 0.6);
    steamWait[i] -= dt;
    if (steamWait[i] > 0 || (!over && f.heat < 75)) return;
    steamWait[i] = over ? 0.12 : 0.5;
    model.bones.spine3.getWorldPosition(at);
    at.x -= Math.sin(model.root.rotation.y) * 0.32;
    at.z -= Math.cos(model.root.rotation.y) * 0.32;
    at.y += 0.25;
    burst.scale = over ? 0.6 : 0.4;
    fx.burst('steam', at, burst);
    if (over) fx.burst('ember', at, burst);
  }

  return {
    /** This one shakes for as long as the hit-stop that has just begun, or that comes once they are drawn into a hold. */
    tremble(who: PlayerIndex): void {
      trembler = who;
      phase = 0;
    },
    reset(): void {
      trembler = null;
      lifted.fill(false);
      rolled.fill(false);
    },
    update(prev: MatchState, now: MatchState, alpha: number, dt: number): void {
      if (now.hitStop === 0 && trembler !== null) {
        const { action, actionTick } = now.fighters[trembler];
        if (action !== 'held' || actionTick >= HOLD_DRAW_TICKS) trembler = null;
      }
      // The one held is posed first: the thrower's hands go to where they are.
      const first = now.fighters[1].action === 'held' ? 1 : 0;
      for (let k = 0; k < 2; k++) {
        const i = (k ^ first) as PlayerIndex;
        const f = now.fighters[i];
        const { model, animator, props } = cast.get(f.id);
        const foe = cast.get(now.fighters[i === 0 ? 1 : 0].id);
        if (isStyled(animator)) animator.hold(foe);
        // The sim holds the action tick still in the intro and the window, so the phase's tick plays those poses.
        if (f.action === 'intro' || f.action === 'ultPose') {
          pretend(cast.get(f.id), f.action, now.phaseTick + alpha, f.x, f.y, f.z, f.facing, dt);
        } else {
          animator.setCinematicPose(null, 0);
          // One who has just changed places was not on the way from the other one.
          animator.update(prev.fighters[i].id === f.id ? prev.fighters[i] : f, f, alpha, dt);
        }
        tremble(i, f, now.hitStop, dt);
        model.updateSprings(dt);
        heat(i, f, dt);
        if (dt > 0) {
          steps(i, f);
          rollLands(i, f);
        }
        fx.trail(i, model.weaponTip, model.weaponBase, now.phase !== 'ultWindow' && swinging(f), ROSTER[f.id].colour);
        props?.update(prev, now, i, alpha, dt);
      }
    },
  };
}
