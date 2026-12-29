/** Two stockings that do not match, one striped and one of plain ochre with a darn, and black buckled shoes with a worn sole. */
import { Vector3 } from 'three';
import { smoothstep } from '../../core/math';
import { chainSkin } from '../body';
import { B, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { sweep } from '../voss/clockworkKit';
import { creases, folded, shade, sheet, thread } from '../voss/figureCloth';
import type { Fold, Surface } from '../voss/figureCloth';
import { curves } from '../voss/figureForm';
import { C } from './build';
import { leg, legSkin } from './figureForm';
import { buckle } from './figureKit';

/** A stripe is as high as a row: all of them alike, so that they show the round of the calf. */
const STRIPE = 0.0262;
const TOP = 0.462;
const STOCKING_ROWS = 15;
const COLS = 18;
const INSIDE: readonly Fold[] = [[-1.8, 0.5, -1.5, 0.06, 0.055]];
/** Slipped down a little over the shoe. */
const SLIPPED: readonly Fold[] = [[-1.4, 0.16, 0.5, 0.135, 0.012, 0.002, 0.004], [1.9, 0.15, 3.6, 0.17, 0.013, 0.002, -0.004]];

function stocking(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const on: Surface = (h, a, off = 0) => {
    const p = leg(h, a, 0.003 + off);
    return p.setX(p.x * s);
  };
  sheet(b, {
    nu: COLS, nv: STOCKING_ROWS, closed: true, flip: s > 0, color: side === 'L' ? (_, j) => (j % 2 ? C.cream : C.velvet) : C.ochre,
    at: (i, j) => {
      const [a, y] = [(i * Math.PI * 2) / COLS, TOP - j * STRIPE];
      const angle = a > Math.PI ? a - Math.PI * 2 : a;
      // In the shade of the breeches above.
      return { p: on(y, a, j === 0 ? -0.006 : 0), paint: shade(Math.min(folded(INSIDE, angle, y, 0.06).d, 0.438 - y)), skin: legSkin(side, y) };
    },
  });
  if (side === 'L') return;
  creases(b, on, SLIPPED, 0.045, (h) => legSkin(side, h), C.ochre, 0.0016);
  // The darn: threads down and across, not quite even, in a paler wool.
  const outer: Surface = (h, a, off = 0) => on(h, s * a, off);
  const sewn = (p: Vector3): Skin => legSkin(side, p.y);
  const [y0, a0] = [0.335, s * 0.75];
  for (let k = -2; k <= 2; k++) {
    const d = k * 0.0068;
    const reach = 0.017 - Math.abs(k) * 0.0022;
    thread(b, outer, [[y0 + d, a0 - reach / 0.07], [y0 + d + 0.001 * (k % 2), a0], [y0 + d, a0 + reach / 0.07]], 0.0032, sewn, C.creamDeep, 0.0016);
    thread(b, outer, [[y0 - reach, a0 + d / 0.07], [y0, a0 + (d + 0.001) / 0.07], [y0 + reach, a0 + d / 0.07]], 0.0032, sewn, C.ochreDeep, 0.0022);
  }
}

/**
 * Cuts through the shoe from its mouth to the tip of the toe: number, the point in front or on top (forward, height), the one
 * behind or below, half the width, where across the middle lies, and how flat it is below.
 */
const CUT = curves([
  [0, 0.045, 0.092, -0.0705, 0.088, 0.0445, 0.17, 2.1], [1, 0.057, 0.0885, -0.0775, 0.066, 0.0462, 0.1702, 2.2], [2, 0.071, 0.083, -0.08, 0.045, 0.0472, 0.1705, 2.4],
  [3, 0.088, 0.076, -0.062, 0.032, 0.0475, 0.171, 3], [4, 0.106, 0.069, -0.012, 0.0265, 0.0488, 0.172, 3.6], [5, 0.124, 0.0625, 0.038, 0.018, 0.0508, 0.173, 4],
  [6, 0.14, 0.0575, 0.082, 0.012, 0.052, 0.1742, 4], [7, 0.155, 0.0525, 0.118, 0.0105, 0.0502, 0.1752, 4], [8, 0.1685, 0.0455, 0.146, 0.0105, 0.043, 0.176, 4],
  [9, 0.1795, 0.0355, 0.168, 0.011, 0.0305, 0.1765, 3], [10, 0.1865, 0.02, 0.1845, 0.0125, 0.009, 0.177, 2.2],
]);

const bent = (c: number, power: number): number => Math.sign(c) * Math.abs(c) ** (2 / power);

/** The left shoe by the cut and the angle from in front or on top (0) to the outside (90 degrees). */
function shoe(cut: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const [z0, y0, z1, y1] = [CUT(cut, 1), CUT(cut, 2), CUT(cut, 3), CUT(cut, 4)];
  const half = Math.hypot(z0 - z1, y0 - y1) / 2;
  const low = c < 0 ? CUT(cut, 7) : 2.1;
  const k = bent(c, low) * (1 + off / half);
  return out.set(CUT(cut, 6) + bent(s, low) * (CUT(cut, 5) + off), (y0 + y1) / 2 + (k * (y0 - y1)) / 2, (z0 + z1) / 2 + (k * (z0 - z1)) / 2);
}

/** The mouth, turned in, then the leather to the toe. */
const CUTS: readonly number[] = [0, 0, 0.6, 1.3, 2, 2.7, 3.4, 4.1, 4.8, 5.5, 6.2, 7, 7.8, 8.6, 9.3, 10];

const onFoot = (side: Side, z: number): Skin => chainSkin(z, side === 'L' ? B.footL : B.footR, [[side === 'L' ? B.toeL : B.toeR, 0.112]], 0.024);

function leather(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const foot = rigid(side === 'L' ? B.footL : B.footR);
  const on: Surface = (cut, a, off = 0) => {
    const p = shoe(cut, a, off);
    return p.setX(p.x * s);
  };
  sheet(b, {
    nu: COLS, nv: CUTS.length - 1, closed: true, flip: s > 0, color: C.shoe,
    at: (i, j) => {
      const cut = CUTS[j]!;
      const a = (i * Math.PI * 2) / COLS;
      const p = on(cut, a, j === 0 ? -0.008 : 0);
      if (j === 0) p.y -= 0.012;
      const arch = cut > 2.5 ? (Math.cos(a) + 0.5) * 0.03 : 1;
      // Creased where the toes bend.
      const toes = cut > 3.5 ? Math.abs(cut - 5.3 + 0.8 * Math.abs(Math.sin(a))) * 0.018 - 0.004 + 0.02 * Math.max(0, -Math.cos(a)) : 1;
      return { p, paint: j === 0 ? 0.1 : shade(Math.min(arch, toes)), skin: cut < 2 ? foot : onFoot(side, p.z) };
    },
  });
  // The strap over the instep with its big buckle, and the tongue that stands up behind it.
  sheet(b, {
    nu: 12, nv: 3, flip: s > 0, color: C.shoe,
    at: (i, j) => ({ p: on(2.15 + [0, 0.15, 1.15, 1.3][j]!, (i / 12 - 0.5) * 3.7, j === 0 || j === 3 ? 0.0005 : 0.0042), paint: j === 3 ? 0.2 : 1, skin: foot }),
  });
  sheet(b, {
    nu: 4, nv: 3, loose: true, flip: s > 0, color: C.shoe,
    at: (i, j) => {
      const [u, t] = [(i / 4) * 2 - 1, j / 3];
      const p = on(2.2 - 1.5 * t, u * (0.42 + 0.16 * t), 0.003 + 0.008 * t * t);
      p.y += 0.017 * t * t * (1 - 0.35 * u * u);
      return { p, skin: foot };
    },
    back: { thickness: 0.004, color: C.shoe, paint: () => 0.3 },
  });
  const [u, w] = [on(2.8, s * 0.05).sub(on(2.8, -s * 0.05)).normalize(), on(2.5, 0).sub(on(3.1, 0)).normalize()];
  buckle(b, { at: on(2.8, 0, 0.0068), u, w, skin: foot }, 0.0205, 0.0165, 0.0032);
  // One soft light along the outside of the toe cap.
  const outer: Surface = (cut, a, off = 0) => on(cut, s * a, off);
  thread(b, outer, [6.4, 6.9, 7.4, 7.9, 8.4].map((cut) => [cut, s * 0.62] as const), 0.0055, (p) => onFoot(side, p.z), C.sole, 0.0014);
}

/** Where the sole runs: forward, height of its under side, half the width. It carries the arch from the heel to the ball. */
const SOLE = [[-0.051, 0.026, 0.0385], [-0.022, 0.0225, 0.037], [0.008, 0.0145, 0.0385], [0.038, 0.004, 0.0445], [0.066, 0, 0.0505], [0.096, 0, 0.0525], [0.124, 0, 0.0515], [0.147, 0, 0.0445],
  [0.166, 0, 0.0335], [0.179, 0.001, 0.0195], [0.188, 0.003, 0.006]] as const;

function soleAndHeel(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const across = (z: number): number => 0.1705 + 0.006 * smoothstep((z + 0.03) / 0.19);
  const rings = SOLE.map(([z, y, w]) => ([[1, 0], [1, 1], [-1, 1], [-1, 0]] as const).map(([x, up]) => new Vector3(s * across(z) + x * w, y + up * 0.0125, z)));
  sweep(b, rings, { color: () => C.sole, skin: (i) => onFoot(side, SOLE[i]![0]) });
  // Worn down at the outer edge behind.
  const block = ([[0.046, 0.041, -0.0815, -0.012], [0.022, 0.0395, -0.0805, -0.016], [0, 0.04, -0.082, -0.0155]] as const).map(([y, w, z0, z1]) => {
    const [cx, cut] = [s * 0.1705, 0.014];
    return [[w, z1], [w, z0 + cut], [w - cut, z0], [-w + cut, z0], [-w, z0 + cut], [-w, z1]].map(([x, z]) => new Vector3(cx + x!, y + (y === 0 && x! * s > 0 && z! < -0.05 ? 0.003 : 0), z!));
  });
  sweep(b, block.reverse(), { color: () => C.sole, skin: () => rigid(side === 'L' ? B.footL : B.footR) });
}

export function stockingsAndShoes(b: MeshBuilder): void {
  for (const side of SIDES) {
    stocking(b, side);
    leather(b, side);
    soleAndHeel(b, side);
  }
}
