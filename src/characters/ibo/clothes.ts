import { clamp01, lerp, smoothstep } from '../../core/math';
import { legRings, torsoSkin } from '../body';
import { B, SIDES, sideSign } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import { circleOutline, clump, ellipsoid, extrude, loft, rod, torus, v } from '../shapes';
import type { Ring } from '../shapes';
import type { ChainSpec } from '../springs';
import type { Vector3 } from 'three';
import { trunkOut, trunkPoint } from './build';
import { IBO_COLOURS as C } from './colours';
import { ribbon, sheet } from '../sheet';
import { apronSkin, POCKET, skirt, skirtPoint } from './skirt';

const FRONT = -Math.PI / 2;
const BACK = Math.PI / 2;

/** The body itself, from the same surface the apron and straps lie on, so nothing comes through them. */
function tube(b: MeshBuilder, rig: Rig, from: number, to: number, color: number, rows: number): number[][] {
  const around = 32;
  const made = Array.from({ length: rows + 1 }, (_, j) => {
    const y = lerp(from, to, j / rows);
    const skin = torsoSkin(rig, y);
    return Array.from({ length: around }, (_, i) => b.vertex(trunkPoint(y, (Math.PI * 2 * i) / around, 0), color, skin));
  });
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < around; i++) {
      b.quad(made[j]![i]!, made[j]![(i + 1) % around]!, made[j + 1]![(i + 1) % around]!, made[j + 1]![i]!);
    }
  }
  return made;
}

/** Cream shirt over the whole trunk, a plum seat under it and the shirt's open collar. */
export function trunk(b: MeshBuilder, rig: Rig): void {
  const seat = tube(b, rig, 0.86, 1.11, C.plum, 6);
  const low = b.vertex(v(0, 0.85, -0.02), C.plum, rigid(B.hips));
  seat[0]!.forEach((a, i) => b.tri(low, seat[0]![(i + 1) % seat[0]!.length]!, a));
  const shirt = tube(b, rig, 1.11, 1.73, C.cream, 15);
  const top = b.vertex(v(0, 1.74, -0.028), C.cream, rigid(B.neck));
  const last = shirt[shirt.length - 1]!;
  last.forEach((a, i) => b.tri(top, a, last[(i + 1) % last.length]!));
  // Two collar points lying open and three buttons down to the bib.
  for (const s of [1, -1]) {
    const path = (t: number): Vector3 => trunkPoint(lerp(1.68, 1.58, t), FRONT + s * lerp(0.75, 0.42, t), 0.028 + 0.008 * Math.sin(Math.PI * t));
    ribbon(b, path, (t) => trunkOut(lerp(1.68, 1.58, t), FRONT + s * lerp(0.75, 0.42, t)), (t) => 0.036 * (1 - t * 0.9), 6,
      { skin: (p) => torsoSkin(rig, p.y), color: C.cream, lining: C.creamDeep, thickness: 0.009, stitched: true });
  }
  b.line = 0.7;
  for (const y of [1.625, 1.575, 1.525]) {
    const p = trunkPoint(y, FRONT, 0.006);
    ellipsoid(b, p, 0.012, 0.012, 0.008, C.wood, torsoSkin(rig, y), 10, 6);
  }
  b.line = 1;
}

