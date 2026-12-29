import type { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { torsoSkin } from '../body';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import type { Rig } from '../rig';
import { ribbon } from '../sheet';
import { ellipsoid, loft, mixSkin, rod, torus, v } from '../shapes';
import type { Ring } from '../shapes';
import { BACK, FRONT, trunkNormal, trunkOut, trunkPoint } from './build';
import { MARLO_COLOURS as C } from './colours';
import { LAMP, ROOT } from './lamp';
import type { LampBones } from './lamp';

/** Leather round the chest and over the right shoulder, and the iron plate the arm is bolted to. */
function harness(b: MeshBuilder, rig: Rig): void {
  const skin = (p: Vector3): Skin => torsoSkin(rig, p.y);
  const round = (t: number): number => BACK + t * Math.PI * 2;
  ribbon(b, (t) => trunkPoint(1.245, round(t), 0.022), (t) => trunkOut(1.245, round(t)), () => 0.027, 30,
    { cols: 2, skin, color: C.strap, lining: C.horn, thickness: 0.012, stitched: true });
  const buckle = trunkPoint(1.245, FRONT, 0.028);
  const s = torsoSkin(rig, 1.245);
  torus(b, buckle, v(1, 0, 0), v(0, 1, 0), 0.034, 0.007, C.brass, s, 20);
  rod(b, buckle.clone().add(v(-0.03, 0, 0.004)), buckle.clone().add(v(0.016, 0, 0.008)), 0.004, 0.004, C.brass, s, 8);

  // Over the right shoulder, from the belt to the plate, outside the brace.
  const over: readonly (readonly [number, number])[] = [[1.245, 1.16], [1.37, 1.14], [1.445, 1.2], [1.49, 1.57], [1.45, 1.95], [1.38, 2.35]];
  const way = (t: number): [number, number] => {
    const k = Math.min(over.length - 2, Math.floor(t * (over.length - 1)));
    const f = t * (over.length - 1) - k;
    return [lerp(over[k]![0], over[k + 1]![0], f), FRONT - lerp(over[k]![1], over[k + 1]![1], f)];
  };
  ribbon(b, (t) => trunkPoint(...way(t), 0.008), (t) => trunkNormal(...way(t)), () => 0.02, 24,
    { cols: 2, skin, color: C.strap, lining: C.horn, thickness: 0.01, stitched: true });

  const z = ROOT.z + 0.042;
  const plate = (y: number, rx: number, rz: number): Ring => ({ p: v(0, y, z), rx, rz, color: C.iron, skin: torsoSkin(rig, y), power: 4.5 });
  loft(b, [plate(1.26, 0.06, 0.014), plate(1.28, 0.084, 0.022), plate(1.37, 0.078, 0.022), plate(1.39, 0.054, 0.014)], { segments: 24, capStart: true, capEnd: true });
  for (const [x, y] of [[-0.058, 1.285], [0.058, 1.285], [-0.052, 1.365], [0.052, 1.365]] as const) {
    ellipsoid(b, v(x, y, z - 0.023), 0.011, 0.011, 0.008, C.brass, torsoSkin(rig, y), 8, 6);
  }
}

/** The flat oil tank low on the back, banded in iron, with its filler and round gauge. */
function tank(b: MeshBuilder, rig: Rig): void {
  const skin = torsoSkin(rig, 1.14);
  const z = -0.232;
  const ring = (y: number, rx: number, rz: number, color: number): Ring => ({ p: v(0, y, z), rx, rz, color, skin, power: 3.4 });
  loft(b, [ring(1.03, 0.09, 0.035, C.brassDeep), ring(1.05, 0.135, 0.056, C.brass), ring(1.13, 0.146, 0.062, C.brass), ring(1.21, 0.135, 0.056, C.brass),
    ring(1.232, 0.09, 0.035, C.brassDeep)], { segments: 24, capStart: true, capEnd: true, spacing: 0.03 });
  for (const x of [-0.098, 0.098]) {
    const band: Ring[] = [1.038, 1.06, 1.205, 1.226].map((y, i) => ({
      p: v(x, y, z - (i === 0 || i === 3 ? 0.02 : 0.05)), rx: 0.016, rz: 0.012, color: C.iron, skin, power: 3,
    }));
    loft(b, band, { segments: 8, capStart: true, capEnd: true, spacing: 0.04 });
  }
  rod(b, v(0.07, 1.215, z), v(0.07, 1.255, z), 0.024, 0.024, C.iron, skin, 12);
  ellipsoid(b, v(0.07, 1.262, z), 0.032, 0.015, 0.032, C.brass, skin, 12, 7);

  const face = v(0, 1.128, z - 0.07);
  const x = v(-1, 0, 0);
  const y = v(0, 1, 0);
  rod(b, v(0, 1.128, z - 0.04), face, 0.055, 0.055, C.brassDeep, skin, 24);
  ellipsoid(b, face, 0.05, 0.05, 0.008, C.dial, skin, 18, 7);
  torus(b, face.clone().add(v(0, 0, -0.005)), x, y, 0.054, 0.01, C.brass, skin, 20);
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * (0.2 + i * 0.15);
    ellipsoid(b, face.clone().add(v(-Math.cos(a) * 0.033, Math.sin(a) * 0.033, -0.008)), 0.004, 0.004, 0.003, C.iron, skin, 6, 5);
  }
  rod(b, face.clone().add(v(0, -0.004, -0.011)), face.clone().add(v(-0.024, 0.024, -0.011)), 0.0055, 0.0015, C.needle, skin, 6);
  ellipsoid(b, face.clone().add(v(0, -0.004, -0.012)), 0.008, 0.008, 0.005, C.iron, skin, 8, 6);
}

