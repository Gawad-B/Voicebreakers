import type { Vector3 } from 'three';
import { clamp01, lerp } from '../../core/math';
import { torsoRings, torsoSkin } from '../body';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import type { Rig } from '../rig';
import { ribbon, sheet } from '../sheet';
import { circleOutline, ellipsoid, extrude, loft, torus, v } from '../shapes';
import { BACK, FRONT, trunkOut, trunkPoint } from './build';
import { coatPoint, coatSkin, COLLAR, front, HEM, skirtAngle, SPLIT, WAIST } from './coatShape';
import { SABLE_COLOURS as C } from './colours';

/** A dull metal button flat on the body. */
export function button(b: MeshBuilder, rig: Rig, y: number, angle: number, grow: number, radius = 0.0115): void {
  const out = trunkOut(y, angle);
  const at = trunkPoint(y, angle, grow);
  const side = v(-out.z, 0, out.x).normalize().negate();
  const up = out.clone().cross(side).normalize();
  if (up.y < 0) up.negate();
  extrude(b, circleOutline(radius, 12), at, up.clone().cross(out).normalize(), up, 0.008, C.iron, torsoSkin(rig, y));
  extrude(b, circleOutline(radius * 0.55, 8), at.clone().addScaledVector(out, 0.005), up.clone().cross(out).normalize(), up, 0.003, C.ironDeep, torsoSkin(rig, y));
}

/** The body of the coat above the belt, open in a V, with its turned-back lapels. */
function upper(b: MeshBuilder, rig: Rig): void {
  const skin = (p: Vector3): Skin => torsoSkin(rig, p.y);
  sheet(b, {
    cols: 30, rows: 10, color: C.slate, lining: C.slateDark, thickness: 0.007, skin,
    at: (s, t) => {
      const y = lerp(WAIST - 0.055, COLLAR, t);
      return coatPoint(y, lerp(FRONT + front(y), FRONT + Math.PI * 2 - front(y), s), 0);
    },
  });
  for (const side of [1, -1]) {
    const y = (t: number): number => lerp(1.085, COLLAR - 0.004, t);
    const angle = (t: number): number => FRONT + side * (front(y(t)) + lerp(0.03, 0.2, Math.sin(Math.PI * Math.min(1, t * 0.72))));
    ribbon(b, (t) => trunkPoint(y(t), angle(t), 0.021), (t) => trunkOut(y(t), angle(t)), (t) => lerp(0.008, 0.026, Math.sin(Math.PI * Math.min(1, t * 0.75))),
      12, { cols: 3, skin, color: C.slateDeep, lining: C.slateDeep, thickness: 0.006, stitched: true });
  }
  // The storm flap over the right shoulder's side of the chest, held by one button.
  sheet(b, {
    cols: 8, rows: 6, color: C.slateDeep, lining: C.slateDark, thickness: 0.006, stitched: true, skin,
    at: (s, t) => {
      const y = lerp(1.2 + 0.035 * (1 - s), 1.345, t);
      return trunkPoint(y, FRONT - lerp(1.35, front(y) + 0.14, s), 0.028);
    },
  });
  button(b, rig, 1.235, FRONT - front(1.235) - 0.3, 0.034);
  for (const y of [1.085, 1.0]) for (const side of [1, -1]) button(b, rig, y, FRONT + side * 0.34, 0.024);
}

/** The two halves of the skirt to mid-calf, split behind from the knee and parting in front, each with a welt pocket. */
function skirt(b: MeshBuilder, rig: Rig): void {
  for (const side of [1, -1] as const) {
    const skin = (p: Vector3): Skin => coatSkin(rig, p, side);
    sheet(b, {
      cols: 18, rows: 16, color: C.slate, lining: C.slateDark, thickness: 0.007, stitched: true, skin, thin: 0.25,
      at: (s, t) => {
        const y = lerp(HEM, WAIST - 0.035, t);
        // One half lies over the other where they cross behind.
        return coatPoint(y, skirtAngle(side, s, y), side > 0 ? 0.005 * clamp01((s - 0.8) / 0.2) : 0);
      },
    });
    // The edges turned back: down the front and up the split.
    for (const [edge, inward] of [[side > 0 ? 0 : 1, 0.035], [side > 0 ? 1 : 0, 0.035]] as const) {
      // Down the front to the hem; behind only as far up as the coat is split.
      const top = edge === (side > 0 ? 0 : 1) ? 0.86 : SPLIT;
      const y = (t: number): number => lerp(HEM + 0.004, top, t);
      const angle = (t: number): number => skirtAngle(side, Math.abs(edge - inward), y(t));
      ribbon(b, (t) => coatPoint(y(t), angle(t), 0.0045), (t) => v(Math.cos(angle(t)), 0, -Math.sin(angle(t))), () => 0.009, 16,
        { cols: 1, skin, color: C.slateDeep, lining: C.slateDeep, thickness: 0.004 });
    }
    const flap = (s: number): number => (side > 0 ? FRONT + 0.55 + s * 0.6 : FRONT - 1.15 + s * 0.6);
    sheet(b, {
      cols: 6, rows: 2, color: C.slateDeep, lining: C.slateDark, thickness: 0.006, stitched: true, skin,
      at: (s, t) => coatPoint(lerp(0.855, 0.9, t) - 0.012 * (side > 0 ? s : 1 - s), flap(s), 0.006),
    });
  }
}

