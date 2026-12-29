/** A hand with knuckles, a ball of the thumb and fingers that taper, on the finger bones the rig has. */
import { B, FINGERS, fingerBone, sideSign } from '../bones';
import type { Side } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import type { Rig } from '../rig';
import { ellipsoid, v } from '../shapes';
import type { Ring } from '../shapes';
import { tube } from './tube';

/** `scale` is the hand's share of the library's own hand, `radius` the thickness of a middle finger. */
export function humanHand(b: MeshBuilder, rig: Rig, side: Side, color: number, scale: number, radius: number): void {
  const bone = side === 'L' ? B.handL : B.handR;
  const s = sideSign(side);
  const wrist = rig.restPos[bone]!;
  // Across the palm runs along z, its thickness along y.
  const palm = (d: number, wide: number, thick: number, z: number): Ring => ({
    p: v(wrist.x + s * d * scale, wrist.y, wrist.z + z * scale), rx: wide * scale, rz: thick * scale, color, skin: rigid(bone), power: 2.6,
  });
  b.line = 0.55;
  tube(b, [palm(-0.02, 0.027, 0.02, 0), palm(0.02, 0.033, 0.019, 0.002), palm(0.06, 0.043, 0.017, 0), palm(0.095, 0.047, 0.016, -0.003),
    palm(0.116, 0.047, 0.0165, -0.005), palm(0.128, 0.042, 0.009, -0.005)], { segments: 14, side: v(0, 0, 1), capStart: true, capEnd: true });
  // The ball of the thumb.
  ellipsoid(b, v(wrist.x + s * 0.048 * scale, wrist.y - 0.008 * scale, wrist.z + 0.025 * scale), 0.034 * scale, 0.015 * scale, 0.019 * scale,
    color, [bone, fingerBone(side, 0, 0), 0.35], 10, 7);
  b.line = 0.42;
  for (let f = 0; f < FINGERS.length; f++) {
    const bones = [0, 1, 2].map((i) => fingerBone(side, f, i));
    const joints = bones.map((i) => rig.restPos[i]!);
    const tip = joints[2]!.clone().add(joints[2]!.clone().sub(joints[1]!).multiplyScalar(f === 0 ? 0.3 : 0.74));
    const r = radius * (f === 0 ? 1.28 : f === 4 ? 0.84 : f === 2 ? 1.04 : 1) * scale;
    const at = (a: typeof tip, c: typeof tip, t: number, size: number, skin: Skin): Ring => ({
      p: a.clone().lerp(c, t), rx: r * size, rz: r * size, color, skin,
    });
    const [j0, j1, j2] = joints as [typeof tip, typeof tip, typeof tip];
    // Wide at each knuckle, narrow between.
    tube(b, [
      at(j0, j1, -0.12, 1.08, [bone, bones[0]!, 0.4]),
      at(j0, j1, 0.14, 1.12, [bone, bones[0]!, 0.75]),
      at(j0, j1, 0.55, 0.88, rigid(bones[0]!)),
      at(j1, j2, 0, 1.02, [bones[0]!, bones[1]!, 0.5]),
      at(j1, j2, 0.5, 0.8, rigid(bones[1]!)),
      at(j2, tip, 0, 0.9, [bones[1]!, bones[2]!, 0.5]),
      at(j2, tip, 0.55, 0.76, rigid(bones[2]!)),
      at(j2, tip, 0.9, 0.58, rigid(bones[2]!)),
      at(j2, tip, 1.02, 0.22, rigid(bones[2]!)),
    ], { segments: 8, side: v(0, 0, 1), capEnd: true, thin: [0.3, 0.8] });
  }
  b.line = 1;
}
