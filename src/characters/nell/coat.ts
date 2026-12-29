import { Vector3 } from 'three';
import { clamp01, lerp } from '../../core/math';
import { chainSkin, torsoSkin } from '../body';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import { ribbon, sheet } from '../sheet';
import { ellipsoid, loft, rod, torus, v } from '../shapes';
import type { Ring } from '../shapes';
import type { ChainSpec } from '../springs';
import { BACK, FRONT, trunkPoint } from './build';
import { NELL_COLOURS as C } from './colours';
import { BELT, COLLAR, HEM, RAIL, coatAngle, coatPoint, coatSkin } from './coatShape';

const out = (y: number, a: number): Vector3 => coatPoint(y, a, 0.05).sub(coatPoint(y, a, 0)).normalize();

/** The velvet itself, its turned-back front edges and the gold band above the fringe. */
function curtain(b: MeshBuilder, rig: Rig): void {
  const skin = (p: Vector3): Skin => coatSkin(rig, p);
  sheet(b, {
    cols: 76, rows: 20, color: C.red, lining: C.redDeep, thickness: 0.007, skin,
    at: (s, t) => {
      const y = lerp(HEM, COLLAR, t);
      return coatPoint(y, coatAngle(s, y), 0);
    },
  });
  for (const s of [0, 1]) {
    const y = (t: number): number => lerp(HEM, COLLAR - 0.004, t);
    ribbon(b, (t) => coatPoint(y(t), coatAngle(Math.abs(s - 0.008), y(t)), 0.004), (t) => out(y(t), coatAngle(s, y(t))),
      () => 0.012, 18, { cols: 2, skin, color: C.redDeep, lining: C.redDeep, thickness: 0.007 });
  }
  ribbon(b, (t) => coatPoint(HEM + 0.016, coatAngle(t, HEM), 0.003), (t) => out(HEM + 0.016, coatAngle(t, HEM)),
    () => 0.011, 64, { cols: 1, skin, color: C.gold, lining: C.goldDeep, thickness: 0.004 });
}

/** One strand of the fringe, or of a tassel: a little club of thread. */
function strand(b: MeshBuilder, from: Vector3, to: Vector3, radius: number, color: number, skin: Skin): void {
  const ring = (t: number, r: number): Ring => ({ p: from.clone().lerp(to, t), rx: r, rz: r, color, skin });
  loft(b, [ring(0, radius * 0.6), ring(0.75, radius), ring(1, radius * 0.45)], { segments: 4, capEnd: true, spacing: 1 });
}

function fringe(b: MeshBuilder, rig: Rig): void {
  const count = 60;
  b.line = 0.3;
  for (let i = 0; i <= count; i++) {
    const a = coatAngle(i / count, HEM);
    const top = coatPoint(HEM + 0.006, a, -0.002);
    const tip = coatPoint(HEM, a, 0.002).add(v(0, -0.036 - 0.006 * (i % 2), 0));
    strand(b, top, tip, 0.0042, i % 2 ? C.gold : C.goldDeep, coatSkin(rig, top));
  }
  b.line = 1;
}

/** A tassel hanging from `top` on a bone of its own. */
function tassel(b: MeshBuilder, rig: Rig, parent: number, top: Vector3, lean: Vector3, size: number): ChainSpec {
  const [bone] = addChain(rig, parent, [top]);
  const skin = rigid(bone!);
  const down = lean.clone().normalize();
  const at = (d: number): Vector3 => top.clone().addScaledVector(down, d * size);
  ellipsoid(b, at(0.014), 0.013 * size, 0.014 * size, 0.013 * size, C.gold, skin, 10, 7);
  torus(b, at(0.027), v(1, 0, 0), v(0, 0, 1), 0.0085 * size, 0.0035 * size, C.goldDeep, skin, 10);
  const u = v(1, 0, 0).cross(down).normalize();
  const w = down.clone().cross(u);
  b.line = 0.3;
  for (let i = 0; i < 9; i++) {
    const a = (Math.PI * 2 * i) / 9;
    const tip = at(0.075 + 0.006 * (i % 3)).addScaledVector(u, Math.cos(a) * 0.015 * size).addScaledVector(w, Math.sin(a) * 0.015 * size);
    strand(b, at(0.028), tip, 0.0052 * size, i % 3 ? C.gold : C.goldDeep, skin);
  }
  b.line = 1;
  return { bones: [bone!], end: at(0.08), stiffness: 0.06, damping: 0.86, gravity: 5, maxAngle: 1 };
}

