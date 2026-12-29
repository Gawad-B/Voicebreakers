import { clamp01, smoothstep } from '../core/math';
import { blendParams, LAYOUT, makePose, PARAMS } from './poseParams';
import type { PoseField, PoseSpec } from './poseParams';

/** Ticks a blow holds the body bent around it, and by which it has opened again. */
const HOLD = 4;
const OPEN = 18;
/** Ticks after being driven into the floor by which a body is pressed flat, unless its style says otherwise; a tick later it begins to let go. */
const PRESS = 5;
/** Ticks from there until it has left the floor, and until it is limp on the way up. */
const LIFT = 9;
const LIMP = 20;
/** Ticks from letting go of a wall to lying over on one side. */
const SLUMP = 22;

/** Written for a body whose hips stand at 0.98 m; positions are scaled to the fighter. */
const SPECS = {
  // On the way up: tipped back, arms and legs dragging below.
  rise: { hip: [0, 0.08, 0], hipRot: [-0.9, 0.2, 0], spine: [-0.3, 0, 0], head: [-0.25, -0.2, 0], handL: [0.55, 0.78, -0.12], elbowL: [1, 0, -0.5],
    handR: [-0.55, 0.72, -0.14], footL: [0.18, 0.45, 0.55], footR: [-0.14, 0.3, 0.45], footLRot: [0, 0.7], footRRot: [0, 0.7], kneeL: [0, 1, 0.3], kneeR: [0, 1, 0.3] },
  // Coming down: flat and past it, arms and legs left above.
  fall: { hip: [0, 0.08, 0], hipRot: [-1.6, 0.2, 0], spine: [-0.12, 0, 0], head: [0.3, -0.2, 0], handL: [0.5, 1.42, 0.02], elbowL: [1, 0, -0.5],
    handR: [-0.52, 1.36, 0.06], footL: [0.2, 1.3, 0.62], footR: [-0.14, 1.08, 0.72], footLRot: [0, 0.4], footRRot: [0, 0.4], kneeL: [0, 1, 0], kneeR: [0, 1, 0] },
  // Struck under the chest: flung open, chin up, legs kicking.
  arch: { hip: [0, 0.14, -0.06], hipRot: [-1.0, 0.15, 0], spine: [-0.75, 0, 0], head: [-0.85, -0.15, 0], handL: [0.68, 0.74, -0.42], elbowL: [1, -0.3, -0.4],
    handR: [-0.68, 0.66, -0.44], footL: [0.22, 1.12, 0.66], footR: [-0.16, 0.5, 0.64], footLRot: [0, 0.3], footRRot: [0, 0.8], kneeL: [0, 1, 0], kneeR: [0, 1, 0.4] },
  // Struck in the belly: folded round the blow, hands and feet left behind in front.
  fold: { hip: [0, 0.1, -0.24], hipRot: [-0.35, 0.2, 0], spine: [0.85, 0, 0], head: [0.55, -0.2, 0], handL: [0.3, 1.04, 0.66], elbowL: [1, -0.5, 0],
    handR: [-0.3, 0.96, 0.68], footL: [0.17, 0.74, 0.62], footR: [-0.13, 0.56, 0.68], footLRot: [0, 0.6], footRRot: [0, 0.6], kneeL: [0, 1, 0], kneeR: [0, 1, 0] },
  // Caught in the side: wrung round, one arm across, legs crossed.
  twist: { hip: [0.08, 0.12, -0.08], hipRot: [-0.95, 0.75, 0.55], spine: [-0.15, 0.75, 0.35], head: [-0.2, 0.6, 0.35], handL: [0.55, 1.42, -0.3], elbowL: [1, 0, -0.5],
    handR: [0.2, 1.05, 0.4], footL: [-0.16, 0.66, 0.66], footR: [-0.32, 0.92, 0.36], footLRot: [0, 0.6], footRRot: [0, 0.6], kneeL: [0, 1, 0], kneeR: [-0.3, 1, 0] },
  // Sent flying from behind: face down, everything trailing.
  prone: { hip: [0, 0.06, 0], hipRot: [1.35, 0.2, 0], spine: [0.08, 0, 0], head: [-0.6, -0.2, 0], handL: [0.48, 0.92, -0.36], elbowL: [1, 0.3, -0.4],
    handR: [-0.48, 0.86, -0.4], footL: [0.18, 1.1, -0.72], footR: [-0.14, 0.82, -0.7], footLRot: [0, 1.3], footRRot: [0, 1.3], kneeL: [0, -0.4, 1], kneeR: [0, -0.4, 1] },
  // The blow in the back: arched the other way, belly leading.
  bowed: { hip: [0, 0.04, 0.16], hipRot: [1.05, 0.15, 0], spine: [-0.85, 0, 0], head: [-0.75, -0.2, 0], handL: [0.55, 1.5, -0.3], elbowL: [1, 0, -0.6],
    handR: [-0.55, 1.42, -0.34], footL: [0.2, 1.42, -0.55], footR: [-0.15, 1.16, -0.62], footLRot: [0, 1.0], footRRot: [0, 1.0], kneeL: [0, -0.4, 1], kneeR: [0, -0.4, 1] },
  flat: { hip: [0, -0.82, 0], hipRot: [-1.56, 0.15, 0], spine: [0, 0, 0], head: [0.1, -0.2, 0], handL: [0.7, 0.1, -0.28], elbowL: [1, 0.2, 0],
    handR: [-0.7, 0.1, -0.24], thumbR: [-0.35, 0.02, 0.94], footL: [0.3, 0.13, 0.86], footR: [-0.26, 0.13, 0.82], footLRot: [0.4, -0.5], footRRot: [-0.4, -0.5], kneeL: [0, 1, 0], kneeR: [0, 1, 0] },
  flatDown: { hip: [0, -0.82, 0], hipRot: [1.56, 0.15, 0], spine: [0, 0, 0], head: [-0.35, 0.8, 0], handL: [0.62, 0.1, 0.42], elbowL: [1, 0.3, 0],
    handR: [-0.62, 0.1, 0.34], thumbR: [-0.35, 0.02, 0.94], footL: [0.26, 0.12, -0.84], footR: [-0.22, 0.12, -0.8], footLRot: [0.2, 1.4], footRRot: [-0.2, 1.4], kneeL: [0, -1, 0], kneeR: [0, -1, 0] },
  // Nothing held: head lolling, arms and knees hanging.
  limp: { hip: [0, 0, 0], hipRot: [-1.15, 0.3, 0.12], spine: [0.3, 0.2, 0.1], head: [0.5, -0.1, 0.35], handL: [0.44, 0.55, 0.14], elbowL: [1, 0, -0.3],
    handR: [-0.46, 0.52, 0.08], footL: [0.2, 0.42, 0.42], footR: [-0.16, 0.6, 0.56], footLRot: [0, 0.8], footRRot: [0, 0.8], kneeL: [0, 1, 0], kneeR: [0, 1, 0] },
  // Off the wall, the way the body already sags: folding forward, then rolling onto its side.
  sag: { hip: [0, -0.1, 0.05], hipRot: [0.6, 0.1, 0.1], spine: [0.45, 0, 0.1], head: [0.55, 0, 0.3], handL: [0.3, 0.5, 0.42], elbowL: [1, 0, -0.3],
    handR: [-0.46, 0.52, 0.34], thumbR: [-0.6, 0, 0.8], footL: [0.22, 0.2, -0.18], footR: [-0.2, 0.3, -0.3], footLRot: [0, 0.9], footRRot: [0, 0.9], kneeL: [0, 0, 1], kneeR: [0, 0, 1] },
  side: { hip: [0, -0.35, 0.1], hipRot: [1.1, 0.35, 1.15], spine: [0.3, 0.1, 0.15], head: [0.35, 0.2, 0.35], handL: [-0.12, 0.4, 0.7], elbowL: [0.6, 0.3, -0.6],
    handR: [-0.62, 0.3, 0.45], thumbR: [-0.55, 0, 0.83], footL: [0.08, 0.6, -0.5], footR: [-0.34, 0.34, -0.62], footLRot: [0, 1.0], footRRot: [0, 1.0], kneeL: [0, 0.3, 1], kneeR: [-0.3, 0, 1] },
} satisfies Record<string, PoseSpec>;

