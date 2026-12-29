/** Their hair: a dark cloud beneath, the broad curls in their layers, ringlets and small hooks at the outline, and two tuning forks. */
import { Vector3 } from 'three';
import { smoothstep } from '../../core/math';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import { loft, v } from '../shapes';
import type { ChainSpec } from '../springs';
import { C } from './build';
import { cloudLight, hookRings, lock, ringletRings } from './hairCurls';
import type { Hook, Ringlet } from './hairCurls';
import { BROW_CURLS, curlRings, CURLS, rootRings, ROOTS, under } from './hairShape';
import { place } from './headShape';

const BONE = rigid(B.head);

/** The free ringlets: behind each ear and at the nape. Each group hangs from a spring bone. */
const GROUPS: readonly { ringlets: readonly Ringlet[]; spec: Omit<ChainSpec, 'bones' | 'end'> }[] = [
  {
    ringlets: [
      { path: [v(0.4, 0.28, -0.24), v(0.47, 0.12, -0.23), v(0.42, -0.06, -0.2)], radius: 0.05, turns: 3, start: 0.6, turn: 1 },
      { path: [v(0.3, 0.18, -0.36), v(0.35, 0.03, -0.37), v(0.31, -0.13, -0.33)], radius: 0.052, turns: 2.8, start: 2.4, turn: -1 },
    ],
    spec: { stiffness: 0.2, damping: 0.85, gravity: 4, maxAngle: 0.25, keep: { side: 1, slack: 0.05 } },
  },
  {
    ringlets: [
      { path: [v(-0.41, 0.3, -0.24), v(-0.48, 0.16, -0.23), v(-0.43, -0.01, -0.2)], radius: 0.05, turns: 2.8, start: 3.4, turn: -1 },
      { path: [v(-0.3, 0.18, -0.36), v(-0.35, 0.03, -0.37), v(-0.3, -0.11, -0.33)], radius: 0.052, turns: 2.7, start: 1.2, turn: 1 },
    ],
    spec: { stiffness: 0.2, damping: 0.85, gravity: 4, maxAngle: 0.25, keep: { side: 1, slack: 0.05 } },
  },
  {
    ringlets: [
      { path: [v(0.13, 0.12, -0.46), v(0.15, -0.02, -0.47), v(0.13, -0.15, -0.43)], radius: 0.052, turns: 2.5, start: 0, turn: 1 },
      { path: [v(-0.12, 0.13, -0.46), v(-0.13, 0, -0.48), v(-0.1, -0.12, -0.44)], radius: 0.055, turns: 2.4, start: 2, turn: -1 },
    ],
    spec: { stiffness: 0.24, damping: 0.85, gravity: 4, maxAngle: 0.2 },
  },
];

const HOOKS: readonly Hook[] = [
  { deg: 86, h: 0.95, radius: 0.06, turn: 1, round: 0.8 },
  { deg: -90, h: 0.9, radius: 0.065, turn: 1, round: 0.8 },
  { deg: 95, h: 0.56, radius: 0.055, turn: -1, round: 0.75 },
  { deg: -96, h: 0.55, radius: 0.05, turn: 1, round: 0.8 },
  { deg: -60, h: 1.16, radius: 0.055, turn: -1, round: 0.8 },
  { deg: 20, h: 1.2, radius: 0.05, turn: -1, round: 0.75 },
];

/** The dark hair all the curls lie on, so that no gap shows skin. */
function cloud(b: MeshBuilder): void {
  const [round, steps] = [32, 6];
  b.line = 0.4;
  b.shaped(cloudLight(0.9), () => {
    const vertex = (p: Vector3): number => b.vertex(place(p.x, p.y, p.z), C.hair, BONE, 0, { paint: 0.2 });
    const rows = Array.from({ length: steps }, (_, j) => Array.from({ length: round }, (_, i) => vertex(under(-180 + (360 * i) / round, j / steps))));
    const [top, inside] = [vertex(under(0, 1)), vertex(v(0, 0.5, -0.05))];
    for (let i = 0; i < round; i++) {
      const next = (i + 1) % round;
      for (let j = 0; j + 1 < steps; j++) b.quad(rows[j]![i]!, rows[j]![next]!, rows[j + 1]![next]!, rows[j + 1]![i]!);
      b.tri(top, rows[steps - 1]![i]!, rows[steps - 1]![next]!);
      b.tri(inside, rows[0]![next]!, rows[0]![i]!);
    }
  });
  b.line = 1;
}

