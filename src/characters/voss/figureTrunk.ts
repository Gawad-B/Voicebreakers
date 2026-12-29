/** What she wears under the jacket: the shirt with its placket, neck band and ruffle, and the corset over it. */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { C } from './build';
import { drop, piping, stud } from './clockwork';
import { creases, folded, seatOn, shade, sheet, thread } from './figureCloth';
import type { Fold, Surface } from './figureCloth';
import { bell, NECKLINE, trunk, trunkSkin } from './figureForm';
import { edgeAngle, hem } from './figureJacket';

const COLS = 14;
const ROWS = 24;
const LOW = 1.115;
const HIGH = NECKLINE - 0.004;

/** The shirt's cloth: loose where it is tucked in, stretched over the bust. */
const shirtAt: Surface = (h, a, off = 0) => trunk(h, a, 0.0035 + off + 0.006 * smoothstep((h - 1.151) / 0.01) * bell(Math.max(0, h - 1.168), 0.018) * (1 - smoothstep((Math.abs(a) - 0.3) / 0.12)));

const SHIRT_FOLDS: readonly Fold[] = [
  // One broad shade under the bust from each side, and the pull upward from the belt.
  [0.84, 1.256, -0.1, 1.234, 0.046, 0.002, 0.012], [-0.84, 1.25, -0.14, 1.235, 0.034, 0.002, -0.009],
  [0.42, 1.145, 0.2, 1.212, 0.018, 0.003, 0.005], [-0.22, 1.145, -0.42, 1.205, 0.017, 0.003, -0.004],
  // From the collar down over the breast.
  [-0.4, 1.4, -0.22, 1.322, 0.013, 0.002, 0.004],
];

const middle = new Vector3();

function shirt(b: MeshBuilder): void {
  sheet(b, {
    nu: COLS, nv: ROWS, color: C.shirt,
    at: (i, j) => {
      const h = lerp(LOW, HIGH, j / ROWS);
      // Narrow beside the arms, where the jacket moves with them, and closed round the root of the neck.
      const side = edgeAngle(h) + (h > 1.33 ? 0.07 + 0.3 * smoothstep((h - 1.44) / 0.07) : 0.16);
      const a = lerp(-side, side, i / COLS);
      const calm = shirtAt(h, a);
      const { press } = folded(SHIRT_FOLDS, a, h, 0.115);
      // The jacket's edges and the collar lie over it; from her right the light comes in under the edge.
      const edge = (edgeAngle(h) - Math.abs(a)) * 0.12 - (a > 0 ? 0.004 : 0.012);
      return {
        p: calm.clone().addScaledVector(middle.set(0, h, 0).sub(calm).normalize(), press), calm,
        paint: shade(Math.min(edge, 1.418 + 0.05 * Math.abs(a) - h)), skin: trunkSkin(h),
      };
    },
  });
  // The placket: a strip laid on, a drawn line down each side, and the buttons.
  const heights = Array.from({ length: 13 }, (_, k) => lerp(1.13, 1.405, k / 12));
  sheet(b, {
    nu: 3, nv: 12, color: C.shirt,
    at: (i, j) => {
      const h = heights[j]!;
      const p = shirtAt(h, 0, i === 0 || i === 3 ? 0.0005 : 0.0022);
      p.x = [-0.0125, -0.0105, 0.0105, 0.0125][i]!;
      return { p, calm: shirtAt(h, p.x / 0.1), paint: shade(1.418 - h), skin: trunkSkin(h) };
    },
  });
  creases(b, shirtAt, SHIRT_FOLDS, 0.115, (h) => trunkSkin(h), C.shirt, 0.0034);
  for (const x of [-0.0118, 0.0118]) {
    const line: Surface = (h, a, off = 0) => shirtAt(h, 0, off).setX(x + a * 0.1);
    thread(b, line, heights.map((h) => [h, 0] as const), 0.0016, (p) => trunkSkin(p.y), C.haft, 0.0044);
  }
  for (const h of [1.366, 1.302, 1.238, 1.176]) stud(b, seatOn(shirtAt, h, 0, 0.004, trunkSkin(h)), 0.0058);
}

