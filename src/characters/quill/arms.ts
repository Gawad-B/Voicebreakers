import { armRings, hand } from '../body';
import { B, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import { circleOutline, clump, ellipsoid, extrude, loft, rod, torus, v } from '../shapes';
import { PROPORTIONS } from './build';
import { QUILL_COLOURS as C } from './colours';

function arm(b: MeshBuilder, rig: Rig, side: Side): void {
  const s = sideSign(side);
  const [shoulder, upper] = side === 'L' ? [B.shoulderL, B.upperArmL] : [B.shoulderR, B.upperArmR];
  b.line = 0.75;
  loft(b, armRings(rig, side, [[-0.18, 0.028, C.skin], [0.02, 0.039, C.skin], [0.22, 0.034, C.skin], [0.5, 0.034, C.skin], [0.85, 0.027, C.skin],
    [1.0, 0.0255, C.skin], [1.18, 0.031, C.skin], [1.4, 0.029, C.skin], [1.75, 0.022, C.skin], [2.02, 0.022, C.skin]]),
  { segments: 16, side: v(0, 0, 1), capStart: true });
  ellipsoid(b, v(0.14 * s, 1.213, -0.001), 0.043, 0.04, 0.042, C.skin, [shoulder, upper, 0.35], 16, 10);
  b.line = 1;
}

/** White tape wound round the left wrist and over the root of the thumb, one end come loose. */
function tape(b: MeshBuilder, rig: Rig): void {
  for (let i = 0; i < 5; i++) {
    const t = 1.7 + i * 0.062;
    const r = 0.0245 + (i % 2) * 0.0008;
    loft(b, armRings(rig, 'L', [[t, r - 0.002, C.wrist], [t + 0.01, r + 0.002, C.wrist], [t + 0.062, r + 0.0012, C.wrist], [t + 0.072, r - 0.002, C.wrist]]),
      { segments: 14, side: v(0, 0, 1), spacing: 1 });
  }
  const wrist = rig.restPos[B.handL]!;
  const fore = rigid(B.foreArmL);
  const from = v(wrist.x - 0.035, wrist.y - 0.02, wrist.z - 0.016);
  clump(b, from, v(from.x - 0.012, from.y - 0.018, from.z - 0.006), v(from.x - 0.012, from.y - 0.034, from.z + 0.003), 0.009, 0.003, C.wrist, () => fore, v(1, 0, 0), 6, 6);
}

/** The teal glove: cuff and strap, and on its back a brass line reel with a crank and the line running out. */
function glove(b: MeshBuilder, rig: Rig): void {
  const z = v(0, 0, 1);
  const s = -1;
  const k = PROPORTIONS.handScale;
  const wrist = rig.restPos[B.handR]!;
  const skin = rigid(B.handR);
  hand(b, rig, 'R', C.glove, k * 1.04);
  b.line = 1.35;
  loft(b, armRings(rig, 'R', [[1.6, 0.0265, C.gloveDeep], [1.64, 0.034, C.gloveDeep], [1.7, 0.031, C.glove], [1.88, 0.0265, C.glove], [2.04, 0.027, C.glove]]),
    { segments: 18, side: z, capStart: true, stitched: true });
  loft(b, armRings(rig, 'R', [[1.82, 0.0285, C.coral], [1.835, 0.031, C.coral], [1.89, 0.0305, C.coral], [1.905, 0.028, C.coral]]),
    { segments: 18, side: z, capStart: true, capEnd: true, stitched: true });

  b.line = 0.75;
  const at = (d: number, up: number, side = 0) => v(wrist.x + s * d * k, wrist.y + up, wrist.z + side);
  const x = v(1, 0, 0);
  const y = v(0, 1, 0);
  // The mounting plate, then the spool lying across the hand between two brass cheeks.
  extrude(b, circleOutline(0.031, 20), at(0.046, 0.022, 0.003), x, v(0, 0, -1), 0.007, C.brass, skin);
  const axle = at(0.046, 0.052, 0.003);
  for (const side of [-1, 1]) {
    const c = axle.clone().add(v(0, 0, side * 0.018));
    extrude(b, circleOutline(0.029, 22), c, x, y, 0.0055, C.brass, skin);
    torus(b, c.clone().add(v(0, 0, side * 0.004)), x, y, 0.019, 0.0028, C.brass, skin, 18);
    ellipsoid(b, c.clone().add(v(0, 0, side * 0.005)), 0.0065, 0.0065, 0.005, C.toggle, skin, 8, 6);
  }
  rod(b, axle.clone().add(v(0, 0, -0.016)), axle.clone().add(v(0, 0, 0.016)), 0.021, 0.021, C.thread, skin, 18);
  for (const off of [-0.008, 0, 0.008]) torus(b, axle.clone().add(v(0, 0, off)), x, y, 0.021, 0.0016, C.wrapDeep, skin, 18);
  // The crank on the thumb side.
  const hub = axle.clone().add(v(0, 0, 0.026));
  const arm = hub.clone().add(v(0.02 * -s, 0.024, 0.002));
  rod(b, hub, arm, 0.0045, 0.004, C.brass, skin, 8);
  rod(b, arm, arm.clone().add(v(0, 0, 0.022)), 0.0035, 0.0035, C.brass, skin, 8);
  ellipsoid(b, arm.clone().add(v(0, 0, 0.026)), 0.0075, 0.0075, 0.009, C.toggle, skin, 8, 6);
  // The line: off the spool, through an eye at the knuckles and down to a little clip.
  const eye = at(0.108, 0.027, 0.012);
  torus(b, eye, v(0, 0, 1), y, 0.0075, 0.0022, C.brass, skin, 12);
  const thread = (from: ReturnType<typeof at>, to: ReturnType<typeof at>) => rod(b, from, to, 0.0009, 0.0009, C.thread, skin, 5);
  thread(axle.clone().add(v(s * 0.004, 0.021, 0.004)), eye.clone().add(v(0, 0.003, 0)));
  const low = at(0.12, -0.055, 0.028);
  thread(eye, at(0.128, 0.008, 0.024));
  thread(at(0.128, 0.008, 0.024), low);
  torus(b, low.clone().add(v(0, -0.01, 0)), x, y, 0.0065, 0.0022, C.brass, skin, 12);
  b.line = 1;
}

export function arms(b: MeshBuilder, rig: Rig): void {
  for (const side of SIDES) arm(b, rig, side);
  b.line = 0.7;
  hand(b, rig, 'L', C.skin, PROPORTIONS.handScale);
  b.line = 1;
  tape(b, rig);
  glove(b, rig);
}