export function apron(b: MeshBuilder, rig: Rig): ChainSpec[] {
  const skin = (p: Vector3): Skin => apronSkin(rig, p);
  const chains = skirt(b, rig);
  b.line = 1.2;
  sheet(b, {
    cols: 10, rows: 8, at: (s, t) => {
      const y = lerp(1.12, 1.5, t);
      return trunkPoint(y, FRONT + (s - 0.5) * 2 * lerp(0.86, 0.55, t), 0.034);
    },
    skin, color: C.moss, lining: C.mossDeep, thickness: 0.012, stitched: true,
  });
  // The deep pocket stands off the skirt and gapes at the top.
  sheet(b, {
    cols: 12, rows: POCKET.length - 1, at: (s, t) => skirtPoint(POCKET[Math.round(t * (POCKET.length - 1))]!, lerp(0.2, 0.8, s), 0.014 + 0.028 * t * Math.sin(Math.PI * s)),
    skin, color: C.moss, band: [C.moss, 0], lining: C.mossDeep, thickness: 0.012, stitched: true,
  });
  ribbon(b, (t) => skirtPoint(0.962, lerp(0.2, 0.8, t), 0.022 + 0.028 * Math.sin(Math.PI * t)), () => v(0, 0, 1), () => 0.018, 14,
    { skin, color: C.strap, lining: C.mossDeep, thickness: 0.01, stitched: true });
  // Waist seam of the bib.
  ribbon(b, (t) => trunkPoint(1.145, FRONT + lerp(-1.3, 1.3, t), 0.042), (t) => trunkOut(1.145, FRONT + lerp(-1.3, 1.3, t)), () => 0.024, 20,
    { cols: 2, skin, color: C.strap, lining: C.mossDeep, thickness: 0.012, stitched: true });
  b.line = 0.7;
  pocketThings(b, rig);
  b.line = 1;
  return chains;
}

/** Pruning shears, handles up, and a rolled seed packet tied with string. */
function pocketThings(b: MeshBuilder, rig: Rig): void {
  const skin = apronSkin(rig, v(0, 0.98, 0));
  const at = skirtPoint(0.95, 0.34, 0.022);
  const hinge = at.clone().add(v(0, 0.035, 0.008));
  for (const s of [1, -1]) {
    const bend = hinge.clone().add(v(0.042 * s, 0.05, 0.004));
    const end = hinge.clone().add(v(0.026 * s, 0.115, 0.002));
    rod(b, at.clone().add(v(-0.008 * s, -0.05, 0)), hinge, 0.012, 0.01, C.iron, skin, 8);
    rod(b, hinge, bend, 0.012, 0.015, C.wood, skin, 10);
    rod(b, bend, end, 0.015, 0.011, C.wood, skin, 10);
  }
  ellipsoid(b, hinge.clone().add(v(0, 0, 0.012)), 0.012, 0.012, 0.008, C.straw, skin, 10, 6);
  const low = skirtPoint(0.93, 0.66, 0.018);
  const high = low.clone().add(v(0.045, 0.15, 0.012));
  rod(b, low, high, 0.031, 0.031, C.paper, skin, 14);
  const mid = low.clone().lerp(high, 0.8);
  rod(b, mid, low.clone().lerp(high, 0.87), 0.033, 0.033, C.cord, skin, 14);
  torus(b, high, v(1, -0.3, 0).normalize(), v(0, 0, 1), 0.018, 0.005, C.wood, skin, 14);
}

