/** The wide sleeves, set into the shirt's arm holes and rolled up in two soft turns above the elbow, and the bare arm down to the bark. */
import { Vector3 } from 'three';
import { lerp, smoothstep } from '../../core/math';
import { B, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import type { MeshBuilder } from '../meshBuilder';
import { creases, folded, shade, sheet } from '../voss/figureCloth';
import type { Dot, Fold, Surface } from '../voss/figureCloth';
import { bell, curves } from '../voss/figureForm';
import { C } from './build';
import { sewn } from './figureFittings';
import { arm, armSkin, hang, SHOULDER, SKIN_END, unhang } from './figureForm';
import { HOLE_ROWS, holePoint } from './figureShirt';

const ROUND = HOLE_ROWS * 2;
/** Rows of the sleeve's head, from the hole to the plain round of the arm this far down. */
const HEAD_ROWS = 7;
const HEAD = 0.105;
const LENGTH = 0.245;
const LOWER_ROWS = 7;

/** How far the sleeve stands off the arm: wide, and fullest just above the roll that gathers it. */
const FULL = curves([[0, 0.008], [0.06, 0.009], [0.12, 0.012], [0.18, 0.016], [0.215, 0.02], [0.235, 0.018], [0.25, 0.012]]);
const fullness = (t: number, angle: number): number => FULL(t, 1) + 0.008 * bell(t - 0.2, 0.05) * Math.max(0, -Math.sin(angle)) ** 2;

/** By the angle from the front (the inside of the elbow) to the top, and the metres from the shoulder. */
const FOLDS: Record<Side, readonly Fold[]> = {
  L: [
    // From the armpit round the front and behind, and up out of the roll.
    [-1.3, 0.09, 0.75, 0.175, 0.036, 0.006, 0.014], [-1.9, 0.1, -3.5, 0.19, 0.034, 0.006, -0.014],
    [0.2, 0.238, 0.9, 0.13, 0.026, 0.005, 0.006], [2.4, 0.238, 1.9, 0.12, 0.026, 0.005, -0.006], [-1.0, 0.238, -0.55, 0.16, 0.022, 0.004, 0.004],
  ],
  R: [
    [-1.2, 0.095, 0.85, 0.165, 0.035, 0.006, 0.013], [-1.95, 0.095, -3.6, 0.18, 0.034, 0.006, -0.014],
    [0.35, 0.238, 1.05, 0.14, 0.025, 0.005, 0.006], [2.6, 0.238, 2.05, 0.13, 0.026, 0.005, -0.006], [-0.9, 0.238, -0.4, 0.168, 0.022, 0.004, 0.004],
  ],
};
/** The side that looks down when the arm hangs out. */
const UNDERSIDE: readonly Fold[] = [[-1.65, 0.42, -1.5, 0.0, 0.11]];
/** Turns angles round the arm into metres. */
const RADIUS = 0.09;

const across = new Vector3();

/** Round the arm the sleeve's columns start at the armpit, as the hole does. */
const evenAngle = (i: number): number => -Math.PI / 2 + (i * Math.PI * 2) / ROUND;

/** The angle at which each point of the hole looks at the arm. */
const holeAngles: readonly number[] = Array.from({ length: ROUND }, (_, i) => {
  const p = unhang(holePoint(i), 1);
  const a = Math.atan2(p.y - SHOULDER.y, p.z - SHOULDER.z);
  return i > HOLE_ROWS && a < 0 ? a + Math.PI * 2 : a;
});

const upperOf = (side: Side): number => (side === 'L' ? B.upperArmL : B.upperArmR);

function sleeve(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const mirror = (p: Vector3): Vector3 => p.setX(p.x * s);
  const rowAt = (j: number): number => lerp(HEAD, LENGTH, (j - HEAD_ROWS) / LOWER_ROWS);
  const angleAt = (i: number, j: number): number => (j >= HEAD_ROWS ? evenAngle(i) : lerp(holeAngles[i]!, evenAngle(i), smoothstep(j / HEAD_ROWS)));
  /** Still for his left side. */
  const calm = (i: number, j: number): { p: Vector3; share: number } => {
    const a = evenAngle(i);
    if (j >= HEAD_ROWS) return { p: arm(rowAt(j), a, fullness(rowAt(j), a)), share: 1 };
    const t = j / HEAD_ROWS;
    const hole = holePoint(i);
    const end = hang(arm(HEAD, a, fullness(HEAD, a)));
    const top = 0.5 + 0.5 * Math.sin(a);
    // Over the shoulder it swings out round, under the arm it goes straight across.
    const turn = hang(arm(0.014, a, 0.012)).lerp(hole.clone().lerp(end, 0.5), 1 - smoothstep(top * 1.6));
    const p = hole.multiplyScalar((1 - t) ** 2).addScaledVector(turn, 2 * t * (1 - t)).addScaledVector(end, t * t);
    const share = 0.5 + 0.5 * smoothstep(t * 1.25);
    return { p: unhang(p, share), share };
  };
  sheet(b, {
    nu: ROUND, nv: HEAD_ROWS + LOWER_ROWS, closed: true, flip: s > 0, loose: true, color: C.linen,
    at: (i, j): Dot => {
      const { p: at, share } = calm(i, j);
      const along = at.x - SHOULDER.x;
      const { d } = folded(UNDERSIDE, angleAt(i, j), along, RADIUS);
      const { press } = folded(FOLDS[side], angleAt(i, j), along, RADIUS);
      const p = at.clone().addScaledVector(across.set(0, SHOULDER.y - at.y, SHOULDER.z - at.z).normalize(), press * Math.min(1, j / 4));
      return {
        p: mirror(p), calm: mirror(at), paint: shade(Math.min(d, LENGTH - 0.008 - along)),
        skin: j >= HEAD_ROWS ? armSkin(side, along) : [B.spine3, upperOf(side), share],
      };
    },
  });
  const cloth: Surface = (h, a, off = 0) => mirror(arm(h, a, fullness(h, a) + off));
  creases(b, cloth, FOLDS[side], RADIUS, (h) => armSkin(side, h), C.linen, 0.0026);
}

/** The seam where the sleeve is set in, drawn on its first row. */
function armHole(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  // By the number of the point round the hole; "up" is out along the arm.
  const on: Surface = (h, k, off = 0) => {
    const [i, t] = [Math.floor(k), k - Math.floor(k)];
    const p = holePoint(i % ROUND).lerp(holePoint((i + 1) % ROUND), t);
    p.x += h + off * 0.8;
    p.y += off * 0.7 * Math.max(0, (p.y - 1.47) / 0.1);
    p.z += off * Math.sign(p.z + 0.03) * 0.8;
    unhang(p, 0.5);
    return p.setX(p.x * s);
  };
  // Not under the arm, where nobody sees it.
  sewn(b, on, Array.from({ length: ROUND - 5 }, (_, k) => [0, k + 3] as const), 0.0024, () => [B.spine3, upperOf(side), 0.5], 0.004);
}

/**
 * The end of the sleeve rolled up twice, by the place along the arm and how far it stands off: from inside the cloth over
 * the broad upper turn, into the groove, over the narrow lower one and round its mouth to the skin.
 */
const ROLL: readonly (readonly [along: number, off: number])[] = [
  [0.244, 0.008], [0.2425, 0.019], [0.247, 0.0255], [0.258, 0.028], [0.27, 0.0265], [0.2765, 0.0215], [0.279, 0.0175], [0.283, 0.021], [0.291, 0.0225], [0.299, 0.0195], [0.303, 0.0125], [0.299, 0.003],
];

function rolled(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const cols = 24;
  const at = (i: number, j: number): Vector3 => {
    const [along, off] = ROLL[j]!;
    const a = (i * Math.PI * 2) / cols;
    // Rolled by hand: it slants, one turn is fuller on top, and it hangs a little away from the arm below.
    const slant = 0.007 * Math.cos(a + 0.5 * s) + 0.002 * Math.sin(a * 3 + s);
    const p = arm(along + slant * (j > 6 ? 0.7 : 1), a, off + 0.0022 * Math.sin(a * 2 + j * 0.35 + s) * (off > 0.012 ? 1 : 0) + 0.004 * Math.max(0, -Math.sin(a)));
    return p.setX(p.x * s);
  };
  sheet(b, {
    nu: cols, nv: ROLL.length - 1, closed: true, flip: s > 0, loose: true, color: C.linen,
    at: (i, j) => {
      const a = (i * Math.PI * 2) / cols;
      const under = (Math.sin(a + 0.1) + 0.62) * 0.06;
      return { p: at(i, j), paint: j < 2 || j === 6 || j > 9 ? 0.2 : shade(under), skin: armSkin(side, ROLL[j]![0]) };
    },
  });
  // Where the linen was gathered, short pulls run over the turn.
  const cloth: Surface = (h, a, off = 0) => {
    const p = arm(h + 0.007 * Math.cos(a + 0.5 * s), a, 0.0265 + off + 0.004 * Math.max(0, -Math.sin(a)));
    return p.setX(p.x * s);
  };
  for (const a of [0.3, 1.5, 2.5, 3.6]) sewn(b, cloth, [[0.2475, a], [0.258, a + 0.1], [0.268, a + 0.12]], 0.0024, (_, h) => armSkin(side, h), 0.0035);
}

function bareArm(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const rows = 9;
  sheet(b, {
    nu: 22, nv: rows, closed: true, flip: s > 0, color: C.skin,
    at: (i, j) => {
      const a = (i * Math.PI * 2) / 22;
      const t = lerp(0.284, SKIN_END, j / rows);
      const p = arm(t, a);
      p.x *= s;
      // The roll's shade, the underside, and the hollow beside the point of the elbow.
      const under = (Math.abs(Math.atan2(Math.sin(a + 1.6), Math.cos(a + 1.6))) - 0.7) * 0.06;
      return { p, paint: shade(Math.min(t - 0.311 - 0.007 * Math.cos(a), under)), skin: armSkin(side, t) };
    },
  });
  const skin: Surface = (h, a, off = 0) => {
    const p = arm(h, a, off);
    return p.setX(p.x * s);
  };
  creases(b, skin, [[-0.5, 0.342, 0.6, 0.336, 0.009, 0, 0.003], [2.7, 0.325, 3.6, 0.334, 0.01, 0, 0.004]], 0.06, (h) => armSkin(side, h), C.skin, 0.0012);
}

export function sleeves(b: MeshBuilder): void {
  for (const side of SIDES) {
    sleeve(b, side);
    armHole(b, side);
    rolled(b, side);
    bareArm(b, side);
  }
}
