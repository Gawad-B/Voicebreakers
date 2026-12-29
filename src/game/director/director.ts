/** Plays a timeline over the sim's cinematic: moves only the models, never the fighters. */
import { Vector3 } from 'three';
import type { ArenaView, CameraShot, Fx, GameUi } from '../../core/contracts';
import { clamp } from '../../core/math';
import type { FighterId, MatchState, PlayerIndex } from '../../core/types';
import { other } from '../../sim/state';
import { pretend, type Cast } from '../cast';
import type { Sound } from '../sound';
import { placeAt, poseT, shotAt, spanAt, timelineFor, valueAt, type Placement, type ShotSample } from './sample';
import type { Beat, Local, PoseSpan, Scenery, Timeline } from './types';

const WALL = 16.5;

export interface DirectorDeps { cast: Cast; fx: Fx; sound: Sound; arena: ArenaView; ui: GameUi }

export function createDirector({ cast, fx, sound, arena, ui }: DirectorDeps) {
  let line: Timeline | null = null;
  let owner: PlayerIndex = 0;
  let nextBeat = 0;
  /** The attacker's, while their full ultimate plays. */
  let scenery: Scenery | null = null;
  // The attacker's place and the unit vector toward the victim's.
  let ax = 0;
  let az = 0;
  let fwdX = 0;
  let fwdZ = 1;
  let yaw = 0;

  const placement: Placement = { f: 0, r: 0, u: 0, yaw: 0 };
  const sample: ShotSample = { eye: [0, 0, 0], look: [0, 0, 0], fov: 50, roll: 0 };
  const at = new Vector3();
  const dir = new Vector3();
  const opts: { dir: Vector3 | undefined; color: number | undefined; scale: number } = { dir: undefined, color: undefined, scale: 1 };

  /** Right of a camera looking along (x, z) is (-z, x). */
  function world(p: Local, out: Vector3): Vector3 {
    return out.set(ax + fwdX * p[0] - fwdZ * p[1], p[2], az + fwdZ * p[0] + fwdX * p[1]);
  }

  function fire(beat: Beat, shake: (strength: number) => void): void {
    if (beat.sfx) sound.play(beat.sfx, beat.rate);
    if (beat.shake) shake(beat.shake);
    if (!beat.fx) return;
    if (beat.pos) world(beat.pos, at);
    else at.set(ax, 1, az);
    const d = beat.dir;
    if (d) dir.set(fwdX * d[0] - fwdZ * d[1], d[2], fwdZ * d[0] + fwdX * d[1]);
    opts.dir = d ? dir : undefined;
    opts.color = beat.color;
    opts.scale = beat.scale ?? 1;
    fx.burst(beat.fx, at, opts);
  }

  function pose(id: FighterId, spans: readonly PoseSpan[], tick: number, p: Placement, dt: number): void {
    const actor = cast.get(id);
    const span = spanAt(spans, tick);
    const x = ax + fwdX * p.f - fwdZ * p.r;
    const z = az + fwdZ * p.f + fwdX * p.r;
    const facing = yaw + p.yaw;
    if (span.pose === 'fall' || span.pose === 'down') {
      pretend(actor, span.pose === 'fall' ? 'launched' : 'down', tick - span.from, x, p.u, z, facing, dt);
    } else {
      actor.animator.setCinematicPose(span.pose, poseT(span, tick));
      actor.animator.update(actor.before, actor.state, 1, dt);
      actor.model.root.position.set(x, p.u, z);
      actor.model.root.rotation.y = facing;
    }
    actor.model.updateSprings(dt);
    actor.props?.cinematic?.(span.pose, poseT(span, tick), dt);
  }

  function start(s: MatchState): void {
    const u = s.ult!;
    owner = u.owner;
    const a = s.fighters[owner];
    const d = s.fighters[other(owner)];
    line = timelineFor(a.id, u.tier);
    nextBeat = 0;
    ax = a.x;
    az = a.z;
    yaw = Math.atan2(d.x - a.x, d.z - a.z);
    fwdX = Math.sin(yaw);
    fwdZ = Math.cos(yaw);
    fx.clear();
    for (let k = 0; k < 2; k++) {
      const actor = cast.get(s.fighters[k as PlayerIndex].id);
      actor.props?.reset();
      actor.model.setWeaponVisible(true);
      actor.model.setGlow(0);
    }
    scenery = u.tier === 'full' ? cast.get(a.id).scenery : null;
    if (scenery) {
      scenery.root.position.set(ax, 0, az);
      scenery.root.rotation.y = yaw;
      scenery.root.visible = true;
    }
    if (line.cutIn) ui.cutIn(a.id);
  }

  return {
    get active(): boolean {
      return line !== null;
    },

    /** Call after each sim step of the cinematic phase. */
    step(s: MatchState, shake: (strength: number) => void): void {
      if (!line) start(s);
      const beats = line!.beats;
      while (nextBeat < beats.length && beats[nextBeat]!.at <= s.phaseTick) fire(beats[nextBeat++]!, shake);
    },

    /** Poses both fighters, sets the arena and fills the camera shot for this frame. */
    frame(s: MatchState, alpha: number, dt: number, shot: CameraShot): void {
      if (!line) return;
      const tick = clamp(s.phaseTick - 1 + alpha, 0, line.duration - 0.001);
      const a = s.fighters[owner].id;
      const d = s.fighters[other(owner)].id;
      placeAt(line.attackerPath, tick, placement);
      pose(a, line.attacker, tick, placement, dt);
      placeAt(line.victimPath, tick, placement);
      pose(d, line.victim, tick, placement, dt);
      scenery?.update(tick, dt);
      cast.get(a).model.setGlow(valueAt(line.glow, tick));
      const blend = valueAt(line.blend, tick);
      arena.setMood(blend > 0 ? line.mood : 'dusk', blend);

      shotAt(line.shots, tick, sample);
      world(sample.eye, shot.position);
      world(sample.look, shot.target);
      // From outside the ring the camera climbs over the wall.
      const out = Math.hypot(shot.position.x, shot.position.z) - WALL;
      if (out > 0) shot.position.y = Math.max(shot.position.y, 1.6 + out * 0.4);
      shot.fov = sample.fov;
      shot.roll = sample.roll;
    },

    end(): void {
      if (!line) return;
      line = null;
      if (scenery) {
        scenery.root.visible = false;
        scenery.reset();
        scenery = null;
      }
      arena.setMood('dusk', 0);
      for (let k = 0; k < cast.present.length; k++) {
        const actor = cast.present[k]!;
        actor.animator.setCinematicPose(null, 0);
        actor.model.setGlow(0);
      }
    },
  };
}