/** Wide straps over the shoulders that cross on the back, the waistband, and the big knot with its two ends. */
export function straps(b: MeshBuilder, rig: Rig): ChainSpec[] {
  const skin = (p: Vector3): Skin => torsoSkin(rig, p.y);
  for (const s of [1, -1]) {
    // [height, angle from the middle of the front toward this side].
    const way: readonly (readonly [number, number])[] = [[1.48, 0.45], [1.58, 0.72], [1.66, 1.45], [1.6, 2.3], [1.46, 2.85], [1.3, 3.34], [1.16, 3.85]];
    const at = (t: number): [number, number] => {
      const k = Math.min(way.length - 2, Math.floor(t * (way.length - 1)));
      const f = t * (way.length - 1) - k;
      return [lerp(way[k]![0], way[k + 1]![0], f), FRONT + s * lerp(way[k]![1], way[k + 1]![1], f)];
    };
    ribbon(b, (t) => trunkPoint(...at(t), s > 0 ? 0.04 : 0.028), (t) => trunkOut(...at(t)), () => 0.043, 24,
      { cols: 2, skin, color: C.strap, lining: C.mossDeep, thickness: 0.012, stitched: true });
    const button = trunkPoint(1.47, FRONT + s * 0.45, 0.05);
    ellipsoid(b, button, 0.022, 0.022, 0.012, C.straw, skin(button), 12, 7);
  }
  ribbon(b, (t) => trunkPoint(1.14, lerp(-0.3, Math.PI + 0.3, t), 0.032), (t) => trunkOut(1.14, lerp(-0.3, Math.PI + 0.3, t)), () => 0.036, 20,
    { cols: 2, skin, color: C.strap, lining: C.mossDeep, thickness: 0.014, stitched: true });

  const knot = trunkPoint(1.14, BACK, 0.075);
  const hold = skin(knot);
  ellipsoid(b, knot, 0.062, 0.056, 0.046, C.strap, hold, 16, 10);
  torus(b, knot, v(0.8, 0.6, 0), v(0, 0, 1), 0.05, 0.02, C.moss, hold, 18);
  const chains: ChainSpec[] = [];
  for (const s of [1, -1]) {
    // A loop of the bow to the side, and a long end hanging.
    const loop = knot.clone().add(v(0.13 * s, 0.055, -0.005));
    clump(b, knot.clone(), loop.clone().add(v(0, 0.05, -0.012)), loop, 0.05, 0.02, C.moss, () => hold, v(0, 1, 0), 10, 10);
    clump(b, loop, loop.clone().add(v(-0.035 * s, -0.08, -0.012)), knot.clone(), 0.045, 0.018, C.strap, () => hold, v(0, 1, 0), 10, 10);
    const top = knot.clone().add(v(0.025 * s, -0.035, -0.012));
    const mid = top.clone().add(v(0.05 * s, -0.16, -0.015));
    const end = mid.clone().add(v(0.035 * s, -0.17, 0.008));
    const bones = addChain(rig, B.spine1, [top, mid]);
    const skinAt = (t: number): Skin => (t < 0.35 ? [bones[0]!, B.spine1, clamp01(1 - t / 0.35)] : [bones[0]!, bones[1]!, smoothstep(clamp01((t - 0.35) / 0.3))]);
    const path = (t: number): Vector3 => top.clone().lerp(mid, t).lerp(mid.clone().lerp(end, t), t);
    let t = 0;
    sheet(b, {
      cols: 3, rows: 12, color: C.strap, lining: C.mossDeep, thickness: 0.012, stitched: true, band: [C.straw, 0.09],
      at: (across, down) => {
        t = 1 - down;
        return path(t).add(v((across - 0.5) * -(0.055 + 0.04 * t), 0, 0));
      },
      skin: (p) => skinAt(clamp01((top.y - p.y) / (top.y - end.y))),
    });
    chains.push({ bones, end, stiffness: 0.11, damping: 0.86, gravity: 5, maxAngle: 0.9, keep: { side: -1, slack: 0.2 } });
  }
  return chains;
}

/** A square of other cloth sewn onto a trouser leg, bent round it. */
function patch(b: MeshBuilder, rig: Rig, side: 'L' | 'R', t: number, turn: number, radius: number, color: number): void {
  const [a, z] = [rig.restPos[side === 'L' ? B.thighL : B.thighR]!, rig.restPos[side === 'L' ? B.footL : B.footR]!];
  const knee = rig.restPos[side === 'L' ? B.shinL : B.shinR]!;
  const centre = t <= 1 ? a.clone().lerp(knee, t) : knee.clone().lerp(z, t - 1);
  const skin: Skin = t < 1 ? rigid(side === 'L' ? B.thighL : B.thighR) : rigid(side === 'L' ? B.shinL : B.shinR);
  sheet(b, {
    cols: 7, rows: 5, color, lining: color, thickness: 0.006, stitched: true, skin: () => skin,
    at: (s, up) => {
      const angle = turn + (s - 0.5) * (0.12 / radius) + (up - 0.5) * 0.12;
      return v(centre.x + Math.sin(angle) * radius, centre.y + (up - 0.5) * 0.12, centre.z + Math.cos(angle) * radius);
    },
  });
}

