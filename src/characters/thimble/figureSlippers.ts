/** Grey felt slippers: soft, cut from two pieces with a seam over the instep, the edge turned over once, a sole of darker felt. */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { chainSkin } from '../body';
import { B, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { shade, sheet, thread } from '../voss/figureCloth';
import type { Dot } from '../voss/figureCloth';
import { C } from './build';
import { CUT, foot, footSkin, onFoot } from './figureFoot';
import { tube } from './figureKit';

const FELT = 0.0042;
const ROUND = 18;
const FROM = 1.75;
const CUTS: readonly number[] = [FROM, 2.2, 2.7, 3.3, 4, 4.8, 5.6, 6.4, 7.2, 8, 8.8, 9.5, 10.1, 10.6, 11, 11.01];

/** Forward of the instep the opening reaches a little further down. */
const rim = (a: number): number => FROM + 0.55 * Math.max(0, Math.cos(a)) ** 2;

function upper(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const place = (cut: number, a: number, off = FELT): Vector3 => {
    if (cut > 11) return new Vector3(s * CUT(11, 6), 0.018, 0.1565);
    const p = foot(cut, a, off);
    return p.setX(p.x * s);
  };
  const cutAt = (i: number, j: number): number => (j < 3 ? lerp(rim(angle(i)), CUTS[3]!, j / 3) : CUTS[j]!);
  const angle = (i: number): number => (i * Math.PI * 2) / ROUND;
  const dot = (cut: number, a: number): Dot => {
    const p = place(cut, a);
    // On the inside, low over the sole, and one soft dent where the toes bend.
    const inner = 0.014 - 0.03 * Math.max(0, -Math.sin(a));
    const bend = cut > 6 ? Math.abs(cut - 7.5 + 0.6 * Math.abs(Math.sin(a))) * 0.016 - 0.0028 + 0.02 * Math.max(0, -Math.cos(a)) : 1;
    return { p, paint: shade(Math.min(inner, bend, p.y - 0.017)), skin: footSkin(side, cut, p) };
  };
  sheet(b, { nu: ROUND, nv: CUTS.length - 1, closed: true, flip: s > 0, color: C.felt, at: (i, j) => dot(cutAt(i, j), angle(i)) });

  // The turned edge, a soft roll.
  const n = 20;
  const line = Array.from({ length: n + 1 }, (_, k) => {
    const a = (k * Math.PI * 2) / n;
    return place(rim(a) + 0.12, a, FELT + 0.0008);
  });
  const heart = line.slice(0, n).reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(n);
  tube(b, {
    line, radius: (j) => 0.0066 + 0.0008 * Math.sin(j * 1.9), round: 6, color: C.felt, skin: (j) => footSkin(side, rim((j * Math.PI * 2) / n), line[j]!),
    out: (j) => line[j]!.clone().sub(heart), paint: (i) => (i === 4 || i === 3 ? 0.2 : 1),
  });

  const on = onFoot(side);
  const skin = (p: Vector3, h: number): Skin => footSkin(side, -h, p);
  // The seam from the opening over the instep, and the one that sets the toe piece in.
  thread(b, on, [2.7, 3.4, 4.2, 5, 5.8, 6.6].map((c) => [-c, 0] as const), 0.0024, skin, C.seam, FELT + 0.0016);
  thread(b, on, [-1.75, -1.4, -1, -0.5, 0, 0.5, 1, 1.4, 1.75].map((a) => [-(6.6 - 1.5 * Math.sin(a) ** 2), a] as const), 0.0026, skin, C.seam, FELT + 0.0016);
  // Four coarse stitches across it.
  for (const c of [3.5, 4.3, 5.1, 5.9]) thread(b, on, [[-c, -0.16], [-c + 0.05, 0], [-c, 0.16]], 0.0021, skin, C.seam, FELT + 0.0024);
}

/** The outline of the sole from the heel round the outer side to the toe: forward, and across from its middle line. */
const HALF: readonly (readonly [z: number, across: number])[] = [
  [-0.0635, 0], [-0.0605, 0.0155], [-0.05, 0.028], [-0.03, 0.034], [0, 0.0328], [0.034, 0.0328], [0.064, 0.0372], [0.09, 0.0402], [0.114, 0.0392], [0.134, 0.032], [0.149, 0.0185], [0.1565, 0],
];
const MIDDLE = 0.047;

function sole(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const [ankle, toe] = side === 'L' ? [B.footL, B.toeL] : [B.footR, B.toeR];
  const inside = (z: number): number => 0.94 - 0.24 * Math.exp(-(((z - 0.02) / 0.032) ** 2));
  const line = [...HALF, ...HALF.slice(1, -1).reverse().map(([z, x]) => [z, -x * inside(z)] as const)];
  const cx = (z: number): number => 0.0856 + 0.0042 * smoothstep((z + 0.02) / 0.16);
  const hollow = (z: number): number => 0.003 * clamp01(1.5 - Math.abs(z - 0.018) / 0.021);
  const steps = [[0, 0.93], [0.003, 1], [0.009, 1.01], [0.0125, 0.92]] as const;
  const skin = (z: number): Skin => chainSkin(z, ankle, [[toe, 0.082]], 0.018);
  sheet(b, {
    nu: line.length, nv: steps.length - 1, closed: true, flip: s > 0, color: C.seam,
    at: (i, j) => {
      const [z, x] = line[i]!;
      const [y, share] = steps[j]!;
      return { p: new Vector3(s * (cx(z) + x * share), y + (j < 2 ? hollow(z) : 0), lerp(MIDDLE, z, share)), skin: skin(z), paint: j < 1 ? 0.3 : 1 };
    },
  });
  // Its under side, as strips from edge to edge.
  sheet(b, {
    nu: 1, nv: HALF.length - 1, flip: s < 0, color: C.seam,
    at: (i, j) => {
      const [z, x] = HALF[j]!;
      const wide = (i === 0 ? -inside(z) : 1) * x * 0.93;
      return { p: new Vector3(s * (cx(z) + wide), hollow(z), lerp(MIDDLE, z, 0.93)), skin: skin(z), paint: 0.3 };
    },
  });
}

export function slippers(b: MeshBuilder): void {
  for (const side of SIDES) {
    upper(b, side);
    sole(b, side);
  }
}