/** A wide belt with an iron buckle, the ring of drain keys on the left and a stoppered water glass on the right. */
function belt(b: MeshBuilder, rig: Rig): void {
  loft(b, torsoRings(rig, [[1.012, 0.112, 0.083, 0], [1.022, 0.11, 0.082, 0], [1.06, 0.102, 0.076, 0.001]], C.belt, 0.022), { segments: 24, capStart: true, capEnd: true, stitched: true });
  const hold = torsoSkin(rig, 1.035);
  const at = trunkPoint(1.036, FRONT, 0.026);
  const corners = [v(-0.03, -0.026, 0), v(0.03, -0.026, 0), v(0.03, 0.026, 0), v(-0.03, 0.026, 0)];
  corners.forEach((p, i) => {
    loft(b, [p, corners[(i + 1) % 4]!].map((c) => ({ p: at.clone().add(c), rx: 0.0058, rz: 0.0058, color: C.iron, skin: hold })),
      { segments: 8, capStart: true, capEnd: true, spacing: 1 });
  });
  keys(b, rig);
  gaugeGlass(b, rig);
}

/** Two long iron keys for gully grates, on a ring. */
function keys(b: MeshBuilder, rig: Rig): void {
  const skin = coatSkin(rig, v(0.14, 0.93, 0.04), 1);
  const top = coatPoint(0.99, FRONT + 1.2, 0.022);
  torus(b, top, v(0, 1, 0), trunkOut(0.99, FRONT + 1.2).cross(v(0, 1, 0)), 0.022, 0.0042, C.iron, skin, 16);
  const side = trunkOut(0.99, FRONT + 1.2).cross(v(0, 1, 0)).normalize();
  for (const [lean, length] of [[-0.25, 0.12], [0.22, 0.095]] as const) {
    const from = top.clone().add(v(0, -0.02, 0));
    const to = from.clone().add(side.clone().multiplyScalar(lean * length)).add(v(0, -length, 0)).add(trunkOut(0.99, FRONT + 1.2).multiplyScalar(0.014));
    loft(b, [from, to].map((p) => ({ p, rx: 0.0042, rz: 0.0042, color: C.iron, skin })), { segments: 8, capStart: true, capEnd: true, spacing: 0.03 });
    loft(b, [-0.016, 0.016].map((d) => ({ p: to.clone().addScaledVector(side, d), rx: 0.0048, rz: 0.0048, color: C.ironDeep, skin })),
      { segments: 8, side: v(0, 1, 0), capStart: true, capEnd: true, spacing: 1 });
  }
}

/** The stoppered glass of the last storm's water: the one thing about them that shines. */
function gaugeGlass(b: MeshBuilder, rig: Rig): void {
  const angle = FRONT - 1.05;
  const skin = coatSkin(rig, v(-0.14, 0.94, 0.05), -1);
  const at = coatPoint(0.955, angle, 0.03);
  const ring = (y: number, r: number, color: number, glow = 0) => ({ p: v(at.x, at.y + y, at.z), rx: r, rz: r, color, skin, glow });
  loft(b, [ring(-0.05, 0.008, C.iron), ring(-0.042, 0.017, C.iron), ring(-0.036, 0.0155, C.glass, 0.8), ring(0.022, 0.0155, C.glass, 0.8),
    ring(0.028, 0.018, C.iron), ring(0.042, 0.018, C.iron), ring(0.048, 0.008, C.belt)], { segments: 12, capStart: true, capEnd: true, spacing: 0.02 });
  ellipsoid(b, v(at.x, at.y + 0.056, at.z), 0.009, 0.01, 0.009, C.ironDeep, skin, 8, 6);
  loft(b, [v(at.x, at.y + 0.04, at.z), coatPoint(1.04, angle, 0.02)].map((p, i) => ({ p, rx: 0.006, rz: 0.003, color: C.belt, skin: i ? rigid(B.spine1) : skin })),
    { segments: 8, capStart: true, capEnd: true, spacing: 1 });
}

export function coat(b: MeshBuilder, rig: Rig): void {
  upper(b, rig);
  skirt(b, rig);
  back(b, rig);
  belt(b, rig);
}

/** Behind: the seam down the middle, the pleat below the belt, and a half belt held by two buttons. */
function back(b: MeshBuilder, rig: Rig): void {
  const skin = (p: Vector3): Skin => torsoSkin(rig, p.y);
  ribbon(b, (t) => trunkPoint(lerp(1.06, 1.3, t), BACK, 0.021), () => v(0, 0, -1), () => 0.005, 8,
    { cols: 1, skin, color: C.slateDark, lining: C.slateDark, thickness: 0.004 });
  // A box pleat down the closed panel.
  ribbon(b, (t) => coatPoint(lerp(SPLIT, 0.99, t), BACK, 0.01), () => v(0, 0, -1), (t) => lerp(0.026, 0.014, t), 14,
    { cols: 2, skin: (p) => coatSkin(rig, p, 1), color: C.slateDeep, lining: C.slateDeep, thickness: 0.005, stitched: true });
  const round = (t: number): number => BACK + (t - 0.5) * 1.7;
  ribbon(b, (t) => trunkPoint(1.13, round(t), 0.024), (t) => trunkOut(1.13, round(t)), () => 0.015, 12,
    { cols: 2, skin, color: C.slateDeep, lining: C.slateDeep, thickness: 0.006, stitched: true });
  for (const s of [-1, 1]) button(b, rig, 1.13, BACK + s * 0.72, 0.031, 0.012);
}
