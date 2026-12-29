import { legRings, torsoRings, torsoSkin } from '../body';
import { B, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import { ribbon } from '../sheet';
import { loft, shell, v } from '../shapes';
import type { Ring } from '../shapes';
import { TRUNK, trunkOut, trunkPoint } from './build';
import { TAVI_COLOURS as C } from './colours';
import { box, X, Y } from './parts';
import { wheel } from './wheels';

/** Slim dark grey, close round the calf and turned up above the ankle. */
function trouser(b: MeshBuilder, rig: Rig, side: Side): void {
  const x = v(sideSign(side), 0, 0);
  loft(b, legRings(rig, side, [[-0.04, 0.062, C.grey], [0.14, 0.072, C.grey], [0.4, 0.063, C.grey, 0.02, 1], [0.7, 0.052, C.grey], [0.88, 0.047, C.grey, 0.07, 2.4],
    [1.0, 0.05, C.grey], [1.12, 0.046, C.grey, 0.06, 0.6], [1.32, 0.05, C.grey, 0, 0, -0.008], [1.52, 0.04, C.grey, 0, 0, -0.004], [1.7, 0.033, C.grey], [1.79, 0.033, C.grey]]),
  { segments: 16, side: x, capStart: true, stitched: true });
  loft(b, legRings(rig, side, [[1.71, 0.034, C.greyRoll], [1.73, 0.042, C.greyRoll, 0.03, 1], [1.8, 0.043, C.greyRoll, 0.03, 3], [1.82, 0.035, C.greyRoll]]),
    { segments: 16, side: x, capStart: true, capEnd: true, stitched: true });
  loft(b, legRings(rig, side, [[1.8, 0.029, C.sock], [1.9, 0.029, C.sock], [2.02, 0.034, C.sock]]), { segments: 14, side: x, capStart: true });
}

/** A moulded leather pad over the knee, stitched, on two straps. */
function guard(b: MeshBuilder, rig: Rig, side: Side): void {
  const front = Math.PI / 2;
  b.line = 1.3;
  shell(b, legRings(rig, side, [[0.86, 0.05, C.guard], [0.91, 0.06, C.guard], [1.0, 0.066, C.guard], [1.09, 0.059, C.guard], [1.15, 0.05, C.guard]]),
    { segments: 14, side: X, a0: front - 1.05, a1: front + 1.05, thickness: 0.009, lining: C.guardDeep, hem: C.guardDeep, stitched: true, spacing: 0.02 });
  shell(b, legRings(rig, side, [[0.945, 0.069, C.guardDeep], [1.0, 0.075, C.guardDeep], [1.055, 0.067, C.guardDeep]]),
    { segments: 8, side: X, a0: front - 0.55, a1: front + 0.55, thickness: 0.009, lining: C.guardDeep, hem: C.guardDeep, stitched: true, spacing: 0.02 });
  for (const [t, r] of [[0.89, 0.052], [1.13, 0.05]] as const) {
    loft(b, legRings(rig, side, [[t - 0.025, r - 0.004, C.guardDeep], [t - 0.012, r + 0.002, C.guardDeep], [t + 0.022, r + 0.002, C.guardDeep], [t + 0.035, r - 0.004, C.guardDeep]]),
      { segments: 16, side: X, spacing: 1 });
  }
  b.line = 1;
}

/** A light running shoe in cobalt on a thick white sole, laced, with a white heel counter. */
function shoe(b: MeshBuilder, rig: Rig, side: Side): void {
  const foot = side === 'L' ? B.footL : B.footR;
  const toe = side === 'L' ? B.toeL : B.toeR;
  const { x, z } = rig.restPos[foot]!;
  const ring = (dz: number, y: number, rx: number, rz: number, color: number, bone: number, power = 2.4): Ring =>
    ({ p: v(x, y, z + dz), rx, rz, color, skin: rigid(bone), power });
  b.line = 1.3;
  loft(b, [ring(-0.058, 0.063, 0.024, 0.03, C.shoeWhite, foot), ring(-0.04, 0.067, 0.039, 0.042, C.shoeWhite, foot), ring(-0.018, 0.069, 0.042, 0.043, C.shoeBlue, foot),
    ring(0.02, 0.063, 0.043, 0.039, C.shoeBlue, foot), ring(0.075, 0.05, 0.046, 0.027, C.shoeBlue, foot), ring(0.115, 0.046, 0.046, 0.026, C.shoeBlue, toe),
    ring(0.145, 0.04, 0.037, 0.021, C.shoeWhite, toe), ring(0.162, 0.034, 0.015, 0.01, C.shoeWhite, toe)],
  { segments: 16, capStart: true, capEnd: true, stitched: true, spacing: 0.025 });
  loft(b, [ring(-0.064, 0.026, 0.03, 0.017, C.shoeWhite, foot, 3.2), ring(-0.045, 0.024, 0.047, 0.021, C.shoeWhite, foot, 3.2), ring(0.03, 0.021, 0.046, 0.017, C.shoeWhite, foot, 3.2),
    ring(0.09, 0.019, 0.052, 0.015, C.shoeWhite, foot, 3.2), ring(0.135, 0.021, 0.046, 0.014, C.shoeWhite, toe, 3.2), ring(0.166, 0.027, 0.02, 0.01, C.shoeWhite, toe, 3.2)],
  { segments: 16, capStart: true, capEnd: true });
  loft(b, [ring(-0.05, 0.006, 0.042, 0.006, C.tread, foot, 4), ring(0.09, 0.006, 0.048, 0.006, C.tread, foot, 4), ring(0.135, 0.007, 0.042, 0.006, C.tread, toe, 4),
    ring(0.158, 0.012, 0.018, 0.005, C.tread, toe, 4)], { segments: 12, capStart: true, capEnd: true, spacing: 0.04 });
  loft(b, legRings(rig, side, [[1.92, 0.036, C.shoeBlue], [1.955, 0.043, C.shoeBlue], [2.015, 0.044, C.shoeBlue]]), { segments: 14, side: v(sideSign(side), 0, 0) });
  b.line = 0.7;
  // Three rows of laces over the instep.
  for (const [dz, y] of [[0.026, 0.102], [0.048, 0.092], [0.07, 0.078]] as const) {
    box(b, v(x, y, z + dz), X, v(0, -0.55, 0.83).normalize(), 0.022, 0.0042, 0.0035, C.shoeWhite, rigid(foot));
  }
  // A white band along each flank.
  for (const s of [1, -1]) {
    box(b, v(x + s * 0.044, 0.047, z + 0.03), v(0, -0.3, 0.95).normalize(), Y, 0.042, 0.006, 0.003, C.shoeWhite, rigid(foot));
  }
  b.line = 1;
}

/** A leather belt with a plain brass buckle. */
function belt(b: MeshBuilder, rig: Rig): void {
  const y = 0.982;
  ribbon(b, (t) => trunkPoint(y, t * Math.PI * 2, 0.008), (t) => trunkOut(y, t * Math.PI * 2), () => 0.015, 36,
    { cols: 2, skin: () => torsoSkin(rig, y), color: C.guardDeep, lining: C.guardDeep, thickness: 0.006, stitched: true });
  const at = trunkPoint(y, -Math.PI / 2, 0.012);
  box(b, at, X, Y, 0.022, 0.019, 0.004, C.brass, torsoSkin(rig, y));
  box(b, at.clone().add(v(0, 0, 0.003)), X, Y, 0.011, 0.01, 0.003, C.guardDeep, torsoSkin(rig, y));
}

export function legs(b: MeshBuilder, rig: Rig): void {
  loft(b, torsoRings(rig, [...TRUNK.slice(0, 3), [1.0, 0.096, 0.073, -0.036], [1.05, 0.096, 0.072, -0.029]], C.grey), { segments: 24, capStart: true });
  belt(b, rig);
  for (const side of SIDES) {
    trouser(b, rig, side);
    guard(b, rig, side);
    shoe(b, rig, side);
    wheel(b, rig, side);
  }
}
