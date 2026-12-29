/** The sleeves: their left one whole with its turned cuff, the right one torn off at the shoulder over the rolled sleeve of the shirt. */
import { Vector3 } from 'three';
import { lerp, smoothstep } from '../../core/math';
import { B, sideSign } from '../bones';
import type { Side } from '../bones';
import type { MeshBuilder } from '../meshBuilder';
import { creases, folded, seatOn, shade, sheet } from '../voss/figureCloth';
import type { Dot, Fold, Surface } from '../voss/figureCloth';
import { curves } from '../voss/figureForm';
import { C } from './build';
import { HOLE_ROWS, holePoint } from './figureCoat';
import { arm, armSkin, hang, SHOULDER, unhang } from './figureForm';
import { button } from './figureKit';

const ROUND = HOLE_ROWS * 2;
/** Rows of the sleeve's head, from the hole to the plain round of the arm. */
const HEAD_ROWS = 6;
const HEAD = 0.09;
/** Metres from the shoulder: closer where the elbow bends. */
const LOWER = [0.118, 0.148, 0.178, 0.204, 0.226, 0.246, 0.264, 0.281, 0.298, 0.318, 0.342, 0.37, 0.4, 0.425] as const;

/** How far the sleeve stands off the arm. */
const FULL = curves([[0, 0.0085], [0.09, 0.0095], [0.17, 0.0095], [0.27, 0.009], [0.34, 0.009], [0.4, 0.011], [0.52, 0.016]]);
/** Below, where heavy cloth hangs from an outstretched arm, it is a little fuller. */
const fullness = (t: number, a: number): number => FULL(t, 1) + 0.004 * Math.max(0, -Math.sin(a)) ** 2;

/** Of the whole sleeve, by the angle from the front (the inside of the elbow) to the top, and the metres from the shoulder. */
const FOLDS: readonly Fold[] = [
  [-1.3, 0.095, 0.6, 0.18, 0.026, 0.0035, 0.008], [-0.5, 0.266, 1.3, 0.195, 0.024, 0.004, 0.008], [-0.4, 0.286, 1.5, 0.355, 0.024, 0.004, -0.007], [2.5, 0.28, 3.9, 0.23, 0.019, 0.003, 0.005], [2.6, 0.415, 1.7, 0.335, 0.019, 0.003, 0.004],
];
/** The side that looks down when the arm is stretched out. */
const UNDERSIDE: readonly Fold[] = [[-1.65, 0.6, -1.5, 0.0, 0.07]];
const RADIUS = 0.06;

/** Round the arm the sleeve's columns start at the armpit, as the hole does. */
const evenAngle = (i: number): number => -Math.PI / 2 + (i * Math.PI * 2) / ROUND;
/** The angle at which each point of the hole looks at the arm. */
const holeAngles: readonly number[] = Array.from({ length: ROUND }, (_, i) => {
  const p = unhang(holePoint(i), 1);
  const a = Math.atan2(p.y - SHOULDER.y, p.z - SHOULDER.z);
  return i > HOLE_ROWS && a < 0 ? a + Math.PI * 2 : a;
});

const upperOf = (side: Side): number => (side === 'L' ? B.upperArmL : B.upperArmR);
const axis = new Vector3();

/** For their left side: the sleeve without its folds, and how much of the upper arm is in it. */
function calmAt(i: number, j: number): { p: Vector3; share: number } {
  const a = evenAngle(i);
  if (j > HEAD_ROWS) {
    const along = LOWER[j - HEAD_ROWS - 1]!;
    return { p: arm(along, a, fullness(along, a)), share: 1 };
  }
  const t = j / HEAD_ROWS;
  const hole = holePoint(i);
  const end = hang(arm(HEAD, a, fullness(HEAD, a)));
  const top = 0.5 + 0.5 * Math.sin(a);
  // Over the shoulder it swings out round, under the arm it goes straight across.
  const turn = hang(arm(0.008, a, 0.0105)).lerp(hole.clone().lerp(end, 0.5), 1 - smoothstep(top * 1.6));
  const p = hole.multiplyScalar((1 - t) ** 2).addScaledVector(turn, 2 * t * (1 - t)).addScaledVector(end, t * t);
  const share = 0.5 + 0.5 * smoothstep(t * 1.25);
  return { p: unhang(p, share), share };
}

function sleeve(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const mirror = (p: Vector3): Vector3 => p.setX(p.x * s);
  sheet(b, {
    nu: ROUND, nv: side === 'L' ? HEAD_ROWS + LOWER.length : HEAD_ROWS, closed: true, flip: s > 0, loose: true, color: C.velvet,
    at: (i, j): Dot => {
      const { p: at, share } = calmAt(i, j);
      const along = at.x - SHOULDER.x;
      const a = j >= HEAD_ROWS ? evenAngle(i) : lerp(holeAngles[i]!, evenAngle(i), smoothstep(j / HEAD_ROWS));
      const { d } = folded(UNDERSIDE, a, along, RADIUS);
      const { press } = folded(FOLDS, a, along, RADIUS);
      const p = at.clone().addScaledVector(axis.set(0, SHOULDER.y - at.y, SHOULDER.z - at.z).normalize(), press * Math.min(1, j / 4));
      return { p: mirror(p), calm: mirror(at), paint: shade(Math.min(d, 0.408 - along)), skin: j > HEAD_ROWS ? armSkin(side, along) : [B.spine3, upperOf(side), share] };
    },
  });
  if (side === 'R') return;
  const cloth: Surface = (h, a, off = 0) => mirror(arm(h, a, fullness(h, a) + off));
  creases(b, cloth, FOLDS, RADIUS, (h) => armSkin(side, h), C.velvet, 0.002);
}