/** The rail the curtain is gathered on, across her shoulders, with its rings and a tassel at each end. */
function rail(b: MeshBuilder, rig: Rig): ChainSpec[] {
  const skin = torsoSkin(rig, RAIL);
  const from = 0.22;
  const at = (t: number, lift: number): Vector3 => trunkPoint(RAIL, lerp(from, Math.PI - from, t), 0.02 + lift);
  const steps = 10;
  for (let i = 0; i < steps; i++) rod(b, at(i / steps, 0.005), at((i + 1) / steps, 0.005), 0.0055, 0.0055, C.brass, skin, 6);
  for (let i = 1; i < 8; i++) {
    const t = i / 8;
    const along = at(t + 0.02, 0).sub(at(t - 0.02, 0)).normalize();
    const n = trunkPoint(RAIL, lerp(from, Math.PI - from, t), 0.1).sub(at(t, 0)).normalize();
    torus(b, at(t, 0.004).add(v(0, -0.004, 0)), v(0, 1, 0), n.cross(along).cross(along).normalize(), 0.01, 0.0028, C.goldDeep, skin, 12);
  }
  return [1, -1].map((s) => {
    const end = at(s > 0 ? 0 : 1, 0.008);
    ellipsoid(b, end, 0.011, 0.011, 0.011, C.brass, skin, 10, 7);
    return tassel(b, rig, B.spine3, end.clone().add(v(s * 0.008, -0.006, 0)), v(s * 0.35, -1, -0.15), 0.95);
  });
}

/** A twisted gold rope: three strands wound round each other. */
function rope(b: MeshBuilder, path: (t: number) => Vector3, rows: number, radius: number, skinAt: (p: Vector3, t: number) => Skin, turns: number): void {
  const rings: Ring[] = Array.from({ length: rows + 1 }, (_, i) => {
    const t = i / rows;
    const p = path(t);
    return { p, rx: radius, rz: radius, color: C.gold, skin: skinAt(p, t), fold: 0.3, turn: t * turns };
  });
  loft(b, rings, { segments: 9, side: v(0, 1, 0), capStart: true, capEnd: true, spacing: 1 });
}

/** The rope belt, knotted in front of her right hip, with two ends that swing. */
function belt(b: MeshBuilder, rig: Rig): ChainSpec[] {
  const knotAt = FRONT - 0.42;
  const around = (t: number): Vector3 => {
    const a = knotAt + t * Math.PI * 2;
    const gap = Math.atan2(Math.sin(a - FRONT), Math.cos(a - FRONT));
    const p = Math.abs(gap) < 0.55 ? trunkPoint(BELT, a, 0.014) : coatPoint(BELT, a, 0.007);
    // Across the opening it lies on the black top and climbs back onto the velvet.
    const near = clamp01((Math.abs(gap) - 0.4) / 0.3);
    return p.lerp(coatPoint(BELT, a, 0.007), near);
  };
  rope(b, around, 64, 0.0095, (p) => torsoSkin(rig, p.y), 150);
  const knot = around(0).add(v(0, -0.004, 0.012));
  const hold = torsoSkin(rig, BELT);
  ellipsoid(b, knot, 0.022, 0.019, 0.017, C.gold, hold, 12, 8);
  torus(b, knot, v(0.8, 0.6, 0), v(0, 0, 1), 0.017, 0.007, C.goldDeep, hold, 14);

  const chains: ChainSpec[] = [];
  for (const [side, length] of [[-1, 0.21], [1, 0.27]] as const) {
    const top = knot.clone().add(v(side * 0.01, -0.012, 0.004));
    const mid = top.clone().add(v(side * 0.02 - 0.012, -length * 0.5, 0.038));
    const end = mid.clone().add(v(side * 0.012 - 0.004, -length * 0.5, 0.004));
    const bones = addChain(rig, B.hips, [top, mid]);
    const skinAt = (t: number): Skin => chainSkin(t, B.hips, [[bones[0]!, 0.08], [bones[1]!, 0.5]], 0.12);
    const path = (t: number): Vector3 => top.clone().lerp(mid, t).lerp(mid.clone().lerp(end, t), t);
    rope(b, path, 12, 0.0072, (_, t) => skinAt(t), 30);
    const last = rigid(bones[1]!);
    ellipsoid(b, end, 0.012, 0.013, 0.012, C.goldDeep, last, 10, 7);
    b.line = 0.3;
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8;
      strand(b, end, end.clone().add(v(Math.cos(a) * 0.013, -0.052 - 0.007 * (i % 2), Math.sin(a) * 0.013)), 0.0048, i % 2 ? C.gold : C.goldDeep, last);
    }
    b.line = 1;
    chains.push({ bones, end: end.clone().add(v(0, -0.05, 0)), stiffness: 0.06, damping: 0.89, gravity: 5, maxAngle: 0.8, keep: { side: 1, slack: 0.2 } });
  }
  return chains;
}

/** The stage-curtain coat with all its gold. */
export function coat(b: MeshBuilder, rig: Rig): ChainSpec[] {
  curtain(b, rig);
  fringe(b, rig);
  // A low collar that lies open round the high neck of the top.
  const skin = torsoSkin(rig, COLLAR);
  sheet(b, {
    cols: 30, rows: 3, color: C.redDeep, lining: C.red, thickness: 0.006, skin: () => skin,
    at: (s, t) => {
      const a = BACK + (s - 0.5) * (Math.PI * 2 - 1.7);
      return trunkPoint(COLLAR, a, 0.014).lerp(v(Math.cos(a) * 0.052, 1.198 - 0.008 * Math.sin(a), -0.012 - Math.sin(a) * 0.05), t);
    },
  });
  return [...rail(b, rig), ...belt(b, rig)];
}
