import type { Vector3 } from 'three';
import { lerp } from '../../core/math';
import { legRings, torsoSkin } from '../body';
import { B, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import { ribbon, sheet } from '../sheet';
import { ellipsoid, loft, torus, v } from '../shapes';
import type { Ring } from '../shapes';
import type { ChainSpec } from '../springs';
import { FRONT, pouch, trunkNormal, trunkOut, trunkPoint } from './build';
import { MARLO_COLOURS as C } from './colours';

/** Stiff waist of the trousers, over the jumper's tucked edge. */
function waist(b: MeshBuilder, rig: Rig): void {
  const around = 32;
  const rows = 5;
  const made = Array.from({ length: rows + 1 }, (_, j) => {
    const y = lerp(0.88, 1.095, j / rows);
    return Array.from({ length: around }, (_, i) => b.vertex(trunkPoint(y, (Math.PI * 2 * i) / around, 0.018), C.oil, torsoSkin(rig, y)));
  });
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < around; i++) b.quad(made[j]![i]!, made[j]![(i + 1) % around]!, made[j + 1]![(i + 1) % around]!, made[j + 1]![i]!);
  }
  const low = b.vertex(v(0, 0.85, 0), C.oil, rigid(B.hips));
  made[0]!.forEach((a, i) => b.tri(low, made[0]![(i + 1) % around]!, a));
  const skin = (p: Vector3): Skin => torsoSkin(rig, p.y);
  const round = (t: number): number => FRONT + t * Math.PI * 2;
  ribbon(b, (t) => trunkPoint(1.08, round(t), 0.026), (t) => trunkOut(1.08, round(t)), () => 0.022, 32,
    { cols: 2, skin, color: C.oilDeep, lining: C.oilDeep, thickness: 0.01, stitched: true });
  // The fly and its flap.
  ribbon(b, (t) => trunkPoint(lerp(0.93, 1.055, t), FRONT, 0.024), () => v(0, 0, 1), () => 0.018, 8,
    { cols: 2, skin, color: C.oil, lining: C.oilDeep, thickness: 0.008, stitched: true });
}

/** Wide braces from big buttons over the shoulders, crossing on the back, their spare ends hanging below the buttons. */
export function braces(b: MeshBuilder, rig: Rig): ChainSpec[] {
  const skin = (p: Vector3): Skin => torsoSkin(rig, p.y);
  const chains: ChainSpec[] = [];
  for (const s of [1, -1]) {
    // [height, angle from the middle of the front toward this side]. Behind, they close on the iron plate, pass under
    // it and part again to the back buttons, either side of the tank.
    const way: readonly (readonly [number, number])[] = [[1.08, 0.66], [1.2, 0.72], [1.32, 0.74], [1.43, 0.78], [1.478, 0.95], [1.502, 1.45],
      [1.49, 2.1], [1.44, 2.55], [1.37, 2.85], [1.29, 2.72], [1.2, 2.4], [1.09, 2.25]];
    const at = (t: number): [number, number] => {
      const k = Math.min(way.length - 2, Math.floor(t * (way.length - 1)));
      const f = t * (way.length - 1) - k;
      return [lerp(way[k]![0], way[k + 1]![0], f), FRONT + s * lerp(way[k]![1], way[k + 1]![1], f)];
    };
    // They lie on the jumper, a little higher only where its hem and the waistband stand proud.
    const lift = (t: number): number => pouch(at(t)[0]) + (at(t)[0] < 1.17 ? 0.03 : 0.008);
    ribbon(b, (t) => trunkPoint(...at(t), lift(t)), (t) => trunkNormal(...at(t)), () => 0.027, 36,
      { cols: 2, skin, color: C.oil, lining: C.oilDeep, thickness: 0.006, stitched: true });
    for (const angle of [FRONT + s * 0.66, FRONT + s * 2.25]) {
      const p = trunkPoint(1.082, angle, 0.04);
      const out = trunkOut(1.082, angle);
      const side = v(-out.z, 0, out.x);
      ellipsoid(b, p, 0.022, 0.022, 0.022, C.horn, skin(p), 12, 8);
      torus(b, p.clone().addScaledVector(out, 0.012), side, v(0, 1, 0), 0.019, 0.006, C.brass, skin(p), 10);
    }
    const top = trunkPoint(1.055, FRONT + s * 2.27, 0.045);
    const out = trunkOut(1.055, FRONT + s * 2.27);
    const side = v(-out.z, 0, out.x);
    const mid = top.clone().addScaledVector(out, 0.018).add(v(0, -0.055, 0));
    const end = mid.clone().add(v(0, -0.05, 0));
    const [bone] = addChain(rig, B.hips, [top]);
    sheet(b, {
      cols: 2, rows: 6, color: C.oil, band: [C.brassDeep, 0.16], lining: C.oilDeep, thickness: 0.008, stitched: true,
      at: (a, up) => (up > 0.5 ? mid.clone().lerp(top, up * 2 - 1) : end.clone().lerp(mid, up * 2)).addScaledVector(side, (0.5 - a) * 0.032),
      skin: () => rigid(bone!),
    });
    chains.push({ bones: [bone!], end, stiffness: 0.06, damping: 0.9, gravity: 4.5, maxAngle: 0.8, keep: { side: -1, slack: 0.3 } });
  }
  return chains;
}

