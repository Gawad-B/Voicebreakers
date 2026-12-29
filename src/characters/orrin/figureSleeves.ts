/** The sleeves of their coat, set into its arm holes, and the turned cuffs, each held by a strap. */
import { Vector3 } from 'three';
import { lerp, smoothstep } from '../../core/math';
import { B, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import type { MeshBuilder } from '../meshBuilder';
import { creases, folded, seatOn, shade, sheet } from '../voss/figureCloth';
import type { Dot, Fold, Surface } from '../voss/figureCloth';
import { curves } from '../voss/figureForm';
import { C } from './build';
import { HOLE_ROWS, holePoint } from './figureCoat';
import { arm, armSkin, hang, SHOULDER, unhang } from './figureForm';
import { button, strap } from './figureKit';

const ROUND = HOLE_ROWS * 2;
/** Rows of the sleeve's head, from the hole to the plain round of the arm. */
const HEAD_ROWS = 6;
const HEAD = 0.085;
/** Metres from the shoulder: closer where the elbow bends. */
const LOWER = [0.115, 0.148, 0.178, 0.204, 0.226, 0.246, 0.264, 0.281, 0.298, 0.318, 0.342, 0.37, 0.4, 0.425] as const;

/** How far the sleeve stands off the arm. */
const FULL = curves([[0, 0.0085], [0.08, 0.0095], [0.17, 0.0105], [0.277, 0.0115], [0.34, 0.012], [0.4, 0.0135], [0.52, 0.018]]);
/** Below, where heavy cloth hangs from an outstretched arm, it is a little fuller. */
const fullness = (t: number, a: number): number => FULL(t, 1) + 0.004 * Math.max(0, -Math.sin(a)) ** 2;

/** By the angle from the front (the inside of the elbow) to the top, and the metres from the shoulder. */
const FOLDS: Record<Side, readonly Fold[]> = {
  L: [[-1.3, 0.09, 0.6, 0.18, 0.024, 0.0035, 0.008], [-0.5, 0.272, 1.3, 0.2, 0.022, 0.004, 0.008], [-0.4, 0.292, 1.5, 0.36, 0.022, 0.004, -0.007], [2.5, 0.285, 3.9, 0.235, 0.018, 0.003, 0.005], [2.6, 0.415, 1.7, 0.335, 0.018, 0.003, 0.004]],
  R: [[-1.2, 0.095, 0.8, 0.172, 0.024, 0.0035, 0.008], [-0.45, 0.268, 1.4, 0.192, 0.022, 0.004, 0.008], [-0.5, 0.288, 1.3, 0.352, 0.022, 0.004, -0.007], [2.4, 0.28, 3.8, 0.228, 0.018, 0.003, 0.005], [0.5, 0.415, 1.6, 0.34, 0.018, 0.003, -0.004]],
};
/** The side that looks down when the arm is stretched out. */
const UNDERSIDE: readonly Fold[] = [[-1.65, 0.6, -1.5, 0.0, 0.07]];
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
    nu: ROUND, nv: HEAD_ROWS + LOWER.length, closed: true, flip: s > 0, loose: true, color: C.slate,
    at: (i, j): Dot => {
      const { p: at, share } = calmAt(i, j);
      const along = at.x - SHOULDER.x;
      const a = j >= HEAD_ROWS ? evenAngle(i) : lerp(holeAngles[i]!, evenAngle(i), smoothstep(j / HEAD_ROWS));
      const { d } = folded(UNDERSIDE, a, along, RADIUS);
      const { press } = folded(FOLDS[side], a, along, RADIUS);
      const p = at.clone().addScaledVector(axis.set(0, SHOULDER.y - at.y, SHOULDER.z - at.z).normalize(), press * Math.min(1, j / 4));
      return { p: mirror(p), calm: mirror(at), paint: shade(Math.min(d, 0.408 - along)), skin: j > HEAD_ROWS ? armSkin(side, along) : [B.spine3, upperOf(side), share] };
    },
  });
  const cloth: Surface = (h, a, off = 0) => mirror(arm(h, a, fullness(h, a) + off));
  creases(b, cloth, FOLDS[side], RADIUS, (h) => armSkin(side, h), C.slate, 0.002);
}

/**
 * The cuff, by the place along the arm, how far it stands off the arm and the colour of what follows: out from under the sleeve,
 * over its upper edge down to the mouth, round that, and back up inside, where it ends in the dark.
 */
const CUFF: readonly (readonly [along: number, off: number, color: number])[] = [
  [0.424, 0.012, C.slateDeep], [0.414, 0.0195, C.slateDeep], [0.417, 0.0235, C.slateDeep], [0.45, 0.0245, C.slateDeep], [0.488, 0.0262, C.slateDeep],
  [0.501, 0.0268, C.slateDeep], [0.504, 0.024, C.lining], [0.5, 0.02, C.lining], [0.47, 0.013, C.lining], [0.44, -0.014, C.lining],
];

function cuff(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const cols = 18;
  const slant = (a: number): number => 0.004 * Math.cos(a + 0.6 * s) - 0.004 * Math.sin(a);
  const on: Surface = (h, a, off = 0) => {
    const p = arm(h + slant(a), a, 0.0245 + (h - 0.45) * 0.045 + 0.004 * Math.max(0, -Math.sin(a)) + off);
    return p.setX(p.x * s);
  };
  sheet(b, {
    nu: cols, nv: CUFF.length - 1, closed: true, flip: s > 0, loose: true, color: (_, j) => CUFF[j]![2],
    at: (i, j) => {
      const [along, off] = CUFF[j]!;
      const a = (i * Math.PI * 2) / cols;
      const open = j > 0 && j < CUFF.length - 2 ? 1 : 0;
      const p = arm(along + open * slant(a), a, off + open * 0.004 * Math.max(0, -Math.sin(a)));
      p.x *= s;
      return { p, paint: j < 1 ? 0.2 : j > 6 ? 0 : j > 5 ? 0.5 : shade((Math.sin(a + 0.1) + 0.55) * 0.05), skin: armSkin(side, along) };
    },
  });
  // The strap round it, with a button on the back of the arm.
  strap(b, on, { line: () => 0.462, half: 0.0085, off: 0.0045, thick: 0.004, cols, color: C.slate, skin: () => armSkin(side, 0.46) }, s > 0);
  // On top of the stretched arm: that side looks outward both when it hangs and when it is held before them.
  const seen: Surface = (h, a, off = 0) => on(0.462 - h, Math.PI / 2 - s * a, off);
  button(b, seatOn(seen, 0, 0.35, 0.0065, armSkin(side, 0.46)), 0.0072);
}

export function sleeves(b: MeshBuilder): void {
  for (const side of SIDES) {
    sleeve(b, side);
    cuff(b, side);
  }
}
