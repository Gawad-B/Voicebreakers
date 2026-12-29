/** The sleeves of her coat, set into its arm holes, and their wide cuffs turned back so that the black lining shows. */
import { Vector3 } from 'three';
import { lerp, smoothstep } from '../../core/math';
import { B, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import type { MeshBuilder } from '../meshBuilder';
import { creases, folded, shade, sheet, thread } from '../voss/figureCloth';
import type { Dot, Fold, Surface } from '../voss/figureCloth';
import { bell, curves } from '../voss/figureForm';
import { C } from './build';
import { HOLE_ROWS, holePoint } from './figureCoat';
import { arm, armSkin, hang, SHOULDER, unhang } from './figureForm';

const ROUND = HOLE_ROWS * 2;
/** Rows of the sleeve's head, from the hole to the plain round of the arm. */
const HEAD_ROWS = 6;
const HEAD = 0.082;
/** Metres from the shoulder: closer where the elbow bends. */
const LOWER = [0.108, 0.134, 0.158, 0.178, 0.195, 0.21, 0.224, 0.238, 0.254, 0.274, 0.298, 0.322, 0.342] as const;

/** How far the sleeve stands off the arm: slim above, wider toward the cuff. */
const FULL = curves([[0, 0.0085], [0.08, 0.0095], [0.16, 0.0105], [0.224, 0.012], [0.28, 0.0155], [0.33, 0.0205], [0.42, 0.028]]);
/** Below, where cloth hangs from an outstretched arm, it is fuller. */
const fullness = (t: number, a: number): number => FULL(t, 1) + (0.003 + 0.007 * smoothstep((t - 0.24) / 0.1)) * Math.max(0, -Math.sin(a)) ** 2;

/** By the angle from the front (the inside of the elbow) to the top, and the metres from the shoulder. */
const FOLDS: Record<Side, readonly Fold[]> = {
  L: [
    [-1.3, 0.066, 0.5, 0.13, 0.022, 0.0035, 0.008], [-1.9, 0.07, -3.4, 0.14, 0.021, 0.0035, -0.008],
    [-0.5, 0.216, 0.9, 0.19, 0.015, 0.004, 0.004], [-0.4, 0.232, 0.95, 0.256, 0.015, 0.004, -0.004], [2.6, 0.24, 3.6, 0.21, 0.013, 0.003, 0.003], [2.3, 0.33, 1.5, 0.27, 0.016, 0.003, 0.004],
  ],
  R: [
    [-1.25, 0.07, 0.6, 0.122, 0.021, 0.0035, 0.008], [-1.95, 0.066, -3.5, 0.132, 0.022, 0.0035, -0.008],
    [-0.45, 0.212, 0.95, 0.182, 0.015, 0.004, 0.004], [-0.5, 0.229, 0.85, 0.249, 0.015, 0.004, -0.004], [2.5, 0.236, 3.5, 0.204, 0.013, 0.003, 0.003], [0.6, 0.33, 1.4, 0.275, 0.016, 0.003, -0.004],
  ],
};
/** The side that looks down when the arm is stretched out. */
const UNDERSIDE: readonly Fold[] = [[-1.65, 0.5, -1.5, 0.0, 0.065]];
const RADIUS = 0.045;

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

/** For her left side: the sleeve without its folds, and how much of the upper arm is in it. */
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
    nu: ROUND, nv: HEAD_ROWS + LOWER.length, closed: true, flip: s > 0, loose: true, color: C.red,
    at: (i, j): Dot => {
      const { p: at, share } = calmAt(i, j);
      const along = at.x - SHOULDER.x;
      const a = j >= HEAD_ROWS ? evenAngle(i) : lerp(holeAngles[i]!, evenAngle(i), smoothstep(j / HEAD_ROWS));
      const { d } = folded(UNDERSIDE, a, along, RADIUS);
      const { press } = folded(FOLDS[side], a, along, RADIUS);
      const p = at.clone().addScaledVector(axis.set(0, SHOULDER.y - at.y, SHOULDER.z - at.z).normalize(), press * Math.min(1, j / 4));
      return { p: mirror(p), calm: mirror(at), paint: shade(Math.min(d, 0.3 - along)), skin: j > HEAD_ROWS ? armSkin(side, along) : [B.spine3, upperOf(side), share] };
    },
  });
  const cloth: Surface = (h, a, off = 0) => mirror(arm(h, a, fullness(h, a) + off));
  creases(b, cloth, FOLDS[side], RADIUS, (h) => armSkin(side, h), C.red, 0.002);
  // The seam where it is set in, but not under the arm. By the number of the point round the hole.
  const seam: Surface = (h, k, off = 0) => {
    const [i, t] = [Math.floor(k), k - Math.floor(k)];
    const p = holePoint(i % ROUND).lerp(holePoint((i + 1) % ROUND), t);
    p.x += h + off * 0.8;
    p.y += off * 0.7 * Math.max(0, (p.y - 1.1) / 0.06);
    p.z += off * Math.sign(p.z + 0.012) * 0.8;
    unhang(p, 0.5);
    return p.setX(p.x * s);
  };
  thread(b, seam, Array.from({ length: ROUND - 5 }, (_, k) => [0, k + 3] as const), 0.0018, () => [B.spine3, upperOf(side), 0.5], C.ink, 0.0025);
}