/** A tuning fork, its stem in the hair at `foot`, its two tines up along `way`; `flat` is the way its broad side looks. Metres. */
function fork(b: MeshBuilder, foot: Vector3, way: Vector3, flat: Vector3): void {
  const aside = new Vector3().crossVectors(way, flat).normalize();
  const face = new Vector3().crossVectors(aside, way).normalize();
  const at = (across: number, up: number): Vector3 => foot.clone().addScaledVector(aside, across).addScaledVector(way, up);
  const ring = (p: Vector3, r: number) => ({ p, rx: r, rz: r, color: C.brass, skin: BONE });
  const wide = 0.0095;
  const bend = [-90, -60, -25, 0, 25, 60, 90].map((deg) => {
    const a = (deg * Math.PI) / 180;
    return at(Math.sin(a) * wide, 0.036 - Math.cos(a) * wide);
  });
  b.line = 0.5;
  loft(b, [at(-wide, 0.076), ...bend, at(wide, 0.076)].map((p) => ring(p, 0.0036)), { segments: 6, side: face, spacing: 1, capStart: true, capEnd: true });
  loft(b, [ring(at(0, 0), 0.0034), ring(at(0, 0.0275), 0.0042)], { segments: 6, side: face, spacing: 1, capStart: true, capEnd: true });
  b.line = 1;
}

export function hair(b: MeshBuilder, rig: Rig): ChainSpec[] {
  cloud(b);
  let number = 1;
  for (const root of ROOTS) lock(b, rootRings(root), { number: number++, outer: 4, thick: 0.6, line: 0.5 }, () => BONE);
  for (const c of CURLS) {
    // The lowest layer shows little of itself, and takes no light.
    const low = (c.lift ?? 0) < -0.04;
    lock(b, curlRings(c, low ? 14 : c.wave ? 13 : 19), { number, outer: low ? 4 : 5, thick: 0.9, line: 0.85, shaded: 0.08, shine: low ? 0 : 0.46 + 0.04 * (number % 3) }, () => BONE);
    number++;
  }
  for (const c of BROW_CURLS) lock(b, curlRings(c, 12), { number: number++, outer: 4, thick: 0.8, line: 0.6 }, () => BONE);
  const small = { outer: 2, thick: 0.45, line: 0.6 } as const;
  for (const hook of HOOKS) lock(b, hookRings(hook), { ...small, number: number++ }, () => BONE);
  const chains = GROUPS.map(({ ringlets, spec }): ChainSpec => {
    const middle = (k: 0 | 2): Vector3 => ringlets.reduce((sum, { path }) => sum.add(path[k]), v(0, 0, 0)).divideScalar(ringlets.length);
    const [root, end] = [middle(0), middle(2)].map((p) => place(p.x, p.y, p.z)) as [Vector3, Vector3];
    const bones = addChain(rig, B.head, [root]);
    const skinAt = (t: number): Skin => [B.head, bones[0]!, smoothstep(t * 2)];
    for (const ringlet of ringlets) lock(b, ringletRings(ringlet), { number: number++, outer: 4, thick: 0.95, line: 0.6, shaded: 0.1 }, skinAt);
    return { ...spec, bones, end };
  });
  const root = place(0.4, 1.1, -0.04);
  fork(b, root, v(0.86, 0.5, 0.12).normalize(), v(-0.1, 0, 1));
  fork(b, root.clone().add(v(-0.026, 0.022, 0.012)), v(0.5, 0.86, 0.1).normalize(), v(0.25, 0, 1));
  return chains;
}

