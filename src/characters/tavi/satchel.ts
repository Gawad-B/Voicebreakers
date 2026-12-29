import { CatmullRomCurve3, Vector2, Vector3 } from 'three';
import { clamp01 } from '../../core/math';
import { torsoSkin } from '../body';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import { ribbon } from '../sheet';
import { circleOutline, extrude, rod, v } from '../shapes';
import type { ChainSpec } from '../springs';
import { BACK, onBody, trunkPoint } from './build';
import { TAVI_COLOURS as C } from './colours';
import { bar, box, X, Y, Z } from './parts';

/**
 * The satchel rides whole on a bone of its own under the chest, whose origin lies on the body's axis: turned about its
 * Y axis by half a turn, the satchel comes round to the front with its flap outward.
 */
export const SATCHEL_BONE = 'taviSatchel';

/** Its middle height, half width, half height, and the faces against the back and away from it. */
const MID = 1.088;
const HALF = 0.122;
const TALL = 0.088;
const NEAR = -0.122;
const FAR = -0.192;
const AXIS = -0.024;

const back = v(-1, 0, 0);

/** An envelope seen from behind, its flap folded and sealed, leaning by `tilt`. */
function envelope(b: MeshBuilder, at: Vector3, tilt: number, skin: Skin): void {
  const ax = v(-Math.cos(tilt), Math.sin(tilt), 0);
  const ay = v(Math.sin(tilt), Math.cos(tilt), 0);
  const put = (points: readonly (readonly [number, number])[], layer: number, depth: number, color: number): void => {
    extrude(b, points.map(([x, y]) => new Vector2(x, y)), at.clone().add(v(0, 0, -layer)), ax, ay, depth, color, skin);
  };
  put([[-0.036, -0.045], [0.036, -0.045], [0.036, 0.045], [-0.036, 0.045]], 0, 0.005, C.paper);
  put([[-0.033, 0.042], [0, 0.012], [0.033, 0.042]], 0.0034, 0.0012, C.paperShade);
  put(circleOutline(0.0085, 10).map((p) => [p.x, p.y + 0.017] as const), 0.0046, 0.0016, C.wax);
}

/** The case, its flap and lock, and the envelopes that stick out of it. Returns their spring. */
export function satchel(b: MeshBuilder, rig: Rig): ChainSpec {
  const root = v(0.02, MID + TALL - 0.02, NEAR - 0.03);
  const [own, letters] = addChain(rig, B.spine2, [v(0, MID, AXIS), root]);
  rig.skinBones[own!]!.name = SATCHEL_BONE;
  const skin = rigid(own!);
  const mid = (NEAR + FAR) / 2;
  const deep = (NEAR - FAR) / 2;
  b.line = 1.35;
  box(b, v(0, MID, mid), back, Y, HALF, TALL, deep, C.tan, skin);
  // The lid over the top, then the flap down the outer face, a little wider than the case.
  box(b, v(0, MID + TALL + 0.005, mid - 0.006), back, Y, HALF + 0.007, 0.007, deep - 0.002, C.tanLight, skin);
  extrude(b, [[-HALF - 0.007, 0.105], [HALF + 0.007, 0.105], [HALF + 0.007, -0.012], [HALF - 0.02, -0.035], [-HALF + 0.02, -0.035], [-HALF - 0.007, -0.012]]
    .map(([x, y]) => new Vector2(x!, y!)), v(0, MID, FAR - 0.006), back, Y, 0.012, C.tanLight, skin);
  // Piping along the flap's edge, a seam inside it, and the shade it throws on the case.
  const around = (inset: number, z: number): Vector3[] => [[-HALF - 0.007 + inset, 0.102], [-HALF - 0.007 + inset, -0.012 + inset * 0.3],
    [-HALF + 0.02 + inset * 0.3, -0.035 + inset], [HALF - 0.02 - inset * 0.3, -0.035 + inset], [HALF + 0.007 - inset, -0.012 + inset * 0.3], [HALF + 0.007 - inset, 0.102]]
    .map(([x, y]) => v(x!, MID + y!, z));
  b.line = 0.3;
  bar(b, around(0.001, FAR - 0.013), 0.0032, C.tanDeep, skin);
  bar(b, around(0.011, FAR - 0.0125), 0.0012, C.tanDeep, skin);
  box(b, v(0, MID - 0.042, FAR - 0.0008), back, Y, HALF - 0.022, 0.008, 0.001, C.tanShade, skin);
  b.line = 0.4;
  // Stitching strip and the two bands that close over it.
  for (const s of [1, -1]) {
    box(b, v(s * 0.078, MID + 0.012, FAR - 0.015), back, Y, 0.014, 0.088, 0.003, C.tanDeep, skin);
    box(b, v(s * 0.078, MID - 0.028, FAR - 0.019), back, Y, 0.019, 0.011, 0.003, C.brass, skin);
    box(b, v(s * 0.078, MID - 0.028, FAR - 0.022), back, Y, 0.009, 0.004, 0.001, C.tanDeep, skin);
    // Leather corners, square.
    for (const y of [-1, 1]) {
      box(b, v(s * (HALF - 0.017), MID + y * (TALL - 0.015), mid), back, Y, 0.02, 0.018, deep + 0.0025, C.tanDeep, skin);
    }
    // The gusset's fold down each side.
    box(b, v(s * (HALF + 0.001), MID - 0.012, mid), Z, Y, 0.007, TALL - 0.02, 0.002, C.tanDeep, skin);
  }
  // The lock: a plate, its staple and a turned knob.
  extrude(b, [[-0.022, 0.018], [0.022, 0.018], [0.022, -0.012], [0, -0.028], [-0.022, -0.012]].map(([x, y]) => new Vector2(x!, y!)),
    v(0, MID - 0.02, FAR - 0.016), back, Y, 0.007, C.brass, skin);
  extrude(b, circleOutline(0.0085, 10), v(0, MID - 0.017, FAR - 0.022), back, Y, 0.007, C.brassDeep, skin);
  box(b, v(0, MID - 0.033, FAR - 0.021), back, Y, 0.0028, 0.007, 0.002, C.tanDeep, skin);
  // The handle on the lid.
  bar(b, [v(-0.04, MID + TALL + 0.01, mid), v(-0.028, MID + TALL + 0.03, mid), v(0.028, MID + TALL + 0.03, mid), v(0.04, MID + TALL + 0.01, mid)],
    0.0062, C.tanDeep, skin);

  const post = rigid(letters!);
  b.line = 0.35;
  envelope(b, v(-0.072, MID + TALL + 0.006, NEAR - 0.012), 0.3, post);
  envelope(b, v(0.05, MID + TALL + 0.014, NEAR - 0.022), -0.14, post);
  envelope(b, v(0.088, MID + TALL - 0.004, NEAR - 0.034), -0.48, post);
  b.line = 1;
  return { bones: [letters!], end: v(root.x, root.y + 0.09, root.z), stiffness: 0.14, damping: 0.86, gravity: 0, maxAngle: 0.22 };
}