/**
 * The cuff, by the place along the arm, how far it stands off the arm and the colour of what follows: out from under the sleeve,
 * over its braid down to the mouth, round the edge, and back up inside, where it ends in the dark.
 */
const CUFF: readonly (readonly [along: number, off: number, color: number])[] = [
  [0.333, 0.0165, C.lining], [0.322, 0.0275, C.gold], [0.324, 0.032, C.gold], [0.332, 0.0338, C.lining], [0.352, 0.0362, C.lining], [0.378, 0.0385, C.lining],
  [0.402, 0.0398, C.lining], [0.408, 0.0375, C.redDeep], [0.407, 0.0335, C.lining], [0.385, 0.0285, C.lining], [0.34, 0.012, C.lining], [0.335, -0.0245, C.lining],
];

function cuff(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const cols = 20;
  sheet(b, {
    nu: cols, nv: CUFF.length - 1, closed: true, flip: s > 0, loose: true, color: (_, j) => CUFF[j]![2],
    at: (i, j) => {
      const [along, off] = CUFF[j]!;
      const a = (i * Math.PI * 2) / cols;
      // It slants a little and gapes below, where the cloth hangs.
      const open = j > 0 && j < CUFF.length - 2 ? 1 : 0;
      const p = arm(along + open * (0.005 * Math.cos(a + 0.6 * s) - 0.006 * Math.sin(a)), a, off + open * (0.007 * Math.max(0, -Math.sin(a)) + 0.0014 * Math.sin(a * 3 + s)));
      p.x *= s;
      const under = (Math.sin(a + 0.1) + 0.55) * 0.05;
      return { p, paint: j < 1 ? 0.2 : j > 8 ? 0 : j > 6 ? 0.5 : shade(under), skin: armSkin(side, along) };
    },
  });
  // One dent in the turned cloth.
  const on: Surface = (h, a, off = 0) => {
    const p = arm(h, a, 0.036 + 0.5 * (h - 0.35) * 0.16 + off + 0.007 * bell(a + Math.PI / 2, 0.8));
    return p.setX(p.x * s);
  };
  creases(b, on, [[0.35, 0.336, 0.6, 0.385, 0.011, 0, 0.002], [2.6, 0.392, 2.3, 0.348, 0.01, 0, 0.002]], 0.06, (h) => armSkin(side, h), C.lining, 0.0028);
}

export function sleeves(b: MeshBuilder): void {
  for (const side of SIDES) {
    sleeve(b, side);
    cuff(b, side);
  }
}
