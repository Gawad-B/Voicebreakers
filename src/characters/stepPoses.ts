/**
 * Sidestep and the shove apart after a broken throw, for every fighter. The simulation carries the body; the feet are
 * placed against that movement here, so that a foot on the floor stays where it is on it.
 */
import { clamp01, smoothstep } from '../core/math';
import { SIDESTEP_LENGTH, SIDESTEP_TICKS, THROW_BREAK_PUSH, THROW_BREAK_PUSH_TICKS } from '../sim/constants';
import { blendParams, LAYOUT, makePose } from './poseParams';
import type { PoseSpec } from './poseParams';

/** What the sum of the sidestep's shrinking steps is counted in. */
const SHARES = (SIDESTEP_TICKS * (SIDESTEP_TICKS + 1)) / 2;
/** Ticks the shove is shown, then the stance is back. */
export const BROKEN_TICKS = 22;

const HIP = LAYOUT.hip[0];
const HIP_ROLL = LAYOUT.hipRot[0] + 2;
const HIP_PITCH = LAYOUT.hipRot[0];
const LEAN = LAYOUT.spine[0] + 2;
const FEET = [LAYOUT.footL[0], LAYOUT.footR[0]] as const;
const TOES = [LAYOUT.footLRot[0] + 1, LAYOUT.footRRot[0] + 1] as const;

/** How far the simulation has carried a sidestep once the pose at tick `tick` is shown. */
export function stepped(tick: number): number {
  const n = Math.min(SIDESTEP_TICKS, Math.max(0, tick + 1));
  return (SIDESTEP_LENGTH * (SIDESTEP_TICKS * n - (n * (n - 1)) / 2)) / SHARES;
}

/** The low body of a sidestep: sunk, guard half up, laid over the stance and the guard of each fighter. */
export function stepBody(stance: Float32Array, guard: Float32Array, own?: PoseSpec): Float32Array {
  const body = stance.slice();
  blendParams(stance, guard, 0.6, body);
  body[HIP + 1] = stance[HIP + 1]! - 0.16;
  return own ? makePose(body, own) : body;
}

/** One foot through the air from where it stood to its new place, both given against the body. */
function footStep(out: Float32Array, foot: number, travelled: number, tick: number, lift: number, land: number, whole: number, high: number): void {
  const o = FEET[foot]!;
  const k = clamp01((tick - lift) / (land - lift));
  // Against the floor the foot waits, crosses to its place and waits again.
  out[o] = out[o]! + whole * smoothstep(k) - travelled;
  const up = Math.sin(Math.PI * k) * high;
  out[o + 1] = out[o + 1]! + up;
  out[TOES[foot]!] = out[TOES[foot]!]! + up * 4;
}

/** `side` 1 goes to the fighter's own left. */
export function writeSidestep(stance: Float32Array, body: Float32Array, side: 1 | -1, tick: number, out: Float32Array): void {
  const down = smoothstep(clamp01((tick + 1) / 4)) * (1 - smoothstep(clamp01((tick - 11) / 6)));
  blendParams(stance, body, down, out);
  // Away from the danger and over the leading foot.
  out[HIP_PITCH] -= 0.12 * down;
  out[HIP_ROLL] -= 0.1 * side * down;
  out[LEAN] -= 0.1 * side * down;
  out[HIP] += 0.07 * side * down;
  const travelled = stepped(tick);
  const lead = side > 0 ? 0 : 1;
  const trail = 1 - lead;
  // The trailing foot pushes while the leading one reaches out; it follows once that one holds the weight.
  footStep(out, lead, travelled * side, tick, 0, 10, SIDESTEP_LENGTH * side, 0.13);
  footStep(out, trail, travelled * side, tick, 2, 13, SIDESTEP_LENGTH * side, 0.09);
}

/** How far the shove has carried a fighter back once the pose at tick `tick` is shown. */
export function shoved(tick: number): number {
  return (THROW_BREAK_PUSH * Math.min(THROW_BREAK_PUSH_TICKS, Math.max(0, tick + 1))) / THROW_BREAK_PUSH_TICKS;
}

/** Hands knocked apart, weight on the heels. */
export function brokenBody(stance: Float32Array, own?: PoseSpec): Float32Array {
  const body = makePose(stance, {
    handL: [0.62, 1.34, 0.1], elbowL: [1, -0.5, -0.3], fingerL: [0.6, 0.7, 0.3],
    handR: [-0.62, 1.26, 0.06], elbowR: [-1, -0.5, -0.3], curlL: [0.2, 0.1, 0.2],
  });
  body[HIP + 1] = stance[HIP + 1]! - 0.08;
  body[HIP + 2] = stance[HIP + 2]! - 0.1;
  body[HIP_PITCH] = stance[HIP_PITCH]! - 0.22;
  body[LAYOUT.spine[0]] = -0.2;
  body[LAYOUT.head[0]] = 0.2;
  return own ? makePose(body, own) : body;
}

export function writeBroken(stance: Float32Array, body: Float32Array, tick: number, out: Float32Array): void {
  const flung = smoothstep(clamp01((tick + 2) / 4)) * (1 - smoothstep(clamp01((tick - 9) / (BROKEN_TICKS - 9))));
  blendParams(stance, body, flung, out);
  const back = shoved(tick);
  const rear = stance[FEET[0] + 2]! < stance[FEET[1] + 2]! ? 0 : 1;
  for (let foot = 0; foot < 2; foot++) {
    const o = FEET[foot]! + 2;
    const lift = foot === rear ? -1 : 1;
    const land = foot === rear ? 5 : 10;
    const k = clamp01((tick - lift) / (land - lift));
    out[o] = stance[o]! - THROW_BREAK_PUSH * smoothstep(k) + back;
    const up = Math.sin(Math.PI * k) * 0.1;
    out[FEET[foot]! + 1] = stance[FEET[foot]! + 1]! + up;
  }
}
