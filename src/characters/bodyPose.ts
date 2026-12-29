import { Quaternion, Vector3 } from 'three';
import { clamp01, smoothstep } from '../core/math';
import { FIGHTERS } from '../sim/fighters';
import type { CinematicPose } from '../core/contracts';
import type { FighterAction, FighterId, MoveSlot } from '../core/types';
import { rollOf } from '../sim/actions';
import { ROLL_TICKS } from '../sim/constants';
import { AirReaction } from './airReaction';
import { B, RIG_BONES } from './bones';
import { ClipSampler } from './clipSampler';
import { FEET, STEP_FROM, STEP_LIFT } from './ground';
import { HitReaction } from './hitReaction';
import type { MotionLibrary } from './motion';
import { key, LAYOUT, makePose, PARAMS, sampleKeys, sampleSwing } from './poseParams';
import type { Key } from './poseParams';
import type { Rig } from './rig';
import { createPose } from './solver';
import type { PoseBuffer, Solver } from './solver';
import { snapTicks } from './style';
import type { ClipAction, FighterStyle, Variant } from './style';
import { brokenBody, stepBody, writeBroken, writeSidestep } from './stepPoses';
import { grabKeys, PLAIN_THROW, plainThrowKeys } from './throwPoses';
import type { ThrowLook } from './throwPoses';

const GETUP_TICKS = 22;
/** Ticks of standing between which one with an idle pose goes over to it. */
const IDLE_FROM = 8;
const IDLE_TO = 24;
/** Ticks of a step where both feet go elsewhere: one after the other, the one that will bear the weight first. */
const ONE_STEP = 9;
/** Hip height the poses in the air are written for. */
const AIR_HIPS = 0.98;
const WATCHING: readonly (FighterAction | Variant)[] = ['idle', 'run', 'guard', 'guardHit', 'land', 'sidestep', 'grab', 'broken'];
/** The library's roll, and which second of it each tick of everybody's roll shows: forward, and backward as the same played back. */
const ROLL_CLIP = 'Roll';
const ROLL_AHEAD: readonly (readonly [number, number])[] = [[0, 0.06], [5, 0.3], [10, 0.54], [15, 0.72], [20, 0.95], [ROLL_TICKS, 1.15]];
const ROLL_BACK: readonly (readonly [number, number])[] = [[0, 1.05], [4, 0.85], [8, 0.7], [12, 0.52], [17, 0.3], [22, 0.08], [ROLL_TICKS, 0]];

function timeAt(table: readonly (readonly [number, number])[], tick: number): number {
  let i = 1;
  while (i < table.length - 1 && table[i]![0] < tick) i++;
  const [from, a] = table[i - 1]!;
  const [to, b] = table[i]!;
  return a + (b - a) * clamp01((tick - from) / (to - from));
}
const isVariant = (action: FighterAction | Variant): action is Variant => action === 'chase' || action === 'dropped' || action === 'broken';

/** A hand that takes hold of something: how much, and where its wrist goes in the fighter's own space. */
export interface Reach { weight: number; readonly at: Vector3 }

const qa = new Quaternion();
const qb = new Quaternion();
const aim = new Vector3();
const have = new Vector3();
const HANDS = [LAYOUT.handL[0], LAYOUT.handR[0]] as const;
const FINGER_AIMS = [LAYOUT.fingerL[0], LAYOUT.fingerR[0]] as const;
const CURLS = [LAYOUT.curlL[0], LAYOUT.curlR[0]] as const;
const ankles = [new Vector3(), new Vector3()] as const;
const turns = [new Quaternion(), new Quaternion()] as const;

export function blendPose(a: PoseBuffer, b: PoseBuffer, t: number, out: PoseBuffer): void {
  for (let i = 0; i < RIG_BONES; i++) qa.fromArray(a.q, i * 4).slerp(qb.fromArray(b.q, i * 4), t).toArray(out.q, i * 4);
  out.hips.lerpVectors(a.hips, b.hips, t);
}

