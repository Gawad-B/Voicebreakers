/**
 * His apron of heavy green canvas: a bib over breast and belly, the band that ties it, and the long skirt that hangs from the
 * belly to the shins, slit below the knees. The skirt swings on four spring chains, two in each half.
 */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep, wrapAngle } from '../../core/math';
import { B, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import type { ChainSpec } from '../springs';
import { creases, folded, seatOn, shade, sheet } from '../voss/figureCloth';
import type { Dot, Fold, Surface } from '../voss/figureCloth';
import { bell, curves } from '../voss/figureForm';
import { C } from './build';
import { drape } from './figureDrape';
import type { Halves } from './figureDrape';
import { band, boneButton, sewn, shadow } from './figureFittings';
import { squared, trunk, trunkSkin } from './figureForm';
import { onShirt, RADIUS, shirtSkin } from './figureShirt';

/** The canvas of the bib lies on the shirt. */
const BIB = 0.0085;
const BIB_TOP = 1.37;
/** How far round him the bib reaches, by the height: narrow at the breast, all of the front at the band. */
const EDGE = curves([[1.05, 1.4], [1.085, 1.33], [1.115, 1.17], [1.15, 0.96], [1.19, 0.76], [1.23, 0.62], [1.28, 0.54], [1.33, 0.505], [BIB_TOP, 0.485]]);

const bibAt: Surface = (h, a, off = 0) => onShirt(h, wrapAngle(a), BIB + off).calm;

/** Long pulls from the two buttons to the belly, and from the ends of the band. */
const BIB_FOLDS: readonly Fold[] = [
  [0.4, 1.335, 0.13, 1.215, 0.022, 0.003, 0.006], [-0.4, 1.335, -0.17, 1.225, 0.021, 0.003, -0.006],
  [1.12, 1.106, 0.56, 1.168, 0.026, 0.004, -0.008], [-1.12, 1.106, -0.6, 1.16, 0.026, 0.004, 0.008],
];

const middle = new Vector3();

function bib(b: MeshBuilder): void {
  const [cols, rows] = [22, 15];
  sheet(b, {
    nu: cols, nv: rows, loose: true, color: C.apron,
    at: (i, j): Dot => {
      const h = lerp(1.05, BIB_TOP, (j / rows) ** 0.92);
      const u = (i / cols) * 2 - 1;
      // It sags a little between the buttons.
      const y = h - 0.012 * (1 - u * u) * smoothstep((h - 1.25) / 0.08);
      const a = u * EDGE(h, 1);
      const calm = bibAt(y, a);
      const { press } = folded(BIB_FOLDS, a, y, RADIUS);
      // The belly's own shade lies over the band, broad in the middle; the beard's reaches down to the bib's edge.
      const belly = y - 1.112 + 0.03 * (Math.abs(a) / 1.2) ** 2;
      const side = (1.02 - Math.abs(a - 0.12)) * 0.16;
      return { p: calm.clone().addScaledVector(middle.set(0, y, 0).sub(calm).normalize(), press), calm, paint: shade(Math.min(belly, side)), skin: shirtSkin(y, a) };
    },
    back: { thickness: 0.006, color: C.apron, hem: C.apronEdge, paint: () => 0.2, only: (i, j) => j > rows - 3 || i < 2 || i > cols - 3 },
  });
  creases(b, bibAt, BIB_FOLDS, RADIUS, (h, a) => shirtSkin(h, a), C.apron, 0.0024);
  // The turned edge, sewn down two fingers' breadths in.
  const heights = Array.from({ length: 10 }, (_, k) => lerp(1.1, BIB_TOP - 0.02, k / 9));
  const inset = (h: number): number => EDGE(h, 1) - 0.02 / RADIUS;
  const top = Array.from({ length: 7 }, (_, k) => {
    const u = 1 - (k / 6) * 2;
    return [BIB_TOP - 0.02 - 0.012 * (1 - u * u), u * inset(BIB_TOP)] as const;
  });
  sewn(b, bibAt, [...heights.map((h) => [h, inset(h)] as const), ...top.slice(1), ...[...heights].reverse().slice(1).map((h) => [h, -inset(h)] as const)], 0.0022,
    (_, h, a) => shirtSkin(h, a), 0.003);
}

/** The band: a little lower in front, where the belly hangs over it. */
const bandLine = (a: number): number => 1.075 - 0.007 * Math.cos(a);
/** What the band lies on: the trousers' top, and in front the bib. */
const waist: Surface = (h, a, off = 0) => trunk(h, wrapAngle(a), off);
const bandSkin = (h: number): Skin => trunkSkin(h);

function waistBand(b: MeshBuilder): void {
  const path = Array.from({ length: 45 }, (_, k) => lerp(-Math.PI, Math.PI, k / 44)).map((a) => [bandLine(a), a] as const);
  band(b, waist, {
    path, half: 0.023, thick: 0.007, color: C.apronEdge, skin: (h) => bandSkin(h),
    off: (t) => 0.0205 + 0.0075 * smoothstep((1.5 - Math.abs(t - 0.5) * Math.PI * 2) / 0.4),
  });
  for (const s of [1, -1]) {
    sewn(b, waist, path.filter((_, k) => k % 2 === 0).map(([h, a]) => [h + s * 0.0165, a] as const), 0.0018, (_, h) => bandSkin(h), 0.0295 - 0.0005);
  }
}

/** The left strap, by the way along it: from its button over the shoulder and across the back to the other side of the band. */
const STRAP = curves([
  [0, 1.335, 0.4], [0.06, 1.37, 0.44], [0.14, 1.418, 0.52], [0.2, 1.46, 0.6], [0.27, 1.515, 0.74], [0.33, 1.555, 0.96], [0.39, 1.577, 1.3], [0.44, 1.58, 1.66], [0.49, 1.566, 2.0],
  [0.54, 1.538, 2.28], [0.6, 1.495, 2.52], [0.68, 1.425, 2.77], [0.76, 1.35, 2.99], [0.84, 1.27, 3.24], [0.92, 1.18, 3.55], [1, 1.082, 3.9],
]);

function straps(b: MeshBuilder): void {
  const rows = 26;
  const linen: Surface = (h, a, off = 0) => onShirt(h, wrapAngle(a), off).calm;
  for (const side of SIDES) {
    const s = sideSign(side);
    const path = Array.from({ length: rows + 1 }, (_, k) => [STRAP(k / rows, 1), s * STRAP(k / rows, 2)] as const);
    band(b, linen, {
      path, half: 0.024, thick: 0.0065, color: C.apronEdge, skin: (h, a) => shirtSkin(h, wrapAngle(a)),
      // Over the bib in front; and behind, the one from his left lies on the other.
      off: (t) => 0.0085 + 0.0075 * smoothstep((0.1 - t) / 0.04) + (s > 0 ? 0.0075 * bell(t - 0.806, 0.075) : 0),
    });
    boneButton(b, seatOn(linen, 1.346, s * 0.41, 0.0168, shirtSkin(1.346, s * 0.41)), 0.0145);
  }
}

/** The skirt: `u` runs from the middle (0) to the edge at his left (1) or right (-1), heights as at rest. */
const ROOT = 1.045;
const KNEE = 0.66;
const HEM = 0.42;
const TOP = 1.072;
/** Below this the two halves part. */
const SLIT = 0.602;
const REACH = 1.42;
/** Where across the chains hang. */
const INNER = 0.13;
const OUTER = 0.96;

const start = new Vector3();
/** Waves that open toward the hem: the height of the cloth between -1 and 1. The two halves are not alike. */
const wave = (u: number): number => 0.75 * Math.cos(u * 8.6 + 0.5) + 0.35 * Math.cos(u * 15.5 - 1.2);

/** The skirt's canvas, `off` metres out. */
function skirtAt(u: number, y: number, swell: number, off = 0): Vector3 {
  const a = u * REACH;
  trunk(TOP, a, 0.0175 + off, start);
  const t = clamp01((TOP - y) / (TOP - HEM));
  const [s, c] = [Math.sin(a), Math.cos(a)];
  // It falls straight from the belly, and only at his sides a little outward.
  const round = 0.029 * t ** 1.25 * swell * wave(u);
  const x = squared(s, 2.15) * (0.318 + round + off);
  const z = 0.004 + squared(c, 2.15) * (0.282 + round + off) - 0.03 * (1 - c);
  const ease = smoothstep(t * 1.05);
  const p = new Vector3(lerp(start.x, x, ease), y, lerp(start.z, z, ease));
  // Where it leaves the band it is pushed out by the belly.
  p.z += 0.016 * bell(y - 0.97, 0.07) * Math.max(0, c);
  // The two corners of the slit fall a little open.
  const open = smoothstep((SLIT - y) / 0.17) * bell(u, 0.16);
  p.x += Math.sign(u) * 0.014 * open;
  p.z += 0.012 * open;
  p.y -= 0.012 * t * bell(u, 0.2) - 0.012 * t * smoothstep((Math.abs(u) - 0.75) / 0.25);
  return p;
}

const skirtOn: Surface = (y, u, off = 0) => skirtAt(u, y, 1, off);

const COLS = 19;
const HEIGHTS: readonly number[] = [HEM, 0.4275, 0.45, 0.485, 0.522, 0.56, SLIT, 0.631, KNEE, 0.692, 0.74, 0.79, 0.84, 0.89, 0.935, 0.975, 1.01, ROOT, TOP];

function skirt(b: MeshBuilder, rig: Rig): { chains: ChainSpec[]; skin: (u: number, y: number, half?: number) => Skin } {
  const halves: Halves = { L: [], R: [] };
  const made = SIDES.map((side) => {
    const s = sideSign(side);
    const [inner, outer] = [INNER, OUTER].map((u) => {
      const [p0, p1, end] = [ROOT, KNEE, HEM].map((y) => skirtAt(s * u, y, 0)) as [Vector3, Vector3, Vector3];
      return { bones: addChain(rig, B.hips, [p0, p1]), end, middles: [p0.clone().add(p1), p1.clone().add(end)] };
    }) as [Hung, Hung];
    return { side, inner, outer };
  });
  const bones = Object.fromEntries(made.map(({ side, inner, outer }) => [side, { inner: inner.bones, outer: outer.bones }])) as Record<Side, { inner: number[]; outer: number[] }>;
  /** `half` tells on which side of the slit a point in the middle lies. */
  const skin = (u: number, y: number, half = Math.sign(u) || 1): Skin => {
    if (y > ROOT + 1e-6) return trunkSkin(y);
    const level = y > KNEE + 1e-6 ? 0 : 1;
    const aside = Math.abs(u);
    const [own, mate] = half > 0 ? [bones.L, bones.R] : [bones.R, bones.L];
    if (aside >= INNER) return [own.inner[level]!, own.outer[level]!, clamp01((aside - INNER) / (OUTER - INNER))];
    const share = lerp(0.5 + aside / INNER / 2, 1, smoothstep((KNEE - y) / (KNEE - SLIT)));
    return [mate.inner[level]!, own.inner[level]!, share];
  };
  for (const { side } of made) canvas(b, side, skin);
  hollows(b, skin);
  const chains = made.flatMap(({ side, inner, outer }): ChainSpec[] => {
    const across = outer.middles.map((m, k) => m.clone().sub(inner.middles[k]!));
    // Heavy cloth: its own weight counts for as much as the shape it was cut in.
    const hung = { stiffness: 0.007, damping: 0.84, gravity: 20, maxAngle: 1.8, keep: { side: 1, slack: 0.7 } } as const;
    return [{ bones: inner.bones, end: inner.end, ...hung, cover: drape(outer.bones[0]!, side, across, halves) }, { bones: outer.bones, end: outer.end, ...hung }];
  });
  return { chains, skin };
}
interface Hung { bones: number[]; end: Vector3; middles: Vector3[] }

/** Hollows of the waves, from a point up in the cloth to their width at the hem: where across, how high they begin, how wide they end, how they lean. */
const HOLLOWS: readonly (readonly [u: number, top: number, wide: number, lean: number])[] = [
  [0.3, 0.93, 0.07, -0.07], [0.8, 0.97, 0.085, -0.06], [0.55, 0.7, 0.045, 0.03], [-0.13, 0.76, 0.045, 0.05], [-0.42, 0.7, 0.055, 0.05], [-0.68, 0.96, 0.065, 0.05], [-0.93, 0.85, 0.06, 0.05],
];
/** Metres across for one `u`. */
const WIDE = 0.43;

function hollows(b: MeshBuilder, skin: (u: number, y: number, half?: number) => Skin): void {
  for (const [u, top, wide, lean] of HOLLOWS) {
    const heights = [...HEIGHTS.filter((y) => y < top - 0.012), top];
    // The hem is of the paler side of the canvas, in the shade as well.
    shadow(b, heights.length - 1, 2, (_, j) => (j < 2 ? C.apronEdge : C.apron), (_, k, j) => {
      const y = heights[j]!;
      const t = (top - y) / (top - HEM);
      const x = u + lean * (1 - t) + 0.008 * Math.sin(t * 7 + u * 9) + ((k * 2 - 1) * Math.max(0.0006, (wide / 2) * t ** 0.8)) / WIDE;
      return { p: skirtAt(x, y, 1, 0.0034), calm: skirtAt(x, y, 0.25), skin: skin(x, y) };
    });
  }
}

/** Under the band and the belly the canvas lies in shade. */
const underBelly = (u: number, y: number): number => shade(1.036 - y + 0.006 * Math.cos(u * 11));

function canvas(b: MeshBuilder, side: Side, skin: (u: number, y: number, half?: number) => Skin): void {
  const s = sideSign(side);
  const rows = HEIGHTS.length - 1;
  // A narrow column along both edges for what is turned over there.
  const us = Array.from({ length: COLS + 1 }, (_, i) => (i === 0 ? 0 : i === 1 ? 0.026 : i === COLS ? 1 : lerp(0.026, 0.965, (i - 1) / (COLS - 2))));
  const at = (i: number, j: number, swell: number): Vector3 => {
    const y = HEIGHTS[j]!;
    const p = skirtAt(s * Math.max(us[i]!, 1e-5), y, swell);
    if (i === 0 && y >= SLIT) p.x = 0;
    return p;
  };
  sheet(b, {
    nu: COLS, nv: rows, flip: s < 0, loose: true, color: (_, j) => (j < 2 ? C.apronEdge : C.apron),
    at: (i, j) => ({ p: at(i, j, 1), calm: at(i, j, 0.25), paint: underBelly(s * us[i]!, HEIGHTS[j]!), skin: skin(s * us[i]!, HEIGHTS[j]!, s) }),
    beyond: (i, j) => {
      if (i >= 0 || j < 0 || j > rows || HEIGHTS[j]! < SLIT) return undefined;
      const p = at(1, j, 0.25);
      return p.setX(-p.x);
    },
    back: { thickness: 0.0055, color: C.apron, hem: C.apronEdge, paint: () => 0.2 },
  });
  const on = (_: Vector3, y: number, u: number): Skin => skin(u, y, s);
  // The turned hem and the edges are sewn down; above the slit a seam joins the halves.
  const hem = Array.from({ length: 17 }, (_, k) => [0.4555, s * lerp(0.03, 0.965, k / 16)] as const);
  sewn(b, skirtOn, hem, 0.0024, on, 0.0045);
  sewn(b, skirtOn, HEIGHTS.filter((y) => y > 0.45 && y < 1.04).map((y) => [y, s * 0.952] as const), 0.002, on, 0.0045);
  sewn(b, skirtOn, HEIGHTS.filter((y) => y > 0.45 && y <= SLIT + 0.01).map((y) => [y, s * 0.036] as const), 0.002, on, 0.0045);
  if (s > 0) sewn(b, skirtOn, HEIGHTS.filter((y) => y >= SLIT && y < 1.04).map((y) => [y, 0.002] as const), 0.0024, on, 0.0045);
}

/** Where things sewn on the skirt lie, and the bones they go with. */
export interface Skirt { on: Surface; skin: (u: number, y: number, half?: number) => Skin }

export function apron(b: MeshBuilder, rig: Rig): { chains: ChainSpec[]; skirt: Skirt } {
  bib(b);
  const { chains, skin } = skirt(b, rig);
  waistBand(b);
  straps(b);
  return { chains, skirt: { on: skirtOn, skin } };
}