/** The neckcloth lies on the chest; only where it is tied it goes a little with the neck. */
const throatSkin = (y: number): Skin => [B.spine3, B.neck, 0.3 * smoothstep((y - 1.432) / 0.02)];

/** Round the neck from its root to under the jaw, by an angle from the front. */
const bandAt: Surface = (y, a, off = 0) => {
  const k = smoothstep((y - 1.437) / 0.045);
  const c = Math.cos(a);
  return new Vector3(Math.sin(a) * (lerp(0.0545, 0.0382, k) + off), y - (1 - k) * 0.006 * c, -0.0185 + 0.0045 * k + c * (lerp(0.0545, 0.0445, k) + off));
};

function neckBand(b: MeshBuilder): void {
  sheet(b, {
    nu: 26, nv: 4, closed: true, loose: true, color: C.shirt,
    at: (i, j) => {
      const a = (i * Math.PI * 2) / 26;
      // It reaches down inside the shirt and turns with the neck, so that no skin shows when she looks up out of a bend.
      // Lower at the nape, where it would come through the collar in a deep bend.
      const top = 1.496 - 0.028 * smoothstep(clamp01(-Math.cos(a) * 1.2));
      const y = lerp(1.412, top, j / 4);
      const p = bandAt(y, a);
      return { p, paint: shade((Math.cos(a) - 0.25) * 0.04), skin: rigid(B.neck) };
    },
    back: { thickness: 0.003, color: C.shirt, paint: () => 0.2 },
  });
  ruffle(b);
  // The gem at the throat: a gold oval, and a small drop from it.
  const seat = seatOn(bandAt, 1.477, 0, 0.005, rigid(B.neck));
  stud(b, seat, 0.0105);
  drop(b, { ...seat, at: seat.at.clone().add(new Vector3(0, -0.02, 0.012)), skin: rigid(B.neck) }, 0.018);
}

interface Tier { top: number; low: number; narrow: number; wide: number; aside: number; off: number; waves: number; phase: number }

/** The neckcloth under the throat: two uneven tiers of soft cloth, gathered at the band and falling open to both sides. */
const TIERS: readonly Tier[] = [
  { top: 1.46, low: 1.366, narrow: 0.044, wide: 0.088, aside: 0.005, off: 0.001, waves: 4.2, phase: 0.2 },
  { top: 1.468, low: 1.416, narrow: 0.042, wide: 0.118, aside: -0.005, off: 0.0055, waves: 5, phase: 2.2 },
];

