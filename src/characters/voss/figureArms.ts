/** The sleeves, set into the jacket's arm holes and folded back below the elbow, and the bare forearms. */
import { Vector3 } from 'three';
import { lerp, smoothstep } from '../../core/math';
import { B, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { C } from './build';
import { drop, gear } from './clockwork';
import { creases, folded, seatOn, shade, sheet, thread } from './figureCloth';
import type { Dot, Fold, Surface } from './figureCloth';
import { arm, armSkin, bell, hang, SHOULDER, unhang, WRIST } from './figureForm';
import { HOLE_ROWS, holePoint } from './figureJacket';

const ROUND = HOLE_ROWS * 2;
/** Rows of the sleeve's head, from the hole to the plain round of the arm this far down. */
const HEAD_ROWS = 7;
const HEAD = 0.09;
const LENGTH = 0.336;
const LOWER_ROWS = 12;

/** How far the sleeve stands off the arm: full at the head, closer below the elbow. */
const fullness = (t: number): number => 0.0055 + 0.0035 * bell(t - 0.265, 0.05) + 0.002 * bell(t - 0.1, 0.06);

/** By the angle from the front (the inside of the elbow) to the top, and the metres from the shoulder. */
const FOLDS: Record<Side, readonly Fold[]> = {
  L: [
    // From the armpit over the front, and behind.
    [-1.2, 0.1, 0.7, 0.172, 0.026, 0.003, 0.008], [-1.95, 0.1, -3.4, 0.162, 0.026, 0.003, -0.008],
    // Out of the inner elbow, upward and down.
    [-0.5, 0.282, 1.6, 0.206, 0.028, 0.004, 0.01], [-0.2, 0.268, 0.9, 0.2, 0.015, 0.002, 0.004], [-0.4, 0.297, 2.0, 0.322, 0.021, 0.003, -0.006],
    // Over the point of the elbow, and pushed up by the cuff.
    [-2.4, 0.262, -4.1, 0.3, 0.018, 0.002, 0.006], [2.4, 0.336, 1.0, 0.316, 0.013, 0.002, 0.003],
  ],
  R: [
    [-1.1, 0.1, 0.9, 0.158, 0.027, 0.003, 0.008], [-2.0, 0.1, -3.5, 0.17, 0.026, 0.003, -0.008],
    [-0.45, 0.286, 1.5, 0.214, 0.027, 0.004, 0.01], [-0.3, 0.262, 1.1, 0.186, 0.015, 0.002, 0.006], [-0.5, 0.3, 1.9, 0.327, 0.021, 0.003, -0.006],
    [-2.3, 0.268, -4.0, 0.302, 0.018, 0.002, 0.006], [2.6, 0.334, 1.2, 0.318, 0.013, 0.002, 0.003],
  ],
};
/** The side that looks down when the arm hangs out. */
const UNDERSIDE: readonly Fold[] = [[-1.6, 0.37, -1.5, 0.04, 0.05]];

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
  const rowAt = (j: number): number => HEAD + ((LENGTH - HEAD) * (j - HEAD_ROWS)) / LOWER_ROWS;
  const angleAt = (i: number, j: number): number => (j >= HEAD_ROWS ? evenAngle(i) : lerp(holeAngles[i]!, evenAngle(i), smoothstep(j / HEAD_ROWS)));
  /** Still for her left side. */
  const calm = (i: number, j: number): { p: Vector3; share: number } => {
    if (j >= HEAD_ROWS) {
      const t = rowAt(j);
      return { p: arm(t, evenAngle(i), fullness(t)), share: 1 };
    }
    const t = j / HEAD_ROWS;
    const hole = holePoint(i);
    const end = hang(arm(HEAD, evenAngle(i), fullness(HEAD)));
    const top = 0.5 + 0.5 * Math.sin(evenAngle(i));
    // Over the shoulder it swings out in a round peak, under the arm it goes straight across.
    const turn = hang(arm(0.01, evenAngle(i), 0.0105)).lerp(hole.clone().lerp(end, 0.5), 1 - smoothstep(top * 1.6));
    const p = hole.multiplyScalar((1 - t) ** 2).addScaledVector(turn, 2 * t * (1 - t)).addScaledVector(end, t * t);
    const share = 0.5 + 0.5 * smoothstep(t * 1.25);
    return { p: unhang(p, share), share };
  };
  sheet(b, {
    nu: ROUND, nv: HEAD_ROWS + LOWER_ROWS, closed: true, flip: s > 0, color: C.teal,
    at: (i, j): Dot => {
      const { p: at, share } = calm(i, j);
      const along = at.x - SHOULDER.x;
      const { d } = folded(UNDERSIDE, angleAt(i, j), along, 0.042);
      const { press } = folded(FOLDS[side], angleAt(i, j), along, 0.042);
      const p = at.clone().addScaledVector(across.set(0, SHOULDER.y - at.y, SHOULDER.z - at.z).normalize(), press * Math.min(1, j / 4));
      return {
        p: mirror(p), calm: mirror(at), paint: shade(Math.min(d, LENGTH - 0.004 - along)),
        skin: j >= HEAD_ROWS ? armSkin(side, along) : [B.spine3, upper, share],
      };
    },
  });
  const cloth: Surface = (h, a, off = 0) => mirror(arm(h, a, fullness(h) + off));
  creases(b, cloth, FOLDS[side], 0.042, (h) => armSkin(side, h), C.teal);
}