type Shape = keyof typeof SPECS;
const PLACED: readonly PoseField[] = ['hip', 'handL', 'handR', 'footL', 'footR'];
/** What two blows in a row do, from in front and from behind. */
const FRONT: readonly Shape[] = ['arch', 'fold', 'twist'];
const BEHIND: readonly Shape[] = ['bowed', 'twist'];

/**
 * A body in the air: bent around each blow, opening again as it flies, rising and falling differently, face down
 * when struck from behind, flat for a moment when driven into the floor and limp on the way up from it.
 */
export class AirReaction {
  private readonly shapes = {} as Record<Shape, Float32Array>;
  private blows = 0;
  private bent: Shape = 'arch';
  private behind = false;
  /** The pose tick of the last bounce, or of a drop from the wall. -1: none since the last blow. */
  private floored = -1;
  private slack = false;
  /** The pose the body last flew in, which the floor presses flat. None yet when the blow itself drove it down. */
  private readonly flown = new Float32Array(PARAMS);
  private flew = false;

  /** `loose` is the stance with open hands; `scale` the fighter's hip height over 0.98 m; `press` the ticks it takes to be pressed flat. */
  constructor(loose: Float32Array, scale: number, private readonly press = PRESS) {
    for (const name of Object.keys(SPECS) as Shape[]) {
      const pose = makePose(loose, SPECS[name]);
      for (const field of PLACED) {
        const [offset, length] = LAYOUT[field];
        for (let i = offset; i < offset + length; i++) pose[i] = pose[i]! * scale;
      }
      this.shapes[name] = pose;
    }
  }

