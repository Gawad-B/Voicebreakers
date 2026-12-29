import { clamp01, lerp, smoothstep } from '../core/math';
import { B, FINGERS, fingerBone, sideSign } from './bones';
import type { Side } from './bones';
import { rigid } from './meshBuilder';
import type { MeshBuilder, Skin } from './meshBuilder';
import type { Rig } from './rig';
import { loft, smooth, v } from './shapes';
import type { Ring } from './shapes';

/** Weights along a chain: `joints` are [boneAbove, coordinate where it takes over], blended over +-half. */
export function chainSkin(value: number, first: number, joints: readonly (readonly [number, number])[], half: number): Skin {
  let below = first;
  for (const [bone, at] of joints) {
    if (value < at - half) break;
    if (value <= at + half) return [below, bone, smoothstep(clamp01((value - at + half) / (2 * half)))];
    below = bone;
  }
  return rigid(below);
}

export function torsoSkin(rig: Rig, y: number): Skin {
  const at = (i: number): number => rig.restPos[i].y;
  return chainSkin(y, B.hips, [[B.spine1, at(B.spine1)], [B.spine2, at(B.spine2)], [B.spine3, at(B.spine3)], [B.neck, at(B.neck) + 0.03]], 0.05);
}

/** [height, half width, half depth, forward offset] of a torso cross-section. */
export type Section = readonly [number, number, number, number];

/** Rows added between sections before the bones are weighed, so joints bend as the sections say. */
function between<T>(sections: readonly T[], place: (s: T) => number, spacing: number, mix: (i: number, t: number, at: number[]) => T): T[] {
  const at = sections.map(place);
  const out: T[] = [sections[0]!];
  for (let i = 0; i + 1 < sections.length; i++) {
    const steps = Math.max(1, Math.round((at[i + 1]! - at[i]!) / spacing));
    for (let s = 1; s < steps; s++) out.push(mix(i, s / steps, at));
    out.push(sections[i + 1]!);
  }
  return out;
}

export function torsoRings(rig: Rig, sections: readonly Section[], color: number, grow = 0, boxiness = 2.3): Ring[] {
  const columns = [1, 2, 3].map((k) => sections.map((s) => s[k]!));
  const rows = between(sections, (s) => s[0], 0.026, (i, t, at) => [lerp(at[i]!, at[i + 1]!, t),
    smooth(columns[0]!, at, i, t), smooth(columns[1]!, at, i, t), smooth(columns[2]!, at, i, t)] as const);
  return rows.map(([y, rx, rz, z]) => ({ p: v(0, y, z), rx: rx + grow, rz: rz + grow, color, skin: torsoSkin(rig, y), power: boxiness, fold: 0 }));
}

/**
 * [distance along the limb 0..2 (1 is the middle joint), radius, colour, then: depth of the cloth's folds, where round
 * the limb they start, and how far the section sits forward].
 */
export type LimbSection = readonly [number, number, number, number?, number?, number?];

function limb(sections: readonly LimbSection[]): LimbSection[] {
  const radii = sections.map((s) => s[1]);
  const folds = sections.map((s) => s[3] ?? 0);
  const shifts = sections.map((s) => s[5] ?? 0);
  return between<LimbSection>(sections, (s) => s[0], 0.085, (i, t, at) => [lerp(at[i]!, at[i + 1]!, t), smooth(radii, at, i, t),
    sections[t < 0.5 ? i : i + 1]![2], smooth(folds, at, i, t), lerp(sections[i]![4] ?? 0, sections[i + 1]![4] ?? 0, t), smooth(shifts, at, i, t)]);
}

function limbRings(rig: Rig, root: number, sections: readonly LimbSection[], skin: (t: number) => Skin): Ring[] {
  const [a, m, z] = [rig.restPos[root]!, rig.restPos[root + 1]!, rig.restPos[root + 2]!];
  return limb(sections).map(([t, r, color, fold, turn, forward]) => {
    const p = t <= 1 ? a.clone().lerp(m, t) : m.clone().lerp(z, t - 1);
    p.z += forward ?? 0;
    return { p, rx: r, rz: r, color, skin: skin(t), fold, turn };
  });
}

