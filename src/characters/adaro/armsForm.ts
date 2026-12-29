/**
 * The surface of her bare left arm at rest, stretched out to the side: metres from the shoulder joint and an angle from the
 * front (0, the inside of the elbow) to the top (90 degrees). The right one is its mirror image.
 */
import { Vector3 } from 'three';
import { lerp, smoothstep } from '../../core/math';
import { chainSkin } from '../body';
import { B } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { creases, folded, shade, sheet } from '../voss/figureCloth';
import type { Dot, Fold, Surface } from '../voss/figureCloth';
import { bell, curves } from '../voss/figureForm';
import { C, PROPORTIONS } from './build';
import { CHEST, trunk, unhang } from './figureForm';

export const SHOULDER = new Vector3(...PROPORTIONS.upperArm);
const ELBOW = PROPORTIONS.foreArm[0] - PROPORTIONS.upperArm[0];
export const WRIST = PROPORTIONS.hand[0] - PROPORTIONS.upperArm[0];

/** Along the arm: how far its skin stands from the bones to the top, below, in front and behind. */
const ARM = curves([
  [0, 0.044, 0.037, 0.04, 0.041], [0.03, 0.0455, 0.037, 0.041, 0.042], [0.06, 0.0435, 0.0365, 0.0395, 0.0405], [0.1, 0.038, 0.036, 0.0372, 0.0378],
  [0.14, 0.0348, 0.0355, 0.0378, 0.0362], [0.18, 0.0325, 0.0335, 0.035, 0.0338], [0.215, 0.0305, 0.031, 0.031, 0.0322], [0.245, 0.0305, 0.0305, 0.0296, 0.0325],
  [0.27, 0.0325, 0.032, 0.0322, 0.032], [0.3, 0.0338, 0.0328, 0.0335, 0.0318], [0.33, 0.0325, 0.0312, 0.032, 0.0302], [0.37, 0.0285, 0.0272, 0.0282, 0.027],
  [0.41, 0.0245, 0.0236, 0.0258, 0.0248], [0.445, 0.0222, 0.0215, 0.025, 0.0242], [0.469, 0.022, 0.0214, 0.026, 0.0252],
]);

export function arm(along: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  // The point of the elbow stands out behind.
  const point = 0.0055 * bell(along - ELBOW, 0.016) * Math.max(0, -c) ** 6;
  return out.set(SHOULDER.x + along, SHOULDER.y + s * (ARM(along, s > 0 ? 1 : 2) + off), SHOULDER.z + c * (ARM(along, c > 0 ? 3 : 4) + off + point));
}

export const armSkin = (along: number): Skin => chainSkin(along, B.upperArmL, [[B.foreArmL, ELBOW - 0.004]], 0.05);

const ROUND = 24;
/**
 * The arm hole of the jacket, as `figureJacket.ts` cuts it: its middle as an angle, half its width, its top, how far
 * the cloth lies off her there, and how much it goes along with the arm.
 */
const HOLE = { angle: 1.53, half: 0.6, top: 1.27, off: 0.0105, share: 0.32 };
/** The skin comes out this far inside the hole's edge, under the white cloth and on the same bones: so no gap can open. */
const INSIDE = 0.05;
/** Rows from there to the plain round of the arm, and where that begins. */
const HEAD_ROWS = 7;
const HEAD = 0.075;
/** The shoulder is drawn with the arm hanging this far, as the jacket is. */
const DROP = 0.8;

function hang(p: Vector3): Vector3 {
  const [c, s] = [Math.cos(DROP), Math.sin(DROP)];
  const [x, y] = [p.x - SHOULDER.x, p.y - SHOULDER.y];
  return p.set(SHOULDER.x + c * x + s * y, SHOULDER.y - s * x + c * y, p.z);
}