  /** A blow lands; `vx, vz` is its push in the world. */
  blow(vx: number, vz: number, facing: number): void {
    this.behind = vx * Math.sin(facing) + vz * Math.cos(facing) > 0.1;
    const list = this.behind ? BEHIND : FRONT;
    this.bent = list[this.blows++ % list.length]!;
    this.floored = -1;
    this.slack = false;
    this.flew = false;
  }

  /** Driven into the floor at pose tick `tick`. */
  bounce(tick: number): void {
    this.floored = tick;
  }

  /** Let go by the wall: nothing in the body is left to hold it. */
  drop(): void {
    this.floored = -1;
    this.slack = true;
    this.behind = false;
  }

  /** Forgets the juggle, once the body is on its feet or on the floor. */
  clear(): void {
    this.blows = 0;
    this.floored = -1;
    this.slack = false;
  }

  /** Writes the pose `tick` ticks after the last blow, at vertical speed `vy`. */
  write(tick: number, vy: number, out: Float32Array): void {
    const s = this.shapes;
    const falling = smoothstep(clamp01((3 - vy) / 9));
    if (this.slack) {
      blendParams(s.sag, s.side, smoothstep(clamp01(tick / SLUMP)), out);
      return;
    }
    if (this.behind) blendParams(s.prone, s.limp, falling * 0.3, out);
    else blendParams(s.rise, s.fall, falling, out);
    const since = this.floored < 0 ? -1 : tick - this.floored;
    if (since >= 0) {
      const flat = this.behind ? s.flatDown : s.flat;
      const off = since - this.press - 1;
      if (off < 0) blendParams(this.flown, flat, this.flew ? clamp01((since + 1) / this.press) : 1, out);
      else {
        blendParams(s.limp, out, smoothstep(clamp01(off / LIMP)), out);
        blendParams(flat, out, smoothstep(clamp01(off / LIFT)), out);
      }
      return;
    }
    // Opens past its flight shape and comes back.
    const bend = 1 - smoothstep(clamp01((tick - HOLD) / (OPEN - HOLD))) - 0.13 * Math.sin(Math.PI * clamp01((tick - 13) / 14));
    blendParams(out, s[this.bent], bend, out);
    this.flown.set(out);
    this.flew = true;
  }
}
