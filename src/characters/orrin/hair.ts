/** Their hair: close rows of braids drawn back over dark skin, two loose ones before the right ear, the iron ring and the bundle that hangs from it. */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import { torus, v } from '../shapes';
import type { ChainSpec } from '../springs';
import { C, HEAD } from './build';
import { brush, plait } from './hairBraids';
import { hairline, MIDDLE, NAPE, rows } from './hairShape';
import type { Row } from './hairShape';
import { place, skull } from './headShape';

const S = HEAD.height;
const BONE = rigid(B.head);
const metres = (p: Vector3): Vector3 => place(p.x, p.y, p.z);
const CENTRE = metres(MIDDLE);
const RING = metres(NAPE);
/** The way the bundle runs through the ring, and across that, away from the neck. */
const DOWN = v(0, -0.8, -0.6);
const BACK = v(0, 0.6, -0.8);

/** The light sees the hair as one round mass, and little of each strand. */
const mass = (at: Vector3, out: Vector3): number => {
  out.copy(at).sub(CENTRE);
  if (out.y < 0) out.y *= 0.4;
  out.normalize();
  return 0.72;
};

/** The dark skin between the rows, from the hairline up; it is all in shade, so that the partings stay fine dark lines. */
function scalp(b: MeshBuilder, all: readonly Row[]): void {
  const [round, steps] = [36, 4];
  b.line = 0.3;
  // As skin of the face it takes no shadow from the braids over it, and no cool rim.
  b.face = true;
  const made = Array.from({ length: steps }, (_, j) => Array.from({ length: round }, (_, i) => {
    const deg = -180 + (360 * i) / round;
    const t = j / (steps - 1);
    const p = skull(lerp(hairline(deg) + 0.002, 0.975, t), (deg * Math.PI) / 180, lerp(0.003, 0.034, smoothstep(t)));
    return b.vertex(metres(p), C.parting, BONE, 0, { paint: 0.2 });
  }));
  for (let j = 0; j + 1 < steps; j++) {
    for (let i = 0; i < round; i++) b.quad(made[j]![i]!, made[j]![(i + 1) % round]!, made[j + 1]![(i + 1) % round]!, made[j + 1]![i]!);
  }
  const crown = b.vertex(place(0, 1.034, -0.03), C.parting, BONE, 0, { paint: 0.2 });
  for (let i = 0; i < round; i++) b.tri(crown, made[steps - 1]![i]!, made[steps - 1]![(i + 1) % round]!);
  // Under the braids it rises with them, or one would look in below their edges.
  const under = all.map(({ path }) => path.filter((_, i) => i % 2 === 0).map((at) => {
    const p = at.clone().sub(MIDDLE);
    return b.vertex(metres(p.setLength(p.length() - 0.014).add(MIDDLE)), C.parting, BONE, 0, { paint: 0.2 });
  }));
  for (let k = 0; k + 1 < under.length; k++) {
    for (let i = 0; i + 1 < under[k]!.length; i++) b.quad(under[k]![i]!, under[k + 1]![i]!, under[k + 1]![i + 1]!, under[k]![i + 1]!);
  }
  b.face = false;
}

/** One row on the head, from a narrow root at the hairline to the ring. */
function row(b: MeshBuilder, { path, half }: Row): void {
  const points = path.map(metres);
  const length = points.reduce((sum, p, i) => (i ? sum + p.distanceTo(points[i - 1]!) : 0), 0);
  const last = half.length - 1;
  const wide = (t: number): number => {
    const i = Math.min(last - 1, Math.floor(t * last));
    return S * lerp(half[i]!, half[i + 1]!, t * last - i) * lerp(0.7, 1, smoothstep(clamp01(t / 0.06)));
  };
  plait(b, {
    path: points, out: (_, at) => at.clone().sub(CENTRE).normalize(), half: wide, high: (t) => wide(t) * 0.35, skin: () => BONE,
    weaves: Math.round(length / 0.0211), shine: 0.36,
  });
}

/** The two thin ones before the right ear: where they leave the hair, how they fall, and half their width in metres. */
const LOOSE: readonly { path: readonly Vector3[]; half: number }[] = [
  { path: [v(-0.316, 0.575, 0.07), v(-0.345, 0.5, 0.062), v(-0.35, 0.38, 0.05), v(-0.334, 0.24, 0.036), v(-0.318, 0.12, 0.04), v(-0.312, 0.02, 0.052)], half: 0.0052 },
  { path: [v(-0.322, 0.535, 0.01), v(-0.352, 0.46, 0.008), v(-0.358, 0.36, 0), v(-0.345, 0.25, -0.012), v(-0.334, 0.15, -0.014)], half: 0.0047 },
];

function loose(b: MeshBuilder): void {
  for (const { path, half } of LOOSE) {
    const points = path.map(metres);
    const end = points[points.length - 1]!;
    const length = points.reduce((sum, p, i) => (i ? sum + p.distanceTo(points[i - 1]!) : 0), 0);
    const wide = (t: number): number => half * lerp(0.75, 1, smoothstep(clamp01(t / 0.15))) * lerp(1, 0.72, t);
    plait(b, { path: points, out: () => v(-0.75, 0, 0.66), half: wide, high: (t) => wide(t) * 0.8, skin: () => BONE, weaves: Math.round(length / (half * 2.4)), free: true });
    torus(b, end.clone().add(v(0, 0.003, 0)), v(1, 0, 0), v(0, 0, 1), half * 0.75, 0.0014, C.iron, BONE, 8);
    brush(b, end.clone().add(v(0, 0.002, 0)), end.clone().add(v(0.002, -0.02, 0.001)), half * 0.8, BONE);
  }
}