/** The wide strap from the case over their right shoulder, across the chest to their left hip and back again. */
export function strap(b: MeshBuilder, rig: Rig): ChainSpec {
  const skin = (p: Vector3): Skin => torsoSkin(rig, p.y);
  const lift = 0.024;
  const points = [
    v(-0.088, 1.165, -0.135), v(-0.092, 1.246, -0.106), onBody(-0.092, 1.285, -1, lift), v(-0.088, 1.302, -0.016), onBody(-0.082, 1.276, 1, lift + 0.003),
    onBody(-0.06, 1.228, 1, lift), onBody(-0.026, 1.182, 1, lift), onBody(0.012, 1.13, 1, lift), onBody(0.048, 1.086, 1, lift),
    onBody(0.078, 1.052, 1, lift + 0.002), trunkPoint(1.04, 0, lift), trunkPoint(1.052, BACK * 0.6, lift), v(0.11, 1.058, -0.135),
  ];
  const curve = new CatmullRomCurve3(points, false, 'centripetal');
  const path = (t: number): Vector3 => curve.getPoint(t);
  const out = (t: number): Vector3 => {
    const p = curve.getPoint(t);
    return v(p.x * 0.5, Math.max(0, p.y - 1.26) * 3, p.z + 0.02).normalize();
  };
  ribbon(b, path, out, () => 0.021, 40, { cols: 2, skin, color: C.tan, lining: C.tanDeep, thickness: 0.007, stitched: true });

  // A brass frame buckle high on the chest, and its tongue.
  const at = onBody(-0.05, 1.215, 1, lift + 0.009);
  const along = v(0.6, -0.8, 0).normalize();
  const across = v(0.8, 0.6, 0);
  const corner = (u: number, w: number): Vector3 => at.clone().addScaledVector(along, u).addScaledVector(across, w);
  const hold = torsoSkin(rig, at.y);
  bar(b, [corner(-0.022, -0.028), corner(0.022, -0.028), corner(0.022, 0.028), corner(-0.022, 0.028)], 0.0046, C.brass, hold, true);
  rod(b, corner(-0.022, 0), corner(0.028, 0), 0.0034, 0.0034, C.brassDeep, hold, 6);

  // The loose end at the hip, which swings.
  const from = onBody(0.088, 1.04, 1, 0.03);
  const to = v(from.x + 0.018, 0.925, from.z + 0.018);
  const [tail] = addChain(rig, B.spine1, [from]);
  ribbon(b, (t) => from.clone().lerp(to, t), () => v(0.5, 0, 1).normalize(), (t) => (t > 0.85 ? 0.012 : 0.017), 6,
    { cols: 2, skin: (p) => [B.spine1, tail!, clamp01((from.y - p.y) / 0.05)], color: C.tan, lining: C.tanDeep, thickness: 0.006, stitched: true });
  box(b, to.clone().add(v(0, 0.009, 0.004)), X, Y, 0.014, 0.007, 0.004, C.brass, rigid(tail!));
  return { bones: [tail!], end: to, stiffness: 0.07, damping: 0.9, gravity: 5, maxAngle: 0.8, keep: { side: 1, slack: 0.02 } };
}