/** Turns a fighter's state into a full body pose, from library clips or authored keys. */
export class BodyPoser {
  private readonly params = new Float32Array(PARAMS);
  private readonly spare = createPose();
  private readonly sampler: ClipSampler;
  /** Each swing's keys, the tick it strikes and how far its hips run ahead of its arms. */
  private readonly moves = new Map<MoveSlot, { keys: Key[]; contact: number; lead: number }>();
  private readonly reaction: HitReaction;
  readonly air: AirReaction;
  private hitVariant = false;
  /** Set when the pose just built puts the weapon away. */
  weaponHidden = false;
  /** Which way the sidestep or roll goes. */
  side: 1 | -1 = 1;
  /** Left and right hand, filled for the two who are in a throw. */
  readonly reaches: readonly [Reach, Reach] = [{ weight: 0, at: new Vector3() }, { weight: 0, at: new Vector3() }];
  private readonly step: Float32Array;
  private readonly broken: Float32Array;
  private readonly states: Partial<Record<FighterAction | Variant, Key[]>>;
  /** How this fighter is moved while held, by each way of throwing met so far. */
  private readonly caught = new Map<ThrowLook, Key[]>();
  private captor = PLAIN_THROW;
  private readonly weaponAim: Vector3 | null;
  /** How far the last standing pose was over to the idle one. */
  private standing = 0;
  /** Whether each foot stands elsewhere in the idle pose than in the stance, and so steps there; and the one the hips are over then. */
  private readonly steps: readonly boolean[];
  private readonly bearing: number;
  /** Metres each foot is up on its way to its place in the idle pose. Not in the pose itself: the floor step would put it down. */
  readonly lifts = [0, 0];

  constructor(readonly id: FighterId, private readonly rig: Rig, lib: MotionLibrary, private readonly solver: Solver, private readonly style: FighterStyle) {
    this.sampler = new ClipSampler(rig, lib, new Set([...Object.values(style.clips).map(([name]) => name), ROLL_CLIP]));
    const { stance } = style;
    this.step = stepBody(stance, style.states.guard[style.states.guard.length - 1]!.p, style.step);
    this.broken = brokenBody(stance);
    this.states = {
      grab: grabKeys(stance, makePose(stance, { hip: [0, -0.2, 0.2], handL: [0.14, 1.2, 0.8], handR: [-0.14, 1.2, 0.8] }),
        makePose(stance, { hip: [0, -0.28, 0.3], handL: [0.24, 0.8, 0.72], handR: [-0.24, 0.8, 0.72] })),
      throwing: plainThrowKeys(stance),
      ...style.states,
    };
    const waiting = style.idle?.pose ?? stance;
    const feet = [LAYOUT.footL[0], LAYOUT.footR[0]];
    this.steps = feet.map((at) => Math.hypot(waiting[at]! - stance[at]!, waiting[at + 2]! - stance[at + 2]!) > STEP_FROM);
    const [left, right] = feet.map((at) => Math.hypot(waiting[at]! - waiting[0]!, waiting[at + 2]! - waiting[2]!));
    this.bearing = left! < right! ? 0 : 1;
    this.weaponAim = style.rollAim ? new Vector3(...style.rollAim).normalize() : null;
    this.reaction = new HitReaction(rig, style.stance, style.flinch);
    this.air = new AirReaction(style.loose, rig.restPos[B.hips].y / AIR_HIPS, style.press);
    for (const [slot, build] of Object.entries(style.moves) as [MoveSlot, NonNullable<FighterStyle['moves'][MoveSlot]>][]) {
      const def = FIGHTERS[id].moves[slot];
      if (def) this.moves.set(slot, { keys: build(def), contact: def.startup, lead: Math.max(1, snapTicks(def) * 0.6) });
    }
  }

  /** Call when a new hit begins, with the push it gave. Two hits in a row look different. */
  nextHit(vx: number, vz: number, facing: number): void {
    this.hitVariant = !this.hitVariant;
    this.reaction.start(vx, vz, facing, this.hitVariant ? 1 : -1);
  }

  private keyed(keys: readonly Key[], t: number, out: PoseBuffer): void {
    sampleKeys(keys, t, this.params);
    this.solved(out);
  }

  /** Where `look` puts this fighter while it holds them. */
  heldBy(look: ThrowLook): void {
    this.captor = look;
    if (this.caught.has(look)) return;
    this.caught.set(look, look.victim.map((v) => key(v.t, makePose(this.style.loose, v.pose))));
  }

  private solved(out: PoseBuffer): void {
    for (let i = 0; i < 2; i++) {
      const { weight, at } = this.reaches[i]!;
      if (weight <= 0) continue;
      const hand = HANDS[i]!;
      const finger = FINGER_AIMS[i]!;
      this.params[hand] = this.params[hand]! + (at.x - this.params[hand]!) * weight;
      this.params[hand + 1] = this.params[hand + 1]! + (at.y - this.params[hand + 1]!) * weight;
      this.params[hand + 2] = this.params[hand + 2]! + (at.z - this.params[hand + 2]!) * weight;
      for (let k = 0; k < 3; k++) {
        this.params[finger + k] = this.params[finger + k]! * (1 - weight);
        this.params[CURLS[i]! + k] = this.params[CURLS[i]! + k]! + (0.75 - this.params[CURLS[i]! + k]!) * weight;
      }
    }
    this.weaponHidden = this.params[LAYOUT.weapon[0]] < 0.5;
    this.solver.solve(this.params, out);
  }

