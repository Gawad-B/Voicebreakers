import { legRings, torsoRings } from '../body';
import type { LimbSection } from '../body';
import { B, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import { loft, rod, v } from '../shapes';
import type { Ring } from '../shapes';
import { NELL_COLOURS as C } from './colours';

/** [distance along the leg, radius, how far forward]. */
const SHAPE: readonly (readonly [number, number, number])[] = [
  [-0.02, 0.05, 0], [0.18, 0.056, 0], [0.55, 0.05, 0], [0.88, 0.035, 0], [1.02, 0.034, 0], [1.25, 0.04, -0.008], [1.55, 0.028, -0.003], [1.88, 0.022, 0], [2.0, 0.024, 0],
];

function at(t: number, k: 1 | 2): number {
  const i = Math.max(1, SHAPE.findIndex((s) => s[0] >= t));
  const [from, to] = [SHAPE[i - 1]!, SHAPE[i]!];
  return from[k] + ((to[k] - from[k]) * (t - from[0])) / (to[0] - from[0]);
}

/** Rings of grey, broad and narrow in turn. */
function leggings(b: MeshBuilder, rig: Rig, side: Side): void {
  const sections: LimbSection[] = [];
  const stripe = 0.11;
  for (let t = -0.02, i = 0; t < 1.96; t += stripe, i++) {
    const color = i % 2 ? C.greyDeep : C.grey;
    for (const u of [t, t + stripe - 0.012]) {
      const d = Math.min(2, u);
      sections.push([d, at(d, 1), color, 0, 0, at(d, 2)]);
    }
  }
  loft(b, legRings(rig, side, sections), { segments: 13, side: v(sideSign(side), 0, 0), capStart: true, spacing: 1 });
}

/** Soft felt slippers, one seam running back over the toes. */
function slipper(b: MeshBuilder, rig: Rig, side: Side): void {
  const foot = side === 'L' ? B.footL : B.footR;
  const toe = side === 'L' ? B.toeL : B.toeR;
  const x = rig.restPos[foot]!.x;
  const ring = (z: number, y: number, rx: number, rz: number, color: number, bone: number, power = 2.4): Ring =>
    ({ p: v(x, y, z), rx, rz, color, skin: rigid(bone), power });
  b.line = 1.3;
  loft(b, [ring(-0.058, 0.038, 0.022, 0.026, C.felt, foot), ring(-0.038, 0.044, 0.035, 0.036, C.felt, foot), ring(0.01, 0.04, 0.036, 0.03, C.felt, foot),
    ring(0.06, 0.03, 0.04, 0.022, C.felt, foot), ring(0.1, 0.029, 0.04, 0.022, C.felt, toe), ring(0.128, 0.025, 0.028, 0.017, C.felt, toe),
    ring(0.138, 0.022, 0.01, 0.008, C.felt, toe)], { segments: 18, capStart: true, capEnd: true, spacing: 0.02 });
  loft(b, [ring(-0.06, 0.01, 0.022, 0.009, C.seam, foot, 3), ring(-0.04, 0.01, 0.038, 0.01, C.seam, foot, 3), ring(0.06, 0.01, 0.043, 0.01, C.seam, foot, 3),
    ring(0.11, 0.01, 0.041, 0.01, C.seam, toe, 3), ring(0.14, 0.012, 0.014, 0.008, C.seam, toe, 3)], { segments: 18, capStart: true, capEnd: true });
  b.line = 0.7;
  const way = [[0.038, 0.07, foot], [0.06, 0.053, foot], [0.1, 0.0515, toe], [0.128, 0.042, toe], [0.141, 0.024, toe]] as const;
  for (let i = 0; i + 1 < way.length; i++) {
    rod(b, v(x, way[i]![1], way[i]![0]), v(x, way[i + 1]![1], way[i + 1]![0]), 0.0032, 0.0032, C.seam, rigid(way[i]![2]), 6);
  }
  b.line = 1;
  loft(b, legRings(rig, side, [[1.9, 0.026, C.felt], [1.93, 0.032, C.felt], [2.02, 0.034, C.seam]]), { segments: 16, side: v(sideSign(side), 0, 0) });
}

export function legs(b: MeshBuilder, rig: Rig): void {
  loft(b, torsoRings(rig, [[0.79, 0.078, 0.062, 0], [0.83, 0.109, 0.082, -0.004], [0.875, 0.101, 0.075, -0.002], [0.91, 0.088, 0.066, -0.001]], C.greyDeep),
    { segments: 26, capStart: true });
  for (const side of SIDES) {
    leggings(b, rig, side);
    slipper(b, rig, side);
  }
}