/** Plum trousers with rolled hems and two patches. */
export function legs(b: MeshBuilder, rig: Rig): void {
  for (const side of SIDES) {
    const s = sideSign(side);
    const x = v(s, 0, 0);
    loft(b, legRings(rig, side, [[-0.03, 0.09, C.plum], [0.2, 0.135, C.plum], [0.55, 0.122, C.plum], [0.86, 0.1, C.plum], [0.96, 0.108, C.plum, 0.035, 1],
      [1.04, 0.098, C.plum], [1.3, 0.108, C.plum], [1.55, 0.092, C.plum, 0.025, 4], [1.72, 0.09, C.plum, 0.045, 2], [1.8, 0.084, C.plum]]),
    { segments: 18, side: x, capStart: true });
    loft(b, legRings(rig, side, [[1.74, 0.092, C.plumDeep], [1.77, 0.108, C.plumDeep], [1.83, 0.097, C.plumDeep], [1.86, 0.106, C.plumDeep], [1.89, 0.085, C.plumDeep]]),
      { segments: 18, side: x, capStart: true, capEnd: true, stitched: true });
    foot(b, rig, side);
  }
  patch(b, rig, 'L', 0.6, Math.PI - 0.25, 0.127, C.patch);
  patch(b, rig, 'R', 1.45, -1.1, 0.108, C.patchTwo);
}

/** A broad bare foot with five toes. */
function foot(b: MeshBuilder, rig: Rig, side: 'L' | 'R'): void {
  const s = sideSign(side);
  const bone = side === 'L' ? B.footL : B.footR;
  const toe = side === 'L' ? B.toeL : B.toeR;
  const x = rig.restPos[bone]!.x;
  loft(b, legRings(rig, side, [[1.84, 0.066, C.skin], [1.95, 0.063, C.skin], [2.02, 0.058, C.skin]]), { segments: 16, side: v(s, 0, 0) });
  b.line = 1.3;
  const ring = (z: number, y: number, rx: number, rz: number, hold: number, dx = 0): Ring =>
    ({ p: v(x + dx * s, y, z), rx, rz, color: C.skin, skin: rigid(hold), power: 2.6 });
  loft(b, [ring(-0.1, 0.055, 0.045, 0.042, bone), ring(-0.06, 0.062, 0.068, 0.058, bone), ring(0.02, 0.056, 0.078, 0.05, bone),
    ring(0.085, 0.038, 0.092, 0.036, bone, 0.006), ring(0.13, 0.03, 0.094, 0.028, toe, 0.008)], { segments: 14, capStart: true, capEnd: true });
  b.line = 0.7;
  // Big toe inward, the rest each smaller and further back.
  [[-0.052, 0.03, 0.2], [-0.012, 0.022, 0.19], [0.022, 0.019, 0.178], [0.052, 0.017, 0.165], [0.078, 0.015, 0.15]].forEach(([dx, r, tip]) => {
    loft(b, [ring(0.11, r! + 0.002, r!, r! * 0.9, toe, dx!), ring(tip! - 0.012, r!, r! * 1.04, r!, toe, dx! * 1.06), ring(tip! + 0.006, r! * 0.85, r! * 0.6, r! * 0.6, toe, dx! * 1.07)],
      { segments: 8, capEnd: true, spacing: 1 });
    extrude(b, circleOutline(r! * 0.5, 6), v(x + dx! * s * 1.06, r! * 1.95, tip! - 0.012), v(1, 0, 0), v(0, 0.25, -1).normalize(), 0.004, C.nail, rigid(toe));
  });
  b.line = 1;
}