/** The three chains the bundle swings on, from their right to their left: how far aside. */
const CHAINS = [-0.045, 0, 0.045] as const;

interface Hanging {
  /** How far aside it hangs, the height of its end, which layer (0 outer, 1 beneath), half its width; and whether it has an iron band. */
  x: number; end: number; layer: 0 | 1; half: number; band?: boolean;
}
const BUNDLE: readonly Hanging[] = [
  { x: -0.066, end: 1.262, layer: 0, half: 0.0082 }, { x: -0.041, end: 1.196, layer: 0, half: 0.0092, band: true }, { x: -0.014, end: 1.222, layer: 0, half: 0.0095 },
  { x: 0.013, end: 1.168, layer: 0, half: 0.0095, band: true }, { x: 0.041, end: 1.214, layer: 0, half: 0.009 }, { x: 0.067, end: 1.25, layer: 0, half: 0.0082, band: true },
  { x: -0.056, end: 1.216, layer: 1, half: 0.0084 }, { x: -0.028, end: 1.17, layer: 1, half: 0.0088 }, { x: 0, end: 1.19, layer: 1, half: 0.0088 },
  { x: 0.028, end: 1.182, layer: 1, half: 0.0088 }, { x: 0.055, end: 1.2, layer: 1, half: 0.0084 },
];

/** The middle line of a hanging braid: out of the ring, over the collar and down the back of the cape. */
function fall({ x, end, layer }: Hanging): Vector3[] {
  const back = layer === 0 ? 0.013 : 0;
  const out = (y: number): number => -0.176 - back - 0.004 * clamp01((1.34 - y) / 0.1) + 0.12 * x * x / 0.07;
  return [
    RING.clone().addScaledVector(DOWN, -0.006).addScaledVector(BACK, layer === 0 ? 0.009 : -0.006).add(v(x * 0.27, 0, 0)),
    RING.clone().addScaledVector(DOWN, 0.03).addScaledVector(BACK, layer === 0 ? 0.014 : -0.003).add(v(x * 0.45, 0, 0)),
    v(x * 0.8, 1.445, -0.15 - back), v(x, 1.375, out(1.375)), v(x * 1.08, lerp(1.375, end, 0.5), out(1.3)), v(x * 1.06, end, out(end)),
  ];
}

function bundle(b: MeshBuilder, rig: Rig): ChainSpec[] {
  const chains = CHAINS.map((x): ChainSpec => {
    const [, , top, , , end] = fall({ x, end: 1.19, layer: 0, half: 0 }) as [Vector3, Vector3, Vector3, Vector3, Vector3, Vector3];
    // On the chest's bone, so that they lie on the cape whichever way the head is turned.
    const bones = addChain(rig, B.spine3, [top, v(x, 1.325, end.z)]);
    return { bones, end, stiffness: x === 0 ? 0.085 : 0.07, damping: 0.9, gravity: 3, maxAngle: 0.7, keep: { side: -1, slack: 0.06 } };
  });
  for (const braid of BUNDLE) {
    const { x, end, layer, half, band } = braid;
    const [upper, lower] = chains[x < -0.03 ? 0 : x > 0.03 ? 2 : 1]!.bones as [number, number];
    const path = fall(braid);
    const skinAt = (y: number): Skin => y > 1.4 ? [B.head, upper, smoothstep(clamp01((RING.y - 0.008 - y) / 0.13))]
      : [upper, lower, smoothstep(clamp01((1.36 - y) / 0.075))];
    const tip = path[path.length - 1]!;
    const wide = (t: number): number => half * lerp(0.72, 1, smoothstep(clamp01((t - 0.05) / 0.3))) * lerp(1, 0.62, smoothstep(clamp01((t - 0.55) / 0.45)));
    const top = path[0]!.y;
    plait(b, {
      path, out: () => v(0, 0.25, -1).normalize(), half: wide, high: (t) => wide(t) * 0.72, skin: (t) => skinAt(lerp(top, end, t)),
      weaves: Math.round((top - end) / (half * 2.6)), free: true, line: (t) => lerp(0.08, 0.42, smoothstep(clamp01((t - 0.2) / 0.2))), deep: layer === 1, shine: layer === 0 ? 0.42 : undefined,
    });
    const last = rigid(lower);
    if (band) torus(b, tip.clone().add(v(0, 0.012, 0)), v(1, 0, 0), v(0, 0, 1), half * 0.72, 0.0021, C.iron, last, 8);
    brush(b, tip.clone().add(v(0, 0.004, 0)), tip.clone().add(v(x * 0.05, -0.03, 0)), half * 0.68, last, layer === 1);
  }
  return chains;
}

export function hair(b: MeshBuilder, rig: Rig): ChainSpec[] {
  const all = rows();
  scalp(b, all);
  b.line = 0.32;
  b.shaped(mass, () => all.forEach((one) => row(b, one)));
  b.line = 0.42;
  loose(b);
  // The ring, and a thinner one of darker iron under it.
  b.line = 0.6;
  torus(b, RING, v(1, 0, 0), BACK, 0.0275, 0.0062, C.iron, BONE, 18);
  b.line = 0.42;
  const chains = bundle(b, rig);
  b.line = 1;
  return chains;
}
