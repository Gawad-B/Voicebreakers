/** The sleeves, set into the jumper's arm holes and pushed up above the elbow in three soft turns, and the upper arm's skin that reaches into them. */
import { Vector3 } from 'three';
import { lerp, smoothstep } from '../../core/math';
import { B, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { creases, folded, shade, sheet } from '../voss/figureCloth';
import type { Dot, Fold, Surface } from '../voss/figureCloth';
import { curves } from '../voss/figureForm';
import { sewn } from '../marrow/figureFittings';
import { C } from './build';
import { arm, armSkin, ELBOW, hang, SHOULDER, unhang } from './figureForm';
import { cable, HOLE_ROWS, holePoint, RIB } from './figureJumper';

const ROUND = HOLE_ROWS * 2;
/** Rows of the sleeve's head, from the hole to the plain round of the arm this far down. */
const HEAD_ROWS = 7;
const HEAD = 0.1;
const PLAIN_ROWS = 4;
/** The three turns: where the first begins, how long each is, and its rows by the share of it, with their rise and shade. */
const TURNS = 0.186;
const TURN = 0.0335;
const RISE = [[0, 0, 0.26], [0.17, 0.72, 1], [0.5, 1, 1], [0.84, 0.74, 0.4]] as const;
const TURN_ROWS = RISE.length * 3;
const END = TURNS + TURN * 3;

/** How far the sleeve stands off the arm before the turns. */
const FULL = curves([[0, 0.009], [0.05, 0.011], [0.1, 0.015], [0.15, 0.018], [0.175, 0.0175], [TURNS, 0.013]]);

/** By the angle from the front (the inside of the elbow) to the top, and the metres from the shoulder. */
const FOLDS: Record<Side, readonly Fold[]> = {
  L: [[-1.3, 0.08, 0.6, 0.15, 0.03, 0.004, 0.012], [-1.9, 0.085, -3.5, 0.155, 0.028, 0.004, -0.012]],
  R: [[-1.2, 0.082, 0.62, 0.145, 0.029, 0.004, 0.012], [-1.95, 0.08, -3.55, 0.15, 0.029, 0.004, -0.012]],
};
/** The side that looks down when the arm hangs out. */
const UNDERSIDE: readonly Fold[] = [[-1.65, 0.4, -1.5, 0.0, 0.085]];
/** Turns angles round the arm into metres. */
const RADIUS = 0.08;

const across = new Vector3();
const evenAngle = (i: number): number => -Math.PI / 2 + (i * Math.PI * 2) / ROUND;

/** The angle at which each point of the hole looks at the arm. */
const holeAngles: readonly number[] = Array.from({ length: ROUND }, (_, i) => {
  const p = unhang(holePoint(i), 1);
  const a = Math.atan2(p.y - SHOULDER.y, p.z - SHOULDER.z);
  return i > HOLE_ROWS && a < 0 ? a + Math.PI * 2 : a;
});

const upperOf = (side: Side): number => (side === 'L' ? B.upperArmL : B.upperArmR);

/** Pushed up by hand: the turns slant round the arm, each side its own way. */
const slant = (a: number, s: number): number => 0.0065 * Math.cos(a + 0.6 * s) + 0.0025 * Math.sin(a * 2 + s);

/** A point of the sleeve's head for his left side, `t` from the hole (0) to the plain round of the arm (1). */
function headAt(i: number, t: number, off = 0): { p: Vector3; share: number } {
  const a = evenAngle(i);
  const low = Math.floor(i);
  const hole = holePoint(low % ROUND).lerp(holePoint((low + 1) % ROUND), i - low);
  const end = hang(arm(HEAD, a, FULL(HEAD, 1) + off));
  const top = 0.5 + 0.5 * Math.sin(a);
  // Over the shoulder it swings out round, under the arm it goes straight across.
  const turn = hang(arm(0.012, a, 0.011 + off)).lerp(hole.clone().lerp(end, 0.5), 1 - smoothstep(top * 1.6));
  const p = hole.multiplyScalar((1 - t) ** 2).addScaledVector(turn, 2 * t * (1 - t)).addScaledVector(end, t * t);
  const share = 0.5 + 0.5 * smoothstep(t * 1.25);
  return { p: unhang(p, share), share };
}

/** One row of the sleeve below its head: metres down the arm, how far it stands off, and its shade. */
function rowAt(j: number, a: number, s: number): { along: number; off: number; paint: number } {
  if (j <= PLAIN_ROWS) {
    const along = lerp(HEAD, TURNS, j / PLAIN_ROWS);
    return { along: along + slant(a, s) * smoothstep((along - 0.13) / 0.05), off: FULL(along, 1), paint: j === PLAIN_ROWS ? RISE[0][2] : 1 };
  }
  const k = j - PLAIN_ROWS;
  const [t, rise, paint] = RISE[k % RISE.length]!;
  const turn = Math.floor(k / RISE.length);
  // The middle one is the fullest, and each is fuller on another side.
  const full = [0.013, 0.0155, 0.012][Math.min(2, turn)]! * (1 + 0.22 * Math.sin(a + turn * 2.1 + s));
  return { along: TURNS + TURN * (turn + t) + slant(a, s) * (1 - 0.25 * turn), off: 0.0105 + full * rise, paint };
}

function sleeve(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const mirror = (p: Vector3): Vector3 => p.setX(p.x * s);
  sheet(b, {
    nu: ROUND, nv: HEAD_ROWS + PLAIN_ROWS + TURN_ROWS, closed: true, flip: s > 0, loose: true, color: C.wool,
    at: (i, j): Dot => {
      const a = evenAngle(i);
      const low = j - HEAD_ROWS;
      const row = low > 0 ? rowAt(low, a, s) : undefined;
      const { p: at, share } = row ? { p: arm(row.along, a, row.off), share: 1 } : headAt(i, j / HEAD_ROWS);
      const along = at.x - SHOULDER.x;
      const looks = row ? a : lerp(holeAngles[i]!, a, smoothstep(j / HEAD_ROWS));
      const { d } = folded(UNDERSIDE, looks, along, RADIUS);
      const { press } = low < PLAIN_ROWS ? folded(FOLDS[side], looks, along, RADIUS) : { press: 0 };
      const p = at.clone().addScaledVector(across.set(0, SHOULDER.y - at.y, SHOULDER.z - at.z).normalize(), press * Math.min(1, j / 4));
      return {
        p: mirror(p), calm: mirror(at), paint: Math.min(shade(d), row?.paint ?? 1),
        skin: row ? armSkin(side, along) : [B.spine3, upperOf(side), share],
      };
    },
  });
  const cloth: Surface = (h, a, off = 0) => mirror(arm(h, a, FULL(h, 1) + off));
  creases(b, cloth, FOLDS[side], RADIUS, (h) => armSkin(side, h), C.wool, 0.0026);
}

/** One cable on the outer side of each sleeve, from the shoulder to the turns. */
function sleeveCable(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const top = Math.PI / 2;
  const column = (x: number): number => HOLE_ROWS + (x / 0.082) * (ROUND / (Math.PI * 2));
  const place = (h: number, x: number, off: number): { p: Vector3; skin: Skin } => {
    if (h < HEAD) {
      // Its head bows over the shoulder: there the way along is counted from the seam.
      const { p, share } = headAt(column(x), Math.max(0, h) / HEAD, off);
      return { p: p.setY(p.y + (h < 0.05 ? off * (1 - h / 0.05) * 0.8 : 0)), skin: [B.spine3, upperOf(side), share] };
    }
    return { p: arm(h, top + x / 0.082, FULL(h, 1) + off), skin: armSkin(side, h) };
  };
  cable(b, (h, x, off) => {
    const { p } = place(h, x, off);
    return p.setX(p.x * s);
  }, (h, x) => place(h, x, 0).skin, 0.008, 0.182, s > 0);
}

/** The seam where the sleeve is set in, drawn on its first row. */
function armHole(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  // By the number of the point round the hole; "up" is out along the arm.
  const on: Surface = (h, k, off = 0) => {
    const [i, t] = [Math.floor(k), k - Math.floor(k)];
    const p = holePoint(i % ROUND).lerp(holePoint((i + 1) % ROUND), t);
    p.x += h + off * 0.8;
    p.y += off * 0.7 * Math.max(0, (p.y - SHOULDER.y) / 0.06);
    p.z += off * Math.sign(p.z + 0.02) * 0.8;
    unhang(p, 0.5);
    return p.setX(p.x * s);
  };
  // Not under the arm, where nobody sees it.
  sewn(b, on, Array.from({ length: ROUND - 5 }, (_, k) => [0, k + 3] as const), 0.0024, () => [B.spine3, upperOf(side), 0.5], 0.004, C.ink);
}

/** The ribbed end, drawn in round the arm, by the place along it and how far it stands off. */
const CUFF = [[END - 0.004, 0.0085], [END - 0.002, 0.0125], [END + 0.0185, 0.0118], [END + 0.0225, 0.0085], [END + 0.018, 0.002]] as const;

function cuff(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const cols = 36;
  sheet(b, {
    nu: cols, nv: CUFF.length - 1, closed: true, flip: s > 0, loose: true, color: C.wool,
    at: (i, j) => {
      const [along, off] = CUFF[j]!;
      const a = (i * Math.PI * 2) / cols;
      const rib = i % 2 === 0;
      const p = arm(along + slant(a, s) * 0.45, a, off - (rib ? 0.0012 : 0));
      return { p: p.setX(p.x * s), paint: j === 0 || j > 2 ? 0.2 : rib ? RIB : 1, skin: armSkin(side, along) };
    },
  });
}

/** From inside the sleeve to the elbow, where the forearm takes over. */
function upperArm(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const rows = 4;
  sheet(b, {
    nu: 20, nv: rows, closed: true, flip: s > 0, color: C.skin,
    // The forearm goes on from the last row: both are lit as one.
    beyond: (i, j) => {
      const p = arm(j < 0 ? END - 0.01 : ELBOW + 0.01, (i * Math.PI * 2) / 20);
      return p.setX(p.x * s);
    },
    at: (i, j) => {
      const a = (i * Math.PI * 2) / 20;
      const along = lerp(END, ELBOW, j / rows);
      const p = arm(along, a);
      const under = (Math.abs(Math.atan2(Math.sin(a + 1.6), Math.cos(a + 1.6))) - 0.7) * 0.05;
      return { p: p.setX(p.x * s), paint: shade(Math.min(along - END - 0.03, under)), skin: armSkin(side, along) };
    },
  });
}

export function sleeves(b: MeshBuilder): void {
  for (const side of SIDES) {
    sleeve(b, side);
    sleeveCable(b, side);
    armHole(b, side);
    cuff(b, side);
    upperArm(b, side);
  }
}