function armSkin(side: Side, t: number): Skin {
  const [shoulder, upper, fore, hand] = side === 'L'
    ? [B.shoulderL, B.upperArmL, B.foreArmL, B.handL] : [B.shoulderR, B.upperArmR, B.foreArmR, B.handR];
  if (t < 0.25) return [upper, shoulder, 0.55 * (1 - clamp01(t / 0.25))];
  return chainSkin(t, upper, [[fore, 1], [hand, 2]], 0.2);
}

export function armRings(rig: Rig, side: Side, sections: readonly LimbSection[]): Ring[] {
  return limbRings(rig, side === 'L' ? B.upperArmL : B.upperArmR, sections, (t) => armSkin(side, t));
}

export function legSkin(side: Side, t: number): Skin {
  const [thigh, shin, foot] = side === 'L' ? [B.thighL, B.shinL, B.footL] : [B.thighR, B.shinR, B.footR];
  if (t < 0.3) return [thigh, B.hips, 0.6 * (1 - smoothstep(clamp01(t / 0.3)))];
  return chainSkin(t, thigh, [[shin, 1], [foot, 2]], 0.18);
}

export function legRings(rig: Rig, side: Side, sections: readonly LimbSection[]): Ring[] {
  return limbRings(rig, side === 'L' ? B.thighL : B.thighR, sections, (t) => legSkin(side, t));
}

/** Palm and jointed fingers. Fingers point along the arm, palm down, thumb forward. */
export function hand(b: MeshBuilder, rig: Rig, side: Side, color: number, scale: number): void {
  const bone = side === 'L' ? B.handL : B.handR;
  const s = sideSign(side);
  const wrist = rig.restPos[bone];
  const palm = (d: number, rx: number, rz: number): Ring => ({
    p: v(wrist.x + s * d * scale, wrist.y, wrist.z + 0.003), rx: rx * scale, rz: rz * scale, color, skin: rigid(bone), power: 2.8,
  });
  // Side +Z: rx is the width across the palm, rz its thickness.
  b.line = 0.6;
  loft(b, [palm(-0.015, 0.028, 0.022), palm(0.035, 0.044, 0.022), palm(0.085, 0.047, 0.019), palm(0.118, 0.042, 0.012)],
    { segments: 14, side: v(0, 0, 1), capStart: true, capEnd: true, spacing: 0.025 });
  b.line = 0.45;
  for (let f = 0; f < FINGERS.length; f++) {
    const bones = [0, 1, 2].map((i) => fingerBone(side, f, i));
    const joints = bones.map((i) => rig.restPos[i]!);
    // The thumb ends early: held round a shaft, a long one stands out past the grip.
    const tip = joints[2]!.clone().add(joints[2]!.clone().sub(joints[1]!).multiplyScalar(f === 0 ? 0.15 : 0.8));
    const r = (f === 0 ? 0.016 : f === 4 ? 0.0105 : 0.0125) * scale;
    const ring = (p: typeof tip, radius: number, skin: Skin): Ring => ({ p, rx: radius, rz: radius, color, skin });
    const end = tip.clone().lerp(joints[2]!, -0.14);
    loft(b, [
      ring(joints[0]!.clone(), r, [bone, bones[0]!, 0.6]),
      ring(joints[1]!, r * 0.92, [bones[0]!, bones[1]!, 0.5]),
      ring(joints[2]!, r * 0.82, [bones[1]!, bones[2]!, 0.5]),
      ring(tip, r * 0.62, rigid(bones[2]!)),
      ring(end, r * 0.22, rigid(bones[2]!)),
    ], { segments: 8, side: v(0, 0, 1), capEnd: true, spacing: 1 });
  }
  b.line = 1;
}
