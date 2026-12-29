import { B, sideSign } from '../bones';
import type { Side } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import { rod, torus, v } from '../shapes';
import { TAVI_COLOURS as C } from './colours';
import { Y, Z } from './parts';

/** One bone per heel wheel, its origin on the axle: turned about its X axis, the wheel runs. */
export const WHEEL_BONES = ['taviWheelL', 'taviWheelR'] as const;
export const WHEEL_RADIUS = 0.031;

/** The wheel stands behind the heel, clear of the floor while the sole lies flat, held by a plate on either side. */
export function wheel(b: MeshBuilder, rig: Rig, side: Side): void {
  const foot = side === 'L' ? B.footL : B.footR;
  const x = rig.restPos[foot]!.x + sideSign(side) * 0.002;
  const heel = rig.restPos[foot]!.z - 0.064;
  const at = v(x, 0.058, heel - 0.029);
  const [own] = addChain(rig, foot, [at]);
  rig.skinBones[own!]!.name = WHEEL_BONES[side === 'L' ? 0 : 1];
  const spin = rigid(own!);
  b.line = 0.3;
  torus(b, at, Y, Z, WHEEL_RADIUS - 0.0055, 0.0055, C.brass, spin, 20);
  for (let i = 0; i < 4; i++) {
    const a = (Math.PI * 2 * i) / 4 + 0.4;
    rod(b, at, v(x, at.y + Math.sin(a) * 0.022, at.z + Math.cos(a) * 0.022), 0.003, 0.0026, C.brassDeep, spin, 6);
  }
  rod(b, v(x - 0.0085, at.y, at.z), v(x + 0.0085, at.y, at.z), 0.0062, 0.0062, C.brass, spin, 8);
  const held = rigid(foot);
  for (const s of [1, -1]) {
    rod(b, v(x + s * 0.0085, at.y, at.z), v(x + s * 0.0085, at.y, heel + 0.016), 0.0028, 0.0034, C.brassDeep, held, 6);
  }
  b.line = 1;
}
