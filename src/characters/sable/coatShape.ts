import type { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { torsoSkin } from '../body';
import { B } from '../bones';
import type { Skin } from '../meshBuilder';
import type { Rig } from '../rig';
import { v } from '../shapes';
import { BACK, FRONT, trunkPoint } from './build';

export const HEM = 0.33;
export const WAIST = 1.04;
export const COLLAR = 1.398;

/** How far each front edge stands from the middle of the front, radians: a deep V above, buttoned at the waist, parting below. */
export function front(y: number): number {
  if (y > 1.07) return lerp(0.05, 0.74, clamp01((y - 1.07) / 0.3) ** 0.75);
  // Open enough below that a leg striding forward comes out between the fronts and does not carry them like a sack.
  return lerp(0.03, 0.6, clamp01((0.98 - y) / 0.42));
}
/** Where the vent up the back begins, about the knee. The halves overlap all the way, so that legs apart do not open it. */
export const SPLIT = 0.56;
export const split = (y: number): number => -lerp(0.05, 0.17, clamp01((0.75 - y) / (0.75 - HEM)));

/** A point on the coat, `lift` metres outside its cloth. */
export function coatPoint(y: number, angle: number, lift: number): Vector3 {
  if (y >= WAIST - 0.02) return trunkPoint(y, angle, 0.014 + lift);
  // Below the belt it hangs straight and a little wider to the hem, in a few long folds.
  const down = clamp01((WAIST - 0.02 - y) / (WAIST - 0.02 - HEM));
  // Softer behind: a sharp fold beside the middle left no thickness to the canvas once the legs drew it apart.
  const fold = 0.024 * smoothstep(clamp01(down * 1.6)) * Math.abs(Math.sin((angle - BACK) * 4)) ** (Math.sin(angle) > 0 ? 1.2 : 0.6) - 0.01 * down;
  const hips = smoothstep(clamp01(down * 4));
  const near = trunkPoint(Math.max(0.975, y), angle, 0.014 + 0.01 * clamp01((WAIST - 0.02 - y) / 0.05));
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const power = (value: number): number => Math.sign(value) * Math.abs(value) ** 0.9;
  // Flat in front, close to the thighs: what stands far ahead of a leg rides high over it when the leg swings up.
  const ahead = s < 0;
  const rx = lerp(0.15, 0.182, down) + fold;
  const rz = ahead ? lerp(0.1, 0.104, down) + fold * 0.3 : lerp(0.114, 0.148, down) + fold;
  near.y = y;
  const wide = v(power(c) * rx, y, -power(s) * rz - 0.004);
  return near.lerp(wide, hips).add(v(c * lift, 0, -s * lift));
}

/**
 * Below the waist each half of the coat goes with its own leg, so that no knee can come through it: wholly with the
 * thigh, and below the knee mostly with the shin behind and little in front.
 */
export function coatSkin(rig: Rig, p: Vector3, side: 1 | -1): Skin {
  if (p.y >= 0.985) return torsoSkin(rig, p.y);
  const thigh = side > 0 ? B.thighL : B.thighR;
  // Behind, the panel stays with the hips down the middle as far as the split, so that it hangs closed.
  const back = p.z < -0.02;
  if (p.y > 0.66 || (back && p.y > SPLIT)) {
    const out = smoothstep(clamp01(Math.abs(p.x) / 0.12));
    // As fast as the trousers under it go with the thigh, or they would come through at the hip.
    const near = smoothstep(clamp01((0.995 - p.y) / 0.17));
    const whole = lerp(near * lerp(0.65, 1, out), 1, smoothstep(clamp01((0.82 - p.y) / 0.16)));
    // Over the whole half: let go within a hand's breadth of the middle, the panel turned inside out there when the legs part.
    const held = back ? (1 - smoothstep(clamp01(Math.abs(p.x) / 0.18))) * smoothstep(clamp01((p.y - SPLIT) / 0.12)) : 0;
    return [B.hips, thigh, whole * (1 - 0.75 * held)];
  }
  const behind = smoothstep(clamp01(0.5 - p.z / 0.14));
  const w = lerp(0.55, 0.92, behind) * smoothstep(clamp01((0.64 - p.y) / 0.2));
  return [thigh, side > 0 ? B.shinL : B.shinR, w];
}

/** The angle `s` of the way round one half of the skirt, in the order a sheet wants it: front to back on their left. */
export function skirtAngle(side: 1 | -1, s: number, y: number): number {
  return side > 0 ? lerp(FRONT + front(y), BACK - split(y), s) : lerp(BACK + split(y), FRONT + Math.PI * 2 - front(y), s);
}