/**
 * The cuff, by the place along the arm, how far it stands off the arm and the colour of what follows: out from under the sleeve,
 * over its upper edge down to the mouth, round that, and back up inside, where it ends in the dark.
 */
const CUFF: readonly (readonly [along: number, off: number, color: number])[] = [
  [0.424, 0.012, C.velvetDeep], [0.414, 0.0195, C.velvetDeep], [0.417, 0.0235, C.velvetDeep], [0.45, 0.0245, C.velvetDeep], [0.488, 0.0262, C.velvetDeep],
  [0.501, 0.0268, C.velvetDeep], [0.504, 0.024, C.lining], [0.5, 0.02, C.lining], [0.47, 0.013, C.lining], [0.44, -0.014, C.lining],
];

function cuff(b: MeshBuilder): void {
  const cols = 18;
  const slant = (a: number): number => 0.004 * Math.cos(a + 0.6) - 0.004 * Math.sin(a);
  sheet(b, {
    nu: cols, nv: CUFF.length - 1, closed: true, flip: true, loose: true, color: (_, j) => CUFF[j]![2],
    at: (i, j) => {
      const [along, off] = CUFF[j]!;
      const a = (i * Math.PI * 2) / cols;
      const open = j > 0 && j < CUFF.length - 2 ? 1 : 0;
      const p = arm(along + open * slant(a), a, off + open * 0.004 * Math.max(0, -Math.sin(a)));
      return { p, paint: j < 1 ? 0.2 : j > 6 ? 0 : j > 5 ? 0.5 : shade((Math.sin(a + 0.1) + 0.55) * 0.05), skin: armSkin('L', along) };
    },
  });
  // Two buttons on top of the stretched arm: that side looks outward both when it hangs and when it is held before them.
  const seen: Surface = (h, a, off = 0) => arm(0.455 - h, Math.PI / 2 - a, 0.0245 + off);
  for (const h of [0.012, -0.018]) button(b, seatOn(seen, h, 0.35, 0.002, armSkin('L', 0.46)), 0.0072);
}

/** What is left of the right sleeve: tongues of cloth, by the angle of their middle, how long each hangs, half its breadth as an angle and how far its tip runs aside. */
const TONGUES = [[0.1, 0.062, 0.46, 0.25], [0.95, 0.04, 0.42, -0.2], [1.75, 0.072, 0.44, 0.15], [2.6, 0.046, 0.46, 0.3], [3.45, 0.066, 0.44, -0.25], [4.3, 0.04, 0.46, 0.2], [5.3, 0.055, 0.6, -0.2]] as const;

function tongues(b: MeshBuilder): void {
  const [cols, rows] = [4, 4];
  for (const [middle, long, half, lean] of TONGUES) {
    sheet(b, {
      nu: cols, nv: rows, loose: true, color: C.velvet,
      at: (i, j) => {
        const [u, t] = [(i / cols) * 2 - 1, j / rows];
        const along = HEAD - 0.012 + (long + 0.012) * t * (1 - 0.1 * u * u * (1 - t));
        const a = middle + lean * t * t + half * u * (1 - 0.93 * t ** 1.25);
        const p = arm(along, a, fullness(HEAD, a) + 0.0012 + 0.011 * t * t);
        return { p: p.setX(-p.x), paint: shade((Math.sin(a) + 0.75) * 0.05), skin: armSkin('R', along) };
      },
      back: { thickness: 0.004, color: C.lining, hem: C.velvetDeep, paint: () => 0.35 },
    });
  }
}

/** The right sleeve of the shirt, by the place along the arm, how far it stands off, and its shade: full, then rolled up twice above the elbow. */
const ROLLED: readonly (readonly [along: number, off: number, paint: number])[] = [
  [0.078, 0.001, 0.2], [0.09, 0.004, 0.2], [0.112, 0.01, 1], [0.135, 0.0125, 1], [0.16, 0.0125, 1], [0.177, 0.0075, 0.2], [0.178, 0.0125, 1], [0.186, 0.0175, 1], [0.204, 0.018, 1],
  [0.211, 0.0135, 0.2], [0.213, 0.0165, 1], [0.221, 0.02, 1], [0.238, 0.0195, 1], [0.244, 0.014, 0.6], [0.24, 0.006, 0.1], [0.22, -0.003, 0],
];

function shirtSleeve(b: MeshBuilder): void {
  const cols = 20;
  sheet(b, {
    nu: cols, nv: ROLLED.length - 1, closed: true, loose: true, color: C.cream,
    at: (i, j) => {
      const [along, off, paint] = ROLLED[j]!;
      const a = (i * Math.PI * 2) / cols;
      const slant = j > 4 ? 0.006 * Math.cos(a - 0.5) : 0;
      const p = arm(along + slant, a, off + 0.003 * Math.max(0, -Math.sin(a)));
      return { p: p.setX(-p.x), paint: Math.min(paint, shade((Math.sin(a) + 0.6) * 0.06)), skin: armSkin('R', along) };
    },
  });
  const cloth: Surface = (h, a, off = 0) => {
    const p = arm(h, a, 0.012 + off);
    return p.setX(-p.x);
  };
  creases(b, cloth, [[0.2, 0.176, 0.7, 0.12, 0.016, 0, 0.004], [1.7, 0.176, 1.3, 0.115, 0.016, 0, -0.004], [2.7, 0.176, 3.1, 0.125, 0.014, 0, 0.003]], RADIUS, (h) => armSkin('R', h), C.cream, 0.0024);
}

export function sleeves(b: MeshBuilder): void {
  sleeve(b, 'L');
  cuff(b);
  sleeve(b, 'R');
  tongues(b);
  shirtSleeve(b);
}
