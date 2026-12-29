import { legRings, torsoRings } from '../body';
import type { LimbSection } from '../body';
import { B, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import { loft, rod, v } from '../shapes';
import type { Ring } from '../shapes';
import { ODALYS_COLOURS as C } from './colours';

/** The stocking's shape: [distance along the leg, radius, how far forward]. A solid calf and a fine ankle. */
const CALF: readonly (readonly [number, number, number])[] = [
  [1.02, 0.062, 0], [1.14, 0.067, -0.008], [1.3, 0.081, -0.016], [1.46, 0.072, -0.01], [1.68, 0.048, -0.002], [1.84, 0.04, 0], [2.0, 0.043, 0],
];

function at(t: number, k: 1 | 2): number {
  const i = Math.max(1, CALF.findIndex((s) => s[0] >= t));
  const [from, to] = [CALF[i - 1]!, CALF[i]!];
  return from[k] + ((to[k] - from[k]) * (t - from[0])) / (to[0] - from[0]);
}

/** One stocking is plain dull ochre, the other ringed in bottle green and cream. */
function stocking(b: MeshBuilder, rig: Rig, side: Side): void {
  const sections: LimbSection[] = [];
  if (side === 'L') {
    for (const [t, r, forward] of CALF) sections.push([t, r, C.ochre, 0, 0, forward]);
  } else {
    const stripe = 0.098;
    for (let t = 1.02, i = 0; t < 1.99; t += stripe, i++) {
      const color = i % 2 ? C.cream : C.velvet;
      for (const u of [t, t + stripe - 0.01]) sections.push([Math.min(2, u), at(Math.min(2, u), 1), color, 0, 0, at(Math.min(2, u), 2)]);
    }
  }
  loft(b, legRings(rig, side, sections), { segments: 14, side: v(sideSign(side), 0, 0), capStart: true, spacing: side === 'L' ? 0.05 : 1 });
}

/** Full breeches to under the knee, closed by a band with a brass buckle on the outer side. */
function breeches(b: MeshBuilder, rig: Rig, side: Side): void {
  const s = sideSign(side);
  const x = v(s, 0, 0);
  loft(b, legRings(rig, side, [[-0.08, 0.09, C.plum], [0.1, 0.118, C.plum], [0.35, 0.113, C.plum], [0.6, 0.096, C.plum], [0.82, 0.084, C.plum, 0.05, 1],
    [0.96, 0.083, C.plum, 0.08, 3.4], [1.07, 0.074, C.plum]]), { segments: 14, side: x, capStart: true, stitched: true, spacing: 0.052 });
  loft(b, legRings(rig, side, [[1.05, 0.068, C.plumDeep], [1.07, 0.078, C.plumDeep], [1.14, 0.077, C.plumDeep], [1.16, 0.066, C.plumDeep]]),
    { segments: 14, side: x, capStart: true, capEnd: true, stitched: true });
  const knee = rig.restPos[side === 'L' ? B.shinL : B.shinR]!;
  const centre = v(knee.x + 0.083 * s, knee.y - 0.042, knee.z - 0.004);
  const corner = (y: number, z: number) => v(centre.x, centre.y + y, centre.z + z);
  const square = [corner(-0.022, -0.019), corner(0.022, -0.019), corner(0.022, 0.019), corner(-0.022, 0.019)];
  const skin = rigid(side === 'L' ? B.shinL : B.shinR);
  square.forEach((p, i) => rod(b, p, square[(i + 1) % 4]!, 0.0048, 0.0048, C.brass, skin, 6));
}

/** Black shoes with a raised heel, a tongue and a big square brass buckle. */
function shoe(b: MeshBuilder, rig: Rig, side: Side): void {
  const foot = side === 'L' ? B.footL : B.footR;
  const toe = side === 'L' ? B.toeL : B.toeR;
  const x = rig.restPos[foot]!.x;
  const ring = (z: number, y: number, rx: number, rz: number, color: number, bone: number, power = 2.5): Ring =>
    ({ p: v(x, y, z), rx, rz, color, skin: rigid(bone), power });
  b.line = 1.3;
  loft(b, [ring(-0.072, 0.062, 0.028, 0.034, C.shoe, foot), ring(-0.05, 0.068, 0.049, 0.05, C.shoe, foot), ring(0.01, 0.063, 0.054, 0.045, C.shoe, foot),
    ring(0.07, 0.049, 0.058, 0.033, C.shoe, foot), ring(0.118, 0.047, 0.059, 0.033, C.shoe, toe), ring(0.156, 0.042, 0.049, 0.028, C.shoe, toe),
    ring(0.174, 0.036, 0.022, 0.016, C.shoe, toe)], { segments: 14, capStart: true, capEnd: true, spacing: 0.038, stitched: true });
  loft(b, [ring(-0.078, 0.019, 0.04, 0.019, C.sole, foot, 4), ring(-0.05, 0.019, 0.054, 0.019, C.sole, foot, 4), ring(-0.012, 0.019, 0.05, 0.019, C.sole, foot, 4)],
    { segments: 14, capStart: true, capEnd: true });
  loft(b, [ring(-0.014, 0.022, 0.048, 0.009, C.sole, foot, 4), ring(0.07, 0.012, 0.062, 0.011, C.sole, foot, 4), ring(0.12, 0.012, 0.063, 0.011, C.sole, toe, 4),
    ring(0.178, 0.016, 0.026, 0.009, C.sole, toe, 4)], { segments: 14, capStart: true, capEnd: true });
  loft(b, legRings(rig, side, [[1.93, 0.046, C.shoe], [1.965, 0.052, C.shoe], [2.02, 0.053, C.shoe]]), { segments: 14, side: v(sideSign(side), 0, 0) });
  // The tongue stands up behind the buckle.
  loft(b, [ring(0.03, 0.1, 0.026, 0.008, C.shoe, foot, 3), ring(0.046, 0.128, 0.03, 0.007, C.shoe, foot, 3)], { segments: 14, capStart: true, capEnd: true });
  b.line = 0.7;
  const corners = [v(x - 0.037, 0.096, 0.052), v(x + 0.037, 0.096, 0.052), v(x + 0.037, 0.086, 0.098), v(x - 0.037, 0.086, 0.098)];
  corners.forEach((p, i) => rod(b, p, corners[(i + 1) % 4]!, 0.0075, 0.0075, C.brass, rigid(foot), 6));
  rod(b, v(x, 0.096, 0.052), v(x, 0.086, 0.098), 0.0045, 0.0045, C.brassDeep, rigid(foot), 6);
  b.line = 1;
}

export function legs(b: MeshBuilder, rig: Rig): void {
  loft(b, torsoRings(rig, [[0.79, 0.11, 0.095, 0], [0.86, 0.214, 0.158, -0.008], [0.94, 0.207, 0.15, -0.006], [0.99, 0.19, 0.14, -0.002]], C.plum),
    { segments: 22, capStart: true });
  for (const side of SIDES) {
    stocking(b, rig, side);
    breeches(b, rig, side);
    shoe(b, rig, side);
  }
}