/**
 * The sleeve's end, folded back once: a flat band of 5 cm that goes round the arm and a little over itself. By the place
 * along it (from the fold at its mouth to its open edge) how far beyond the sleeve's end it lies, and how far off the arm.
 */
const BAND: readonly (readonly [along: number, off: number])[] = [[0.012, 0.0035], [0.036, 0.0045], [0.0395, 0.0085], [0.034, 0.0112], [0.012, 0.0118], [-0.011, 0.0134], [-0.0116, 0.0106], [-0.006, 0.006]];
/** Where the band begins, on the outside of the arm, and how far it goes over its own beginning. */
const LAP: Record<Side, readonly [from: number, over: number]> = { L: [0.55, 0.5], R: [1.15, 0.42] };
/** White as the shirt on her left, the lining of the jacket on her right. */
const CUFF: Record<Side, number> = { L: C.cuff, R: C.navy };

function foldedCuff(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const [begin, over] = LAP[side];
  const turn = Math.PI * 2 + over;
  /** `round` runs from the hidden end (0) to the one that lies on top (1), `open` from the mouth to the open edge. */
  const at = (round: number, along: number, off: number): { p: Vector3; t: number } => {
    const open = smoothstep((0.036 - along) / 0.045);
    const top = smoothstep((round * turn - Math.PI * 2 + 0.75) / 0.75);
    // The end that lies on top is cut aslant and its corner stands off a little; no edge is quite even.
    const a = begin + round * turn - top * open * 0.16;
    const t = LENGTH + along + open * (0.0035 * Math.sin(a * 2 + s) + 0.002 * Math.sin(a * 3 + 1) + 0.006 * top) + (1 - open) * 0.0025 * Math.sin(a * 2 + 2 * s);
    const p = arm(t, a, off + 0.0034 * top + 0.0035 * top * top * open + 0.0012 * Math.sin(a * 3 + 2 * s));
    return { p: p.setX(p.x * s), t };
  };
  sheet(b, {
    nu: ROUND, nv: BAND.length - 1, flip: s < 0, color: CUFF[side],
    at: (i, j): Dot => {
      const [along, off] = BAND[j]!;
      const { p, t } = at(i / ROUND, along, off);
      const under = Math.sin(begin + (i / ROUND) * turn) < -0.72;
      return { p, paint: j < 2 ? 0.1 : under ? 0.25 : 1, skin: armSkin(side, Math.max(LENGTH, t)) };
    },
  });
  // The one line of its fold, and the pull at the mouth.
  const cloth: Surface = (h, a, up = 0) => at((a - begin) / turn, h, 0.0126 + up).p;
  const folds: readonly Fold[] = [[begin + 4.9, 0.002, begin + 2.6, 0.022, 0.009, 0, -0.003], [begin + 1.2, 0.03, begin + 2.3, 0.006, 0.0075, 0, 0.002]];
  const skin = (): Skin => armSkin(side, LENGTH + 0.01);
  creases(b, cloth, folds, 0.044, skin, CUFF[side]);
  // The edge that lies on top is drawn, as thin as a seam: a bold line would be a crack in the white.
  thread(b, cloth, [[0.036, begin + turn], [0.026, begin + turn], [0.008, begin + turn], [-0.01, begin + turn]], 0.0011, skin, C.ink, 0.0006);
}

function foreArm(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const from = LENGTH + 0.012;
  const rows = 7;
  sheet(b, {
    nu: 16, nv: rows, closed: true, flip: s > 0, color: C.skin,
    at: (i, j) => {
      const a = (i * Math.PI * 2) / 16;
      const t = lerp(from, WRIST - 0.035, j / rows);
      const p = arm(t, a);
      p.x *= s;
      // The cuff's shade on the skin, and the underside.
      const under = (Math.abs(Math.atan2(Math.sin(a + 1.6), Math.cos(a + 1.6))) - lerp(0.6, 0.25, j / rows)) * 0.03;
      return { p, paint: shade(Math.min(t - LENGTH - 0.055, under)), skin: armSkin(side, t) };
    },
  });
}

/** A gold gear on her left upper arm with a drop under it, and a smaller clasp on her right. */
function ornaments(b: MeshBuilder): void {
  const on = (side: Side): Surface => (h, a, off = 0) => {
    // Up along the arm is toward the shoulder; the angle runs from the back over the top to the front.
    const p = arm(0.3 - h, Math.PI / 2 - sideSign(side) * a, fullness(0.3 - h) + off);
    return p.setX(p.x * sideSign(side));
  };
  // On top of the stretched arm and a little to the front: that side looks outward both when the arm hangs and when it
  // is held out before her. A part of it stays with the shoulder.
  const held: Skin = [B.upperArmL, B.shoulderL, 0.12];
  gear(b, seatOn(on('L'), 0.236, 0.95, 0.011, held), { radius: 0.045, teeth: 8, depth: 0.012 });
  drop(b, seatOn(on('L'), 0.164, 0.95, 0.0045, rigid(B.upperArmL)), 0.034);
  gear(b, seatOn(on('R'), 0.258, -0.4, 0.006, rigid(B.upperArmR)), { radius: 0.03, teeth: 8, depth: 0.009 });
}

export function arms(b: MeshBuilder): void {
  ornaments(b);
  for (const side of SIDES) {
    sleeve(b, side);
    foldedCuff(b, side);
    foreArm(b, side);
  }
}

