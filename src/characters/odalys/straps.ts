import { CatmullRomCurve3, Vector3 } from 'three';
import { clamp01 } from '../../core/math';
import { torsoSkin } from '../body';
import { B, SIDES, sideSign } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import { ribbon } from '../sheet';
import { torus, v } from '../shapes';
import type { ChainSpec } from '../springs';
import { TRUNK, trunkPoint } from './build';
import { ODALYS_COLOURS as C } from './colours';
import { box } from './parts';

/** The point on the chest or back that stands `x` to the side at height `y`, `grow` metres off the body. */
function onBody(x: number, y: number, way: 1 | -1, grow: number): Vector3 {
  const half = trunkPoint(y, 0, grow).x;
  const angle = Math.acos(clamp01(Math.abs(x) / half) ** 1.15 * Math.sign(x));
  return trunkPoint(y, -way * angle, grow);
}

/** Wide leather straps with brass rings, over the shoulders and round under the arms to the case. */
export function straps(b: MeshBuilder, rig: Rig): ChainSpec[] {
  const top = TRUNK[TRUNK.length - 2]![0];
  const skin = (p: Vector3): Skin => torsoSkin(rig, p.y);
  return SIDES.map((side): ChainSpec => {
    const s = sideSign(side);
    const x = 0.122 * s;
    const points = [
      v(x * 0.95, 1.2, -0.182), v(x, 1.31, -0.165), v(x, top + 0.026, -0.08), v(x, top + 0.028, 0.02),
      onBody(x, 1.33, 1, 0.027), onBody(x, 1.265, 1, 0.027), onBody(x * 0.98, 1.19, 1, 0.027), onBody(x, 1.11, 1, 0.027), onBody(x * 1.12, 1.04, 1, 0.028),
      trunkPoint(1.02, s > 0 ? -0.35 : Math.PI + 0.35, 0.03), trunkPoint(1.02, s > 0 ? 0.55 : Math.PI - 0.55, 0.03), v(x * 1.05, 1.02, -0.185),
    ];
    const curve = new CatmullRomCurve3(points, false, 'centripetal');
    const path = (t: number): Vector3 => curve.getPoint(t);
    const out = (t: number): Vector3 => {
      const p = curve.getPoint(t);
      return v(p.x * 0.3, Math.max(0, p.y - 1.27) * 2.4, p.z + 0.01).normalize();
    };
    ribbon(b, path, out, () => 0.026, 24, { cols: 2, skin, color: C.strap, lining: C.strap, thickness: 0.008, stitched: true });
    for (const y of [1.232, 1.085]) {
      const at = onBody(x * 0.985, y, 1, 0.036);
      torus(b, at, v(1, 0, 0), v(0, 1, 0), 0.022, 0.0052, C.brass, torsoSkin(rig, y), 14);
    }
    // The loose end below the lower ring, which swings.
    const from = onBody(x, 1.07, 1, 0.038);
    const to = v(from.x + 0.012 * s, 0.945, from.z + 0.014);
    const [bone] = addChain(rig, B.spine2, [from]);
    ribbon(b, (t) => from.clone().lerp(to, t), () => v(0, 0, 1), (t) => 0.018 * (t > 0.85 ? 0.7 : 1), 5,
      { cols: 2, skin: (p) => [B.spine2, bone!, clamp01((from.y - p.y) / 0.05)], color: C.strap, lining: C.strap, thickness: 0.006, stitched: true });
    box(b, to.clone().add(v(0, 0.008, 0.004)), v(1, 0, 0), v(0, 1, 0), 0.015, 0.008, 0.004, C.brass, [bone!, bone!, 0]);
    return { bones: [bone!], end: to, stiffness: 0.07, damping: 0.9, gravity: 5, maxAngle: 0.8, keep: { side: 1, slack: 0.02 } };
  });
}