  cinematic(name: CinematicPose, t: number, out: PoseBuffer): void {
    this.lifts[0] = this.lifts[1] = 0;
    this.keyed(this.style.cine[name], clamp01(t), out);
  }

  /** A body in the air after `tick` ticks of the blow it took, rising or falling at `vy`. */
  aloft(tick: number, vy: number, out: PoseBuffer): void {
    this.lifts[0] = this.lifts[1] = 0;
    this.air.write(tick, vy, this.params);
    this.solved(out);
  }

  state(action: FighterAction | Variant, move: MoveSlot | null, tick: number, out: PoseBuffer): void {
    this.lifts[0] = this.lifts[1] = 0;
    const swing = action === 'attack' && move ? this.moves.get(move) : undefined;
    if (action === 'held') {
      if (!this.caught.has(this.captor)) this.heldBy(this.captor);
    }
    const keys = action === 'held' ? this.caught.get(this.captor) : this.states[action];
    if (swing) {
      sampleSwing(swing.keys, tick, swing.contact, swing.lead, this.params);
      this.solved(out);
    }
    else if (keys) this.keyed(keys, tick, out);
    else if (action === 'hit') {
      this.reaction.write(tick, this.params);
      this.weaponHidden = false;
      this.solver.solve(this.params, out);
    }
    else if (action === 'sidestep') {
      writeSidestep(this.style.stance, this.step, this.side, tick, this.params);
      this.solved(out);
    }
    else if (action === 'broken') {
      writeBroken(this.style.stance, this.broken, tick, this.params);
      this.solved(out);
    }
    else if (action === 'roll') this.roll(tick, out);
    else if (action === 'ultPose') this.cinematic('sign', tick / 18, out);
    else if (action === 'ultCast') this.cinematic('charge', tick / 60, out);
    else if (action === 'ultVictim') this.cinematic('victim', (tick % 90) / 90, out);
    else if (action === 'idle') this.stand(tick, out);
    else if (!isVariant(action)) this.fromClip(action, tick, out);
    if (WATCHING.includes(action)) {
      this.solver.fk(out);
      const tilt = action === 'idle' && this.standing > 0 ? this.style.idle?.head : undefined;
      this.solver.gaze(out, this.style.gaze + (action === 'idle' ? this.style.glance?.(tick / 60) ?? 0 : 0), tilt, this.standing);
    }
  }

  /** Standing: the clip and the stance at first, then the fighter's own pose, if they have one. */
  private stand(tick: number, out: PoseBuffer): void {
    const { idle } = this.style;
    const over = idle ? smoothstep(clamp01((tick - IDLE_FROM) / (IDLE_TO - IDLE_FROM))) : 0;
    this.standing = over;
    if (over < 1) this.fromClip('idle', tick, out);
    if (!idle || over === 0) return;
    this.params.set(idle.pose);
    idle.alive?.(tick / 60, this.params);
    const own = over < 1 ? this.spare : out;
    this.solver.solve(this.params, own);
    if (over < 1) this.stepOver(out, own, over, tick);
    this.weaponHidden = over >= 0.5 && this.params[LAYOUT.weapon[0]]! < 0.5;
  }

  /** Blends `out` over to `own`. A foot that goes elsewhere steps there, and one that stays is held: joints alone would let both slide. */
  private stepOver(out: PoseBuffer, own: PoseBuffer, over: number, tick: number): void {
    const { solver, lifts } = this;
    solver.fk(out);
    for (let i = 0; i < 2; i++) {
      ankles[i]!.copy(solver.pos[FEET[i]![1]]!);
      turns[i]!.copy(solver.world[FEET[i]![1]]!);
    }
    solver.fk(own);
    const inTurn = this.steps[0]! && this.steps[1]!;
    for (let i = 0; i < 2; i++) {
      const from = i === this.bearing ? IDLE_FROM : IDLE_TO - ONE_STEP;
      const way = inTurn ? clamp01((tick - from) / ONE_STEP) : (tick - IDLE_FROM) / (IDLE_TO - IDLE_FROM);
      const share = smoothstep(way);
      ankles[i]!.lerp(solver.pos[FEET[i]![1]]!, share);
      turns[i]!.slerp(solver.world[FEET[i]![1]]!, share);
      lifts[i] = this.steps[i] ? STEP_LIFT * Math.sin(Math.PI * way) : 0;
    }
    blendPose(out, own, over, out);
    solver.fk(out);
    for (let i = 0; i < 2; i++) solver.stepFoot(out, FEET[i]![0], ankles[i]!, turns[i]!);
  }

