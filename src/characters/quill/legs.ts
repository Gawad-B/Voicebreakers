import { clamp01, lerp } from '../../core/math';
import { legRings, torsoSkin } from '../body';
import { B, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import { clump, ellipsoid, loft, v } from '../shapes';
import type { Ring } from '../shapes';
import type { ChainSpec } from '../springs';
import { trunkPoint } from './build';
import { QUILL_COLOURS as C } from './colours';

/** Soft pleats that fall from the waist, deepest just under the sash. */
const pleat = (a: number, up: number): number => 0.006 + 0.006 * up * Math.max(0, Math.cos(a * 7)) ** 3;

/** The white seat of the trousers, under the sash. */
function seat(b: MeshBuilder, rig: Rig): void {
  const around = 42;
  const rows = Array.from({ length: 7 }, (_, j) => {
    const y = lerp(0.855, 0.97, j / 6);
    return Array.from({ length: around }, (_, i) => b.vertex(trunkPoint(y, (Math.PI * 2 * i) / around, pleat((Math.PI * 2 * i) / around, j / 6)), C.white, torsoSkin(rig, y)));
  });
  for (let j = 0; j < rows.length - 1; j++) {
    for (let i = 0; i < around; i++) b.quad(rows[j]![i]!, rows[j]![(i + 1) % around]!, rows[j + 1]![(i + 1) % around]!, rows[j + 1]![i]!);
  }
  const low = b.vertex(v(0, 0.84, 0), C.white, rigid(B.hips));
  rows[0]!.forEach((a, i) => b.tri(low, rows[0]![(i + 1) % around]!, a));
}

/** White trousers that billow over the knee, gathered into a dark tie, with a short flounce below it. */
function billow(b: MeshBuilder, rig: Rig, side: Side): ChainSpec {
  const s = sideSign(side);
  const x = v(s, 0, 0);
  const rings = legRings(rig, side, [[-0.02, 0.07, C.white], [0.14, 0.092, C.white, 0.04, 0.5], [0.34, 0.104, C.white, 0.08, 1.2],
    [0.55, 0.122, C.white, 0.09, 1.9], [0.72, 0.136, C.white, 0.09, 2.5], [0.84, 0.118, C.white, 0.14, 3.1], [0.93, 0.056, C.white, 0.16, 3.6]]);
  // The fullness hangs to the outside and a little back.
  for (const r of rings) {
    const full = Math.sin(Math.PI * clamp01((0.9 - r.p.y) / 0.43));
    r.p.x += s * 0.024 * full;
    r.p.z -= 0.01 * full;
  }
  loft(b, rings, { segments: 20, side: x, capStart: true, spacing: 0.05, thin: [0.1, 0.35] });
  b.line = 1.3;
  loft(b, legRings(rig, side, [[0.9, 0.05, C.tie], [0.925, 0.066, C.tie], [0.975, 0.065, C.tie], [0.995, 0.05, C.tie]]),
    { segments: 20, side: x, capStart: true, capEnd: true, stitched: true });
  b.line = 1;
  loft(b, legRings(rig, side, [[0.97, 0.052, C.white], [1.04, 0.064, C.white, 0.1, 1], [1.12, 0.077, C.white, 0.16, 2], [1.135, 0.06, C.white, 0.16, 2]]),
    { segments: 20, side: x, capStart: true, capEnd: true, spacing: 0.04, thin: [0.2, 0.6] });

  const knee = rig.restPos[side === 'L' ? B.shinL : B.shinR]!;
  const shin = rigid(side === 'L' ? B.shinL : B.shinR);
  const knot = v(knee.x + s * 0.068, knee.y + 0.022, knee.z - 0.012);
  ellipsoid(b, knot, 0.017, 0.019, 0.019, C.tie, shin, 10, 7);
  const mid = v(knot.x + s * 0.03, knot.y - 0.06, knot.z - 0.02);
  const end = v(mid.x + s * 0.012, mid.y - 0.075, mid.z - 0.012);
  const bones = addChain(rig, side === 'L' ? B.shinL : B.shinR, [knot, mid]);
  for (const [dz, short] of [[0, 1], [-0.024, 0.78]] as const) {
    const tip = knot.clone().lerp(end, short).add(v(0, 0, dz));
    clump(b, knot, mid.clone().add(v(s * 0.008, 0, dz * 0.5)), tip, 0.015, 0.005, C.tie, (t) => [bones[0]!, bones[1]!, clamp01((t - 0.35) * 2.5)], v(0, 0, 1), 6, 8);
  }
  return { bones, end, stiffness: 0.08, damping: 0.89, gravity: 4, maxAngle: 0.9 };
}

/** Cloth strips wound round the shin, over a darker under-layer. */
function wraps(b: MeshBuilder, rig: Rig, side: Side): void {
  const x = v(sideSign(side), 0, 0);
  loft(b, legRings(rig, side, [[1.06, 0.041, C.wrapDeep], [1.25, 0.049, C.wrapDeep, 0, 0, -0.008], [1.45, 0.043, C.wrapDeep, 0, 0, -0.005],
    [1.7, 0.033, C.wrapDeep], [1.9, 0.029, C.wrapDeep], [2.0, 0.031, C.wrapDeep]]), { segments: 18, side: x });
  const radius = (t: number): number => (t < 1.25 ? lerp(0.043, 0.05, (t - 1.1) / 0.15) : t < 1.45 ? lerp(0.05, 0.044, (t - 1.25) / 0.2)
    : t < 1.7 ? lerp(0.044, 0.034, (t - 1.45) / 0.25) : lerp(0.034, 0.031, (t - 1.7) / 0.25));
  for (let i = 0; i < 10; i++) {
    const t = 1.12 + i * 0.082;
    const forward = t < 1.6 ? -0.007 : -0.002;
    // Each turn overlaps the one below and leans the other way from its neighbour.
    const rings = legRings(rig, side, [[t, radius(t) - 0.001, C.wrap, 0, 0, forward], [t + 0.012, radius(t) + 0.0035, C.wrap, 0, 0, forward],
      [t + 0.07, radius(t + 0.07) + 0.002, C.wrap, 0, 0, forward], [t + 0.08, radius(t + 0.08) - 0.002, C.wrap, 0, 0, forward]]);
    const lean = (i % 2 ? 1 : -1) * 0.016;
    rings.forEach((r, k) => { r.p.y += (k < 2 ? lean : -lean) * 0.3; });
    loft(b, rings, { segments: 14, side: x, spacing: 1 });
  }
  loft(b, legRings(rig, side, [[1.9, 0.033, C.tie], [1.92, 0.037, C.tie], [1.95, 0.033, C.tie]]), { segments: 16, side: x, spacing: 1 });
}

/** A flat cloth shoe with a plain round toe on a pale stitched sole. */
function shoe(b: MeshBuilder, rig: Rig, side: Side): void {
  b.line = 1.3;
  const foot = side === 'L' ? B.footL : B.footR;
  const toe = side === 'L' ? B.toeL : B.toeR;
  const x = rig.restPos[foot]!.x;
  const ring = (z: number, y: number, rx: number, rz: number, color: number, bone: number, power = 2.4): Ring =>
    ({ p: v(x, y, z), rx, rz, color, skin: rigid(bone), power });
  loft(b, [ring(-0.066, 0.046, 0.025, 0.028, C.shoe, foot), ring(-0.045, 0.052, 0.04, 0.038, C.shoe, foot), ring(0.01, 0.047, 0.042, 0.033, C.shoe, foot),
    ring(0.07, 0.035, 0.045, 0.023, C.shoe, foot), ring(0.115, 0.032, 0.043, 0.022, C.shoe, toe), ring(0.14, 0.028, 0.031, 0.017, C.shoe, toe),
    ring(0.15, 0.025, 0.012, 0.008, C.shoe, toe)], { segments: 18, capStart: true, capEnd: true, stitched: true, spacing: 0.02 });
  loft(b, [ring(-0.072, 0.012, 0.022, 0.011, C.sole, foot, 3), ring(-0.05, 0.012, 0.045, 0.012, C.sole, foot, 3), ring(0.07, 0.012, 0.05, 0.012, C.sole, foot, 3),
    ring(0.13, 0.012, 0.044, 0.012, C.sole, toe, 3), ring(0.155, 0.013, 0.018, 0.009, C.sole, toe, 3)],
  { segments: 18, capStart: true, capEnd: true, stitched: true });
  // The ankle opening, bound, and a strap across the instep with a brass stud.
  loft(b, legRings(rig, side, [[1.93, 0.031, C.shoe], [1.99, 0.035, C.shoe], [2.02, 0.036, C.shoe]]), { segments: 16, side: v(sideSign(side), 0, 0) });
  const strap: Ring[] = Array.from({ length: 9 }, (_, i) => {
    const a = lerp(-0.15, Math.PI + 0.15, i / 8);
    return { p: v(x + Math.cos(a) * 0.043, 0.042 + Math.sin(a) * 0.036, 0.025), rx: 0.004, rz: 0.01, color: C.tie, skin: rigid(foot) };
  });
  loft(b, strap, { segments: 8, side: v(0, 0, 1), capStart: true, capEnd: true, spacing: 1 });
  b.line = 0.65;
  ellipsoid(b, v(x + sideSign(side) * 0.042, 0.052, 0.025), 0.007, 0.007, 0.007, C.brass, rigid(foot), 8, 6);
  b.line = 1;
}

export function legs(b: MeshBuilder, rig: Rig): ChainSpec[] {
  seat(b, rig);
  return SIDES.map((side) => {
    const ties = billow(b, rig, side);
    wraps(b, rig, side);
    shoe(b, rig, side);
    return ties;
  });
}