function ruffle(b: MeshBuilder): void {
  const [cols, rows] = [24, 4];
  const held = b.line;
  b.line = 0.6;
  for (const tier of TIERS) {
    const wave = (u: number): number => Math.sin(u * Math.PI * tier.waves + tier.phase);
    /** Across from her right to her left and up from the hem, both 0 to 1. */
    const cloth = (u: number, t: number, swell: number): Vector3 => {
      const open = 1 - t;
      const x = (u - 0.5) * lerp(tier.wide, tier.narrow, t ** 0.7) + tier.aside * open;
      // Longest a little beside the middle, short at both ends.
      const low = tier.low + 0.095 * Math.abs(u - 0.5 - tier.aside * 14) ** 1.7 + 0.004 * wave(u + 0.07);
      const y = lerp(low, tier.top, t);
      const p = trunk(Math.min(y, 1.45), x / 0.085, 0.0045 + tier.off);
      // From the chest it runs back up to the band, where it is tied.
      const z = lerp(p.z, bandAt(y, x / 0.05, 0.004 + tier.off).z, smoothstep((t - 0.35) / 0.65));
      return p.set(x, y, z + 0.0055 * Math.min(1, open * 1.6) * swell * wave(u));
    };
    sheet(b, {
      nu: cols, nv: rows, loose: true, color: C.shirt,
      at: (i, j) => {
        const p = cloth(i / cols, j / rows, 1);
        return { p, calm: cloth(i / cols, j / rows, 0.3), skin: throatSkin(p.y) };
      },
      back: { thickness: 0.0022, color: C.shirt, paint: () => 0.2 },
    });
    // Drawn from the hem up toward the knot, one in each hollow, by metres across and up.
    const high = tier.top - tier.low;
    const folds: Fold[] = [];
    for (let u = (1.5 - tier.phase / Math.PI) / tier.waves; u < 0.97; u += 2 / tier.waves) {
      folds.push([u * tier.wide, 0.03 * high, lerp(0.5, u, 0.8) * tier.wide, 0.86 * high, 0.013, 0, 0.002 * Math.sign(u - 0.5)]);
    }
    creases(b, (h, a, off = 0) => {
      const p = cloth(a / tier.wide, h / high, 1);
      return p.setZ(p.z + off);
    }, folds, 1, (_h, _a, p) => throatSkin(p.y), C.shirt, 0.002);
  }
  b.line = held;
}

/** How high the corset reaches at an angle: low in front of the shirt, under the jacket at the sides and behind. */
const corsetTop = (a: number): number => 1.149 + 0.1 * smoothstep((Math.abs(a) - 0.5) / 0.1);
const corsetAt: Surface = (h, a, off = 0) => trunk(h, a, 0.0085 + off);

const CORSET_FOLDS: readonly Fold[] = [
  [0.74, 1.152, 1.5, 1.166, 0.01, 0.002, 0.003], [-0.72, 1.158, -1.4, 1.148, 0.01, 0.002, 0.003], [1.9, 1.15, 2.6, 1.17, 0.011, 0.002, 0.003],
];

function corset(b: MeshBuilder): void {
  const cols = 36;
  sheet(b, {
    nu: cols, nv: 7, closed: true, color: C.corset,
    at: (i, j) => {
      // Close together where the upper edge climbs.
      const a = (i * Math.PI * 2) / cols;
      const turn = a > Math.PI ? a - Math.PI * 2 : a;
      const h = lerp(1.095, corsetTop(turn), j / 7);
      const calm = corsetAt(h, turn);
      const { press } = folded(CORSET_FOLDS, turn, h, 0.1);
      // The jacket's lower edge throws its shade on it.
      const jacket = hem(turn) - 0.018 - h;
      return {
        p: calm.clone().addScaledVector(middle.set(0, h, 0).sub(calm).normalize(), press), calm,
        paint: shade(jacket), skin: trunkSkin(h),
      };
    },
  });
  creases(b, corsetAt, CORSET_FOLDS, 0.1, (h) => trunkSkin(h), C.corset);
  // Gold down both front edges and the middle of the back, and two stitched seams with a thin gold line at the sides.
  for (const s of [1, -1]) {
    const line = (a: number, top: number, off: number) => [1.1, 1.118, 1.136, 1.154, 1.172, 1.19].map((h) => Math.min(h, top))
      .map((h) => ({ p: corsetAt(h, s * a, off), skin: trunkSkin(h) }));
    piping(b, line(0.56, 1.2, 0.002), 0.002);
    for (const a of [1.12, 2.35]) thread(b, corsetAt, [1.12, 1.145, 1.17, 1.2].map((h) => [h, s * a] as const), 0.0026, (p) => trunkSkin(p.y), C.gold, 0.0018);
  }
  piping(b, [1.12, 1.145, 1.17, 1.2, 1.23].map((h) => ({ p: corsetAt(h, Math.PI, 0.001), skin: trunkSkin(h) })), 0.0019);
}

export function underclothes(b: MeshBuilder): void {
  shirt(b);
  neckBand(b);
  corset(b);
}