/** A heavy rubber boot with a thick pale edge to its sole and a ribbed rim. */
function boot(b: MeshBuilder, rig: Rig, side: Side): void {
  const foot = side === 'L' ? B.footL : B.footR;
  const toe = side === 'L' ? B.toeL : B.toeR;
  const x = rig.restPos[foot]!.x;
  const s = sideSign(side);
  b.line = 1.35;
  loft(b, legRings(rig, side, [[1.56, 0.08, C.rubber], [1.66, 0.086, C.rubber], [1.75, 0.085, C.rubber], [1.93, 0.082, C.rubber],
    [2.04, 0.076, C.rubber]]), { segments: 14, side: v(s, 0, 0), capStart: true });
  const ring = (z: number, y: number, rx: number, rz: number, color: number, bone: number, power = 2.3): Ring =>
    ({ p: v(x, y, z), rx, rz, color, skin: rigid(bone), power });
  loft(b, [ring(-0.108, 0.095, 0.056, 0.052, C.rubber, foot), ring(-0.08, 0.103, 0.084, 0.076, C.rubber, foot), ring(0, 0.1, 0.09, 0.075, C.rubber, foot),
    ring(0.07, 0.086, 0.09, 0.062, C.rubber, foot), ring(0.13, 0.082, 0.091, 0.056, C.rubber, toe), ring(0.174, 0.074, 0.078, 0.046, C.rubber, toe),
    ring(0.196, 0.062, 0.048, 0.028, C.rubber, toe)], { segments: 14, capStart: true, capEnd: true, spacing: 0.025 });
  // A thick pale welt that follows the boot's own outline, on a dark heel and fore-sole with the arch open between.
  loft(b, [ring(-0.11, 0.037, 0.058, 0.016, C.sole, foot), ring(-0.082, 0.037, 0.087, 0.016, C.sole, foot), ring(0, 0.037, 0.093, 0.016, C.sole, foot),
    ring(0.07, 0.037, 0.093, 0.016, C.sole, foot), ring(0.13, 0.037, 0.094, 0.016, C.sole, toe), ring(0.176, 0.038, 0.081, 0.016, C.sole, toe),
    ring(0.2, 0.04, 0.047, 0.014, C.sole, toe)], { segments: 14, capStart: true, capEnd: true, spacing: 0.035 });
  const tread = (z: number, rx: number, bone: number): Ring => ring(z, 0.012, rx, 0.012, C.rubber, bone, 3);
  loft(b, [tread(-0.108, 0.054, foot), tread(-0.085, 0.083, foot), tread(-0.035, 0.084, foot)], { segments: 12, capStart: true, capEnd: true, spacing: 0.04 });
  loft(b, [tread(0.01, 0.086, foot), tread(0.13, 0.09, toe), tread(0.172, 0.074, toe), tread(0.19, 0.045, toe)],
    { segments: 12, capStart: true, capEnd: true, spacing: 0.04 });
  b.line = 1;
}

/** Yellow oilskin: wide stiff legs with a few hard breaks, turned cuffs over the boots, a patch on one knee. */
export function legs(b: MeshBuilder, rig: Rig): void {
  waist(b, rig);
  for (const side of SIDES) {
    const s = sideSign(side);
    const x = v(s, 0, 0);
    loft(b, legRings(rig, side, [[-0.04, 0.084, C.oil], [0.16, 0.116, C.oil], [0.5, 0.106, C.oil, 0.015, 1], [0.84, 0.09, C.oil], [0.93, 0.103, C.oil, 0.06, 2],
      [1.02, 0.089, C.oil, 0.02, 2], [1.1, 0.101, C.oil, 0.06, 4], [1.3, 0.096, C.oil], [1.52, 0.098, C.oil, 0.03, 1], [1.64, 0.109, C.oil, 0.035, 3]]),
    { segments: 14, side: x, capStart: true });
    loft(b, legRings(rig, side, [[1.57, 0.103, C.oilDeep], [1.595, 0.12, C.oil], [1.66, 0.123, C.oil], [1.685, 0.113, C.oilDeep], [1.69, 0.088, C.oilDeep]]),
      { segments: 16, side: x, capStart: true, capEnd: true, stitched: true });
    boot(b, rig, side);
  }
  const knee = rig.restPos[B.shinL]!;
  const foot = rig.restPos[B.footL]!;
  sheet(b, {
    cols: 8, rows: 6, color: C.oilDeep, lining: C.oilDeep, thickness: 0.005, stitched: true, skin: () => rigid(B.shinL),
    at: (a, up) => {
      const c = knee.clone().lerp(foot, lerp(0.34, 0.12, up));
      const angle = (a - 0.5) * 1.25 + 0.15;
      return v(c.x + Math.sin(angle) * 0.102, c.y, c.z + Math.cos(angle) * 0.102);
    },
  });
}