/** The oil hose from the tank round the right side of the arm and up into the back of the lamp. */
function hose(b: MeshBuilder, rig: Rig, bones: LampBones): void {
  const points = [v(-0.105, 1.15, -0.265), v(-0.24, 1.12, -0.31), v(-0.43, 1.19, -0.5), v(-0.58, 1.37, -0.76), v(-0.57, 1.6, -0.88), v(LAMP.x, LAMP.y + 0.02, LAMP.z - 0.262)];
  const n = points.length - 1;
  const rings: Ring[] = Array.from({ length: 33 }, (_, i) => {
    const u = (i / 32) * n;
    const k = Math.min(n - 1, Math.floor(u));
    const f = u - k;
    const p0 = points[Math.max(0, k - 1)]!;
    const p1 = points[k]!;
    const p2 = points[k + 1]!;
    const p3 = points[Math.min(n, k + 2)]!;
    const curve = (a: number, c: number, d: number, e: number): number =>
      0.5 * (2 * c + (d - a) * f + (2 * a - 5 * c + 4 * d - e) * f * f + (3 * c - a - 3 * d + e) * f * f * f);
    const p = v(curve(p0.x, p1.x, p2.x, p3.x), curve(p0.y, p1.y, p2.y, p3.y), curve(p0.z, p1.z, p2.z, p3.z));
    // It goes with the back below and with the lamp above, and bends between.
    const up = smoothstep(clamp01((i / 32 - 0.25) / 0.65));
    const skin = mixSkin(torsoSkin(rig, Math.min(p.y, 1.4)), rigid(bones.lamp), up);
    const r = 0.019 + (i % 2) * 0.0022;
    return { p, rx: r, rz: r, color: C.hose, skin };
  });
  loft(b, rings, { segments: 6, capStart: true, capEnd: true, spacing: 1 });
  for (const i of [1, 31]) {
    const to = rings[i + 1]!.p.clone().sub(rings[i - 1]!.p).normalize().multiplyScalar(0.018);
    rod(b, rings[i]!.p.clone().sub(to), rings[i]!.p.clone().add(to), 0.027, 0.027, C.brass, rings[i]!.skin, 12);
  }
}

export function pack(b: MeshBuilder, rig: Rig, bones: LampBones): void {
  harness(b, rig);
  tank(b, rig);
  hose(b, rig, bones);
}