/** The points of the hole from the armpit up the front and down behind, with the arm hanging. */
function holeRing(): Vector3[] {
  const half = ROUND / 2;
  return Array.from({ length: ROUND }, (_, k) => {
    const up = (1 - Math.cos((Math.PI * k) / half)) / 2;
    const wide = HOLE.half * Math.sqrt(Math.max(0, 1 - (2 * up - 1) ** 2));
    return trunk(lerp(CHEST, HOLE.top, up), HOLE.angle + (k <= half ? -wide : wide), HOLE.off);
  });
}

const evenAngle = (i: number): number => -Math.PI / 2 + (i * Math.PI * 2) / ROUND;
/** Places of the rows below the shoulder's round, closer together at the elbow. */
const LOWER = [HEAD, 0.098, 0.122, 0.147, 0.172, 0.195, 0.214, 0.23, 0.245, 0.26, 0.277, 0.3, 0.325, 0.352, 0.38, 0.408, 0.434, WRIST - 0.012] as const;

/** Turns angles round the arm into metres. */
const RADIUS = 0.034;
/** Its underside lies in the shade. */
const UNDERSIDE: readonly Fold[] = [[-1.75, 0.46, -1.65, 0.03, 0.046]];
/** Drawn on it: the edge of the deltoid in front and behind, and the long muscle of the forearm. */
const MUSCLES: readonly Fold[] = [
  [0.45, 0.08, 1.5, 0.142, 0.0125, 0, -0.003], [3.05, 0.084, 2.05, 0.14, 0.011, 0, 0.003], [1.25, 0.262, 0.5, 0.368, 0.0105, 0, 0.004],
  // The fold of the elbow.
  [-0.75, 0.243, 0.7, 0.239, 0.006, 0, 0.002],
];

/** From inside the arm hole over the round of the shoulder down to the wrist, in one skin. */
export function upper(b: MeshBuilder): void {
  const hole = holeRing();
  const heart = hole.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(ROUND);
  const outward = new Vector3(Math.cos(DROP), -Math.sin(DROP), 0);
  const calm = (i: number, j: number): { p: Vector3; share: number } => {
    const a = evenAngle(i);
    if (j > HEAD_ROWS) return { p: arm(LOWER[j - HEAD_ROWS - 1]!, a), share: 1 };
    // The first row lies deep inside, where nobody sees that it ends.
    if (j === 0) return { p: unhang(hole[i]!.clone().lerp(heart, 0.3).addScaledVector(outward, -0.03), HOLE.share), share: HOLE.share };
    const t = (j - 1) / HEAD_ROWS;
    const from = hole[i]!.clone().lerp(heart, INSIDE).addScaledVector(outward, -0.004);
    const end = hang(arm(HEAD, a));
    // Over the shoulder it swings out in a round, under the arm it goes straight across.
    const turn = hang(arm(0.006, a, 0.004)).lerp(from.clone().lerp(end, 0.5), 1 - smoothstep((0.5 + 0.5 * Math.sin(a)) * 1.7));
    const p = from.multiplyScalar((1 - t) ** 2).addScaledVector(turn, 2 * t * (1 - t)).addScaledVector(end, t * t);
    const share = lerp(HOLE.share, 1, smoothstep(t * 1.15));
    return { p: unhang(p, share), share };
  };
  sheet(b, {
    nu: ROUND, nv: HEAD_ROWS + LOWER.length, closed: true, flip: true, color: C.skin,
    at: (i, j): Dot => {
      const { p: at, share } = calm(i, j);
      const along = at.x - SHOULDER.x;
      const a = evenAngle(i);
      const { d: under } = folded(UNDERSIDE, a, along, RADIUS);
      return { p: at, paint: j === 0 ? 0.2 : shade(under), skin: j > HEAD_ROWS ? armSkin(along) : [B.spine3, B.upperArmL, share] };
    },
  });
  const skin: Surface = (h, a, off = 0) => arm(h, a, off);
  creases(b, skin, MUSCLES, RADIUS, (h) => armSkin(h), C.skin, 0.0016);
}
