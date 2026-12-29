/** The padded sleeves, set into the jacket's arm holes and gathered below the elbow into a knitted cuff, and the bare forearms. */
import { Vector3 } from 'three';
import { lerp, smoothstep } from '../../core/math';
import { B, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import type { MeshBuilder } from '../meshBuilder';
import { creases, folded, shade, sheet, thread } from '../voss/figureCloth';
import type { Dot, Fold, Surface } from '../voss/figureCloth';
import { bell, curves } from '../voss/figureForm';
import { C } from './build';
import { arm, armSkin, hang, SHOULDER, unhang, WRIST } from './figureForm';
import { HOLE_ROWS, holePoint } from './figureJacket';

const ROUND = HOLE_ROWS * 2;
/** Rows of the sleeve's head, from the hole to the plain round of the arm at the first seam. */
const HEAD_ROWS = 7;
const HEAD = 0.088;
/** The stripe goes on round the arm: hanging, it lies at the height it has on the chest. */
const STRIPE = [0.108, 0.148] as const;
const SEAM = 0.196;
/** Places of the rows below the head, metres from the shoulder, down to where the cuff takes hold of the cloth. */
const LOWER = [HEAD, 0.098, STRIPE[0], 0.121, 0.135, STRIPE[1], 0.16, 0.172, 0.184, SEAM, 0.208, 0.219, 0.229, 0.238, 0.247, 0.255, 0.263] as const;
const LENGTH = LOWER[LOWER.length - 1]!;
const CUFF_END = 0.291;

/** How far the sleeve stands off the arm: padded above, loose at the elbow, drawn in at the cuff. */
const FULL = curves([[0.03, 0.0092], [0.1, 0.0122], [0.15, 0.0125], [0.19, 0.0112], [0.22, 0.0098], [0.24, 0.0088], [0.252, 0.0076], [0.263, 0.0042]]);

const fullness = (t: number, angle = 0): number => {
  let press = 0;
  for (const seam of [HEAD, ...STRIPE, SEAM]) press = Math.max(press, bell(t - seam, 0.009));
  // With the arm bent before her the cloth hangs from its lower side.
  const sag = 0.0055 * bell(t - 0.226, 0.024) * Math.max(0, -Math.sin(angle)) ** 2;
  return FULL(t, 1) - press * 0.0042 + sag;
};

/** By the angle from the front (the inside of the elbow) to the top, and the metres from the shoulder; clear of the stripe. */
const FOLDS: Record<Side, readonly Fold[]> = {
  L: [
    // Out of the inner elbow, upward and down.
    [-0.6, 0.243, 1.5, 0.206, 0.02, 0.003, 0.006], [-0.3, 0.226, 0.7, 0.158, 0.015, 0.002, 0.005], [-0.5, 0.256, 1.9, 0.246, 0.012, 0.002, -0.004],
    // Over the point of the elbow, and gathered by the cuff.
    [-2.2, 0.236, -4.1, 0.212, 0.017, 0.002, -0.005], [2.5, 0.26, 2.9, 0.224, 0.01, 0.002, 0.002], [-1.7, 0.26, -1.4, 0.214, 0.011, 0.002, 0.002],
  ],
  R: [
    [-0.5, 0.246, 1.6, 0.21, 0.02, 0.003, 0.006], [-0.2, 0.228, 0.9, 0.162, 0.014, 0.002, 0.005], [-0.6, 0.257, 1.7, 0.249, 0.012, 0.002, -0.004],
    [-2.1, 0.24, -4.0, 0.216, 0.017, 0.002, -0.005], [2.7, 0.26, 3.1, 0.226, 0.01, 0.002, 0.002], [-1.6, 0.26, -1.2, 0.216, 0.011, 0.002, 0.002],
  ],
};
/** The side that looks down when the arm hangs out. */
const UNDERSIDE: readonly Fold[] = [[-1.6, 0.3, -1.5, 0.03, 0.06]];
/** Turns angles round the arm into metres. */
const RADIUS = 0.052;

const across = new Vector3();

/** Round the arm the sleeve's columns start at the armpit, as the hole does. */
const evenAngle = (i: number): number => -Math.PI / 2 + (i * Math.PI * 2) / ROUND;

/** The angle at which each point of the hole looks at the arm. */
const holeAngles: readonly number[] = Array.from({ length: ROUND }, (_, i) => {
  const p = unhang(holePoint(i), 1);
  const a = Math.atan2(p.y - SHOULDER.y, p.z - SHOULDER.z);
  return i > HOLE_ROWS && a < 0 ? a + Math.PI * 2 : a;
});

function sleeve(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const upper = side === 'L' ? B.upperArmL : B.upperArmR;
  const mirror = (p: Vector3): Vector3 => p.setX(p.x * s);
  const angleAt = (i: number, j: number): number => (j >= HEAD_ROWS ? evenAngle(i) : lerp(holeAngles[i]!, evenAngle(i), smoothstep(j / HEAD_ROWS)));
  /** Still for her left side. */
  const calm = (i: number, j: number): { p: Vector3; share: number } => {
    const a = evenAngle(i);
    if (j >= HEAD_ROWS) {
      const t = LOWER[j - HEAD_ROWS]!;
      return { p: arm(t, a, fullness(t, a)), share: 1 };
    }
    const t = j / HEAD_ROWS;
    const hole = holePoint(i);
    const end = hang(arm(HEAD, a, fullness(HEAD, a)));
    const top = 0.5 + 0.5 * Math.sin(a);
    // Over the shoulder it swings out round, under the arm it goes straight across.
    const turn = hang(arm(0.012, a, 0.0105)).lerp(hole.clone().lerp(end, 0.5), 1 - smoothstep(top * 1.6));
    const p = hole.multiplyScalar((1 - t) ** 2).addScaledVector(turn, 2 * t * (1 - t)).addScaledVector(end, t * t);
    const share = 0.5 + 0.5 * smoothstep(t * 1.25);
    return { p: unhang(p, share), share };
  };
  const rows = HEAD_ROWS + LOWER.length - 1;
  sheet(b, {
    nu: ROUND, nv: rows, closed: true, flip: s > 0, loose: true,
    color: (_, j) => {
      const t = j < HEAD_ROWS ? 0 : LOWER[j - HEAD_ROWS]!;
      return t >= STRIPE[0] && t < STRIPE[1] ? C.red : C.cream;
    },
    at: (i, j): Dot => {
      const { p: at, share } = calm(i, j);
      const along = at.x - SHOULDER.x;
      const { d } = folded(UNDERSIDE, angleAt(i, j), along, RADIUS);
      const { press } = folded(FOLDS[side], angleAt(i, j), along, RADIUS);
      const p = at.clone().addScaledVector(across.set(0, SHOULDER.y - at.y, SHOULDER.z - at.z).normalize(), press * Math.min(1, j / 4));
      return {
        p: mirror(p), calm: mirror(at), paint: shade(Math.min(d, LENGTH + 0.004 - along)),
        skin: j >= HEAD_ROWS ? armSkin(side, along) : [B.spine3, upper, share],
      };
    },
  });
  const cloth: Surface = (h, a, off = 0) => mirror(arm(h, a, fullness(h, a) + off));
  creases(b, cloth, FOLDS[side], RADIUS, (h) => armSkin(side, h), C.cream, 0.002);
  for (const t of [HEAD, ...STRIPE, SEAM]) {
    const round = Array.from({ length: 25 }, (_, k) => [t, evenAngle((k * ROUND) / 24)] as const);
    thread(b, cloth, round, 0.0021, (_, h) => armSkin(side, h), C.ink, 0.0038);
  }
}

/** The seam where the sleeve is set in, drawn on its first row. */
function armHole(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const upper = side === 'L' ? B.upperArmL : B.upperArmR;
  // By the number of the point round the hole; "up" is out along the arm.
  const on: Surface = (h, k, off = 0) => {
    const [i, t] = [Math.floor(k), k - Math.floor(k)];
    const p = holePoint(i % ROUND).lerp(holePoint((i + 1) % ROUND), t);
    p.x += h + off * 0.8;
    p.y += off * 0.6 * Math.max(0, p.y - 1.24) / 0.05;
    p.z += off * Math.sign(p.z + 0.01) * 0.8;
    unhang(p, 0.5);
    return p.setX(p.x * s);
  };
  // Not under the arm, where nobody sees it.
  thread(b, on, Array.from({ length: ROUND - 5 }, (_, k) => [0, k + 3] as const), 0.002, () => [B.spine3, upper, 0.5], C.ink, 0.0034);
}

/** The knitted cuff by the place along it: from inside the sleeve over a soft bulge to its rolled mouth. */
const KNIT: readonly (readonly [along: number, off: number])[] = [[0.257, 0.004], [0.2625, 0.0072], [0.27, 0.0082], [0.28, 0.0078], [0.2885, 0.0066], [CUFF_END, 0.0045], [0.289, 0.002]];
const RIBS = 11;

function cuff(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const at = (t: number, a: number, off: number): Vector3 => {
    const p = arm(t + 0.0012 * Math.sin(a * 2 + s), a, off);
    return p.setX(p.x * s);
  };
  sheet(b, {
    nu: 22, nv: KNIT.length - 1, closed: true, flip: s > 0, color: C.redDeep,
    at: (i, j) => {
      const [t, off] = KNIT[j]!;
      const a = (i * Math.PI * 2) / 22;
      return { p: at(t, a, off), paint: j === 0 || j > 5 ? 0.2 : shade((Math.sin(a) + 0.75) * 0.05), skin: armSkin(side, t) };
    },
  });
  // The ribs of the knitting, drawn short and few.
  const cloth: Surface = (h, a, off = 0) => at(h, a, 0.0078 + off);
  for (let k = 0; k < RIBS; k++) {
    const a = (k * Math.PI * 2) / RIBS;
    thread(b, cloth, [[0.2655, a], [0.276, a], [0.2865, a]], 0.0014, (_, h) => armSkin(side, h), C.ink, 0.0011);
  }
}

function foreArm(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const rows = 7;
  sheet(b, {
    nu: 18, nv: rows, closed: true, flip: s > 0, color: C.skin,
    at: (i, j) => {
      const a = (i * Math.PI * 2) / 18;
      const t = lerp(CUFF_END - 0.012, WRIST, j / rows);
      const p = arm(t, a);
      p.x *= s;
      // The cuff's shade on the skin, the underside, and the line between the two muscles.
      const under = (Math.abs(Math.atan2(Math.sin(a + 1.6), Math.cos(a + 1.6))) - lerp(0.75, 0.3, j / rows)) * 0.035;
      return { p, paint: shade(Math.min(t - CUFF_END - 0.004, under)), skin: armSkin(side, t) };
    },
  });
  const skin: Surface = (h, a, off = 0) => {
    const p = arm(h, a, off);
    return p.setX(p.x * s);
  };
  creases(b, skin, [[0.95, 0.3, 0.55, 0.385, 0.008, 0, 0.003]], 0.038, (h) => armSkin(side, h), C.skin, 0.0012);
}

export function arms(b: MeshBuilder): void {
  for (const side of SIDES) {
    sleeve(b, side);
    armHole(b, side);
    cuff(b, side);
    foreArm(b, side);
  }
}
