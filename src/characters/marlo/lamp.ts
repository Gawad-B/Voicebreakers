import { Vector3 } from 'three';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import { ellipsoid, loft, rod, torus, v } from '../shapes';
import type { Ring } from '../shapes';
import { MARLO_COLOURS as C } from './colours';

/** Where the iron arm leaves the harness, its joint, and the middle of the lamp it carries, all standing at rest. */
export const ROOT = v(-0.05, 1.285, -0.23);
export const JOINT = v(-0.42, 1.25, -0.47);
export const LAMP = v(-0.54, 1.68, -0.54);
/** The lamp looks forward and a little down. */
const AHEAD = v(0, -0.19, 1).normalize();
const RIGHT = v(1, 0, 0);
const UP = new Vector3().crossVectors(AHEAD, RIGHT).normalize();

/** A point by the lamp: `s` along where it looks, `x` across and `y` up from its middle. */
const at = (s: number, x = 0, y = 0): Vector3 => LAMP.clone().addScaledVector(AHEAD, s).addScaledVector(RIGHT, x).addScaledVector(UP, y);
const round = (a: number, r: number, s: number): Vector3 => at(s, Math.cos(a) * r, Math.sin(a) * r);

/** Rings about the lamp's own axis: [along, radius, colour]. */
function turned(b: MeshBuilder, profile: readonly (readonly [number, number, number])[], skin: Skin, segments: number, glow = 0, caps = true): void {
  const rings: Ring[] = profile.map(([s, r, color]) => ({ p: at(s), rx: r, rz: r, color, skin, glow }));
  loft(b, rings, { segments, side: RIGHT, capStart: caps, capEnd: caps, spacing: 1 });
}

/** The ribbed glass: a barrel of steps and a front of rings, lit of itself, round a bull's eye that can flare. */
function lens(b: MeshBuilder, skin: Skin): void {
  b.line = 0.25;
  const barrel: [number, number, number][] = [[-0.075, 0.17, C.glass]];
  for (let i = 0; i < 6; i++) {
    const s = -0.065 + i * 0.043;
    barrel.push([s, 0.19, C.glass], [s + 0.014, 0.204, C.glassRib], [s + 0.03, 0.19, C.glass], [s + 0.036, 0.172, C.glass]);
  }
  turned(b, barrel, skin, 24, 0, false);
  turned(b, [[0.195, 0.178, C.glass], [0.222, 0.166, C.glass], [0.228, 0.13, C.glassRib], [0.238, 0.122, C.glass], [0.241, 0.086, C.glassRib],
    [0.25, 0.078, C.glass], [0.252, 0.048, C.glassRib], [0.262, 0.036, C.glass], [0.27, 0.022, C.glassRib], [0.274, 0.012, C.glass]], skin, 24, 0);
  turned(b, [[0.274, 0.012, C.glassRib], [0.279, 0.008, C.glassRib], [0.281, 0.002, C.glassRib]], skin, 12, 1);
  b.line = 1.3;
}

/** Brass housing, lens, bezel and cage, a vented cap and the handle it is held by. */
function housing(b: MeshBuilder, skin: Skin): void {
  // The domed back with its turned rings.
  turned(b, [[-0.262, 0.04, C.brassDeep], [-0.25, 0.11, C.brass], [-0.22, 0.165, C.brass], [-0.185, 0.19, C.brass], [-0.17, 0.212, C.brassDeep],
    [-0.14, 0.212, C.brassDeep], [-0.13, 0.19, C.brass], [-0.09, 0.19, C.brass], [-0.08, 0.214, C.brass], [-0.058, 0.214, C.brass], [-0.052, 0.18, C.brassDeep]], skin, 24);
  lens(b, skin);
  for (const r of [0.182, 0.218]) torus(b, at(0.2), RIGHT, UP, r, r > 0.2 ? 0.013 : 0.011, C.brass, skin, 24);
  turned(b, [[0.188, 0.176, C.brassDeep], [0.19, 0.214, C.brass], [0.222, 0.21, C.brass], [0.226, 0.18, C.brassDeep]], skin, 24, 0, false);
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 6 + (i * Math.PI) / 3;
    rod(b, round(a, 0.212, -0.07), round(a, 0.215, 0.2), 0.0085, 0.0085, C.brass, skin, 8);
    ellipsoid(b, round(a, 0.217, 0.208), 0.013, 0.013, 0.013, C.brassDeep, skin, 8, 6);
  }
  // The chimney with its hat.
  const tall = (y: number, r: number, color: number): Ring => ({ p: at(-0.125, 0, y), rx: r, rz: r, color, skin });
  loft(b, [tall(0.18, 0.064, C.brass), tall(0.212, 0.05, C.brass), tall(0.222, 0.03, C.iron), tall(0.242, 0.03, C.iron), tall(0.246, 0.066, C.brass),
    tall(0.26, 0.052, C.brass), tall(0.278, 0.022, C.brass), tall(0.29, 0.014, C.brassDeep)], { segments: 18, capEnd: true, spacing: 1 });
  // The carrying handle: two feet and a bar with a leather grip.
  const bar = [at(-0.045, 0, 0.205), at(-0.02, 0, 0.264), at(0.035, 0, 0.286), at(0.14, 0, 0.283), at(0.18, 0, 0.26), at(0.2, 0, 0.215)];
  loft(b, bar.map((p) => ({ p, rx: 0.015, rz: 0.015, color: C.brass, skin })), { segments: 8, side: RIGHT, capStart: true, capEnd: true, spacing: 0.03 });
  rod(b, at(0.04, 0, 0.286), at(0.135, 0, 0.283), 0.023, 0.023, C.strap, skin, 10);
  // A maker's plate under the glass, riveted.
  for (const x of [-0.035, 0.035]) ellipsoid(b, at(-0.11, x, -0.188), 0.008, 0.008, 0.008, C.brassDeep, skin, 8, 6);
}

