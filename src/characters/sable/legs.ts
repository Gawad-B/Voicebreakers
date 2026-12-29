import { legRings } from '../body';
import { B, SIDES, sideSign } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import { extrude, circleOutline, loft, torus, v } from '../shapes';
import type { Ring } from '../shapes';
import { SABLE_COLOURS as C } from './colours';

/** Dark trousers into tall black boots with a turned rim and one buckled strap. */
export function legs(b: MeshBuilder, rig: Rig): void {
  for (const side of SIDES) {
    const s = sideSign(side);
    const out = v(s, 0, 0);
    loft(b, legRings(rig, side, [[-0.02, 0.05, C.trousers], [0.2, 0.064, C.trousers], [0.6, 0.056, C.trousers], [0.9, 0.045, C.trousers, 0.04, 1],
      [1.02, 0.045, C.trousers], [1.2, 0.042, C.trousers]]), { segments: 12, side: out, capStart: true });
    b.line = 1.3;
    loft(b, legRings(rig, side, [[1.14, 0.055, C.boot], [1.3, 0.056, C.boot, 0, 0, -0.008], [1.55, 0.044, C.boot], [1.8, 0.035, C.boot],
      [1.9, 0.037, C.boot, 0.06, 2], [1.97, 0.042, C.boot]]), { segments: 14, side: out, capStart: true, stitched: true });
    loft(b, legRings(rig, side, [[1.1, 0.054, C.boot], [1.115, 0.064, C.glove], [1.185, 0.064, C.glove], [1.195, 0.054, C.boot]]),
      { segments: 14, side: out, capStart: true, capEnd: true, stitched: true });
    loft(b, legRings(rig, side, [[1.74, 0.0375, C.belt], [1.75, 0.0425, C.belt], [1.8, 0.0415, C.belt], [1.81, 0.036, C.belt]]),
      { segments: 14, side: out, capStart: true, capEnd: true });
    b.line = 0.7;
    const shin = side === 'L' ? B.shinL : B.shinR;
    const buckle = rig.restPos[shin]!.clone().lerp(rig.restPos[side === 'L' ? B.footL : B.footR]!, 0.775).add(v(s * 0.043, 0, 0.005));
    extrude(b, circleOutline(0.012, 4), buckle, v(0, 0, -s), v(0, 1, 0), 0.008, C.iron, rigid(shin));
    torus(b, buckle.clone().add(v(s * 0.005, 0, 0)), v(0, 0, 1), v(0, 1, 0), 0.011, 0.0028, C.iron, rigid(shin), 10);

    b.line = 1.3;
    const foot = side === 'L' ? B.footL : B.footR;
    const toe = side === 'L' ? B.toeL : B.toeR;
    const x = rig.restPos[foot]!.x;
    const ring = (z: number, y: number, rx: number, rz: number, color: number, bone: number, power = 2.8): Ring =>
      ({ p: v(x, y, z), rx, rz, color, skin: rigid(bone), power });
    loft(b, [ring(-0.067, 0.052, 0.03, 0.038, C.boot, foot), ring(-0.04, 0.062, 0.045, 0.049, C.boot, foot), ring(0.025, 0.052, 0.046, 0.04, C.boot, foot),
      ring(0.09, 0.041, 0.047, 0.029, C.boot, foot), ring(0.14, 0.037, 0.043, 0.025, C.boot, toe), ring(0.17, 0.031, 0.022, 0.016, C.boot, toe)],
    { segments: 12, capStart: true, capEnd: true, stitched: true });
    loft(b, [ring(-0.074, 0.02, 0.03, 0.02, C.belt, foot, 4), ring(-0.045, 0.02, 0.049, 0.02, C.belt, foot, 4), ring(-0.012, 0.018, 0.046, 0.018, C.belt, foot, 4)],
      { segments: 12, capStart: true, capEnd: true });
    loft(b, [ring(0.015, 0.012, 0.048, 0.012, C.belt, foot, 4), ring(0.09, 0.012, 0.052, 0.012, C.belt, foot, 4), ring(0.172, 0.013, 0.026, 0.011, C.belt, toe, 4)],
      { segments: 12, capStart: true, capEnd: true });
    b.line = 1;
  }
}