  private play(clip: ClipAction, seconds: number, loop: boolean, out: PoseBuffer): void {
    const [name, rate] = this.style.clips[clip];
    this.sampler.sample(name, seconds * rate, loop, out);
  }

  private roll(at: number, out: PoseBuffer): void {
    const { solver, params } = this;
    // A roll that takes a different time is the same one, quicker or slower.
    const tick = at * (ROLL_TICKS / rollOf(this).ticks);
    this.weaponHidden = false;
    this.sampler.sample(ROLL_CLIP, timeAt(this.side > 0 ? ROLL_AHEAD : ROLL_BACK, tick), false, out);
    params.set(this.style.stance);
    solver.fk(out);
    solver.fingers(params, out, 'R', 1);
    solver.fingers(params, out, 'L', 1);
    const tucked = smoothstep(clamp01(tick / 4)) * (1 - smoothstep(clamp01((tick - 20) / 7)));
    if (this.weaponAim) solver.point(out, B.handR, have.set(0, 0, 1).applyQuaternion(qa.copy(this.rig.restQuat[B.handR]).invert()), aim.copy(this.weaponAim), tucked);
    const up = this.style.roll?.rise ?? (this.side > 0 ? 18 : 17);
    const rise = smoothstep(clamp01((tick - up) / (ROLL_TICKS - 2 - up)));
    if (rise > 0) {
      solver.solve(this.style.stance, this.spare);
      blendPose(out, this.spare, rise, out);
    }
  }

  private fromClip(wanted: FighterAction, tick: number, out: PoseBuffer): void {
    // Gliding and hovering look like falling until a fighter brings poses of their own.
    const action = wanted === 'glide' || wanted === 'hover' ? 'fall' : wanted;
    const seconds = tick / 60;
    const fallen = this.sampler.duration(this.style.clips.death[0]);
    this.weaponHidden = false;
    switch (action) {
      case 'run': this.play('run', seconds, true, out); break;
      case 'jump': this.play('jump', seconds, false, out); break;
      case 'fall': this.play('fall', seconds, true, out); break;
      case 'land': this.play('land', seconds, false, out); break;
      case 'dash': this.play('dash', seconds, false, out); break;
      case 'down': this.play('death', fallen, false, out); break;
      case 'getup': this.play('death', fallen * (1 - clamp01(tick / GETUP_TICKS)), false, out); break;
      default: this.play('idle', seconds, true, out);
    }
    this.adjust(action, seconds, out);
    if (action === 'getup') {
      const rise = smoothstep(clamp01((tick / GETUP_TICKS - 0.45) / 0.55));
      if (rise > 0) {
        this.solver.solve(this.style.stance, this.spare);
        blendPose(out, this.spare, rise, out);
      }
    }
  }

  /** Lays the fighter's own carriage, arms and stance over a library clip. */
  private adjust(action: FighterAction, seconds: number, pose: PoseBuffer): void {
    const { solver, params } = this;
    params.set(this.style.stance);
    const fallen = action === 'down' || action === 'getup';
    if (!fallen) {
      const overlay = this.style.adjust(action, seconds, params);
      const [lift, pitch, yaw] = this.style.carriage(action, seconds);
      pose.hips.y += lift * this.rig.legScale;
      solver.fk(pose);
      solver.turn(pose, B.hips, 0, yaw);
      solver.fk(pose);
      solver.turn(pose, B.spine1, pitch, 0);
      solver.fk(pose);
      solver.turn(pose, B.neck, -pitch * 0.7, -yaw * 0.8);
      solver.fk(pose);
      solver.arm(params, pose, 'R', overlay.armR);
      solver.arm(params, pose, 'L', overlay.armL);
      solver.leg(params, pose, 'L', overlay.legs);
      solver.leg(params, pose, 'R', overlay.legs);
    } else {
      solver.fk(pose);
    }
    // Clip hands are open; the fighter's own grip and fists stay closed.
    solver.fingers(params, pose, 'R', 1);
    solver.fingers(params, pose, 'L', 1);
  }
}