/** A fork that holds the lamp by two pins at its sides. */
function yoke(b: MeshBuilder, skin: Skin): void {
  const way = [at(-0.04, 0.228, 0), at(-0.05, 0.228, -0.13), at(-0.06, 0.15, -0.235), at(-0.065, 0, -0.262), at(-0.06, -0.15, -0.235), at(-0.05, -0.228, -0.13), at(-0.04, -0.228, 0)];
  loft(b, way.map((p) => ({ p, rx: 0.022, rz: 0.016, color: C.iron, skin, power: 3 })), { segments: 6, side: AHEAD, capStart: true, capEnd: true, spacing: 0.06 });
  for (const s of [1, -1]) {
    rod(b, at(-0.04, s * 0.19, 0), at(-0.04, s * 0.252, 0), 0.024, 0.024, C.iron, skin, 12);
    ellipsoid(b, at(-0.04, s * 0.256, 0), 0.02, 0.02, 0.02, C.brass, skin, 10, 7);
  }
}

/** One length of the iron arm: two flat bars with pins at their ends. */
function strut(b: MeshBuilder, from: Vector3, to: Vector3, skin: Skin): void {
  const along = to.clone().sub(from).normalize();
  const across = along.clone().cross(v(0, 0, 1)).normalize();
  for (const s of [1, -1]) {
    const off = across.clone().multiplyScalar(s * 0.026);
    loft(b, [from, to].map((p) => ({ p: p.clone().add(off), rx: 0.011, rz: 0.021, color: C.iron, skin, power: 3.5 })),
      { segments: 8, side: across, capStart: true, capEnd: true, spacing: 0.06 });
  }
  const mid = from.clone().lerp(to, 0.5);
  rod(b, mid.clone().addScaledVector(across, -0.03), mid.clone().addScaledVector(across, 0.03), 0.009, 0.009, C.brass, skin, 8);
}

function pin(b: MeshBuilder, p: Vector3, along: Vector3, skin: Skin): void {
  rod(b, p.clone().addScaledVector(along, -0.05), p.clone().addScaledVector(along, 0.05), 0.033, 0.033, C.iron, skin, 14);
  for (const s of [1, -1]) ellipsoid(b, p.clone().addScaledVector(along, s * 0.052), 0.016, 0.016, 0.016, C.brass, skin, 8, 6);
}

export interface LampBones {
  /** Turns the upper length of the iron arm, with the lamp, about its joint. */
  arm: number;
  /** Turns the lamp in its fork, about its middle. */
  lamp: number;
}

/**
 * The jointed arm over the right shoulder and the lamp on it. Both moving parts hang on extra bones of their own,
 * which no spring touches: they stand as built until something turns them.
 */
export function lamp(b: MeshBuilder, rig: Rig): LampBones {
  const [arm, held] = addChain(rig, B.spine3, [JOINT, LAMP]) as [number, number];
  const back = rigid(B.spine3);
  const armSkin = rigid(arm);
  const lampSkin = rigid(held);
  b.line = 1.3;
  strut(b, ROOT, JOINT, back);
  pin(b, ROOT, RIGHT, back);
  pin(b, JOINT, v(0.62, 0.78, 0).normalize(), armSkin);
  const foot = at(-0.065, 0, -0.272);
  strut(b, JOINT, foot, armSkin);
  pin(b, foot, RIGHT, lampSkin);
  yoke(b, lampSkin);
  housing(b, lampSkin);
  b.line = 1;
  return { arm, lamp: held };
}
