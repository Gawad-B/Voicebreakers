/** The work glove of his left hand: brown hide, sewn along the fingers, a patch of pale hide on the palm and pale wear on every knuckle. */
import { fine, sewn } from '../marrow/figureFittings';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import type { Rig } from '../rig';
import { shade, sheet } from '../voss/figureCloth';
import type { Surface } from '../voss/figureCloth';
import { bell } from '../voss/figureForm';
import { CUTS, KNUCKLES, PALM_ROWS, THUMB, column, fingerOn, fingerRadius, fingerSkin, palmAt, thumbOn } from './armsForm';
import { C } from './build';

const HAND = rigid(B.handL);
const PALM_ROUND = 20;
const FINGER_ROUND = 10;
const THUMB_ROUND = 11;

/** Hide rubbed pale: a round shape with a soft uneven rim that lies on the leather, without an outline. */
function worn(b: MeshBuilder, on: Surface, h: number, a: number, long: number, wide: number, skin: (h: number) => Skin, off = 0.0011): void {
  const held = b.line;
  b.line = 0;
  const rim = 9;
  const middle = b.vertex(on(h, a, off * 1.4), C.palm, skin(h), 0, { paint: 0.9 });
  const ids = Array.from({ length: rim }, (_, k) => {
    const t = column(k, rim);
    const far = 1 + 0.14 * Math.sin(k * 2.6 + h * 90);
    const y = h + Math.sin(t) * long * far;
    return b.vertex(on(y, a + Math.cos(t) * wide * far, off), C.palm, skin(y), 0, { paint: 0.9 });
  });
  const [p, q, r] = [on(h, a), on(h, a + 0.01), on(h + 0.003, a)];
  const out = q.sub(p).cross(r.sub(p)).dot(on(h, a, 0.01).sub(p)) > 0;
  for (let k = 0; k < rim; k++) {
    const [first, second] = [ids[k]!, ids[(k + 1) % rim]!];
    if (out) b.tri(middle, first, second);
    else b.tri(middle, second, first);
  }
  b.line = held;
}

function palm(b: MeshBuilder, on: Surface): void {
  sheet(b, {
    nu: PALM_ROUND, nv: PALM_ROWS.length - 1, closed: true, flip: true, color: C.glove,
    at: (i, j) => {
      const x = PALM_ROWS[j]!;
      const a = column(i, PALM_ROUND);
      const s = Math.sin(a);
      // The palm lies in the shade, but for the ball of the thumb.
      const ball = s < 0 ? 0.02 * bell(Math.cos(a) - 0.6, 0.4) * bell(x - 0.055, 0.035) : 0;
      return { p: on(x, a), paint: shade((s + 0.45) * 0.06 + ball), skin: HAND };
    },
  });
  // The patch sewn over the palm, from the heel to the roots of the fingers.
  const rows = [0.03, 0.05, 0.072, 0.093, 0.112, 0.127, 0.138] as const;
  const from = (j: number): number => -2.55 + 0.35 * bell(j - 0, 1.3);
  const to = (j: number): number => -0.72 - 0.42 * bell(j - 0, 2.2);
  const across = 7;
  const angle = (i: number, j: number): number => from(j) + ((to(j) - from(j)) * i) / across;
  sheet(b, {
    nu: across, nv: rows.length - 1, flip: true, color: C.palm,
    at: (i, j) => ({ p: on(rows[j]!, angle(i, j), 0.0016), paint: shade((Math.sin(angle(i, j)) + 1.02) * 0.05), skin: HAND }),
  });
  const rim = [...rows.map((x, j) => [x + (j === 0 ? 0.003 : 0), from(j) + 0.09] as const), ...[...rows.keys()].reverse().map((j) => [rows[j]! + (j === 0 ? 0.003 : 0), to(j) - 0.09] as const)];
  sewn(b, on, rim, 0.0015, () => HAND, 0.0027, C.gloveDeep);
  // Three darts on the back run from between the knuckles toward the wrist.
  for (const [a, x] of [[1.12, 0.128], [1.66, 0.13], [2.16, 0.122]] as const) {
    sewn(b, on, [0, 0.2, 0.45, 0.7, 1].map((t) => [x - 0.066 * t, a + (1.62 - a) * 0.3 * t] as const), 0.0024, () => HAND, 0.0011);
  }
  for (const [z, x] of KNUCKLES) {
    // The angle at which the knuckle stands on the round of the back.
    const c = (z + 0.0055) / 0.054;
    worn(b, on, x - 0.002 + (z < -0.03 ? 0.012 : 0), Math.acos(Math.sign(c) * Math.min(0.97, Math.abs(c)) ** 1.25), 0.0075, 0.16, () => HAND, 0.0006);
  }
}

function finger(b: MeshBuilder, rig: Rig, f: number): void {
  const on = fingerOn(rig, f);
  const r = fingerRadius(f);
  sheet(b, {
    nu: FINGER_ROUND, nv: CUTS.length - 1, closed: true, flip: true, color: C.glove,
    at: (i, j) => {
      const [at] = CUTS[j]!;
      const a = column(i, FINGER_ROUND) + Math.PI / 2;
      return { p: on(at, a), paint: shade((Math.sin(a) * 0.95 + Math.cos(a) * 0.35 + 0.62) * r), skin: fingerSkin(f, at) };
    },
  });
  // The seams run where front and back of the finger are sewn together, over the tip from one side to the other.
  const rows = CUTS.slice(1, -2).map(([at]) => at);
  for (const a of [0.12, Math.PI - 0.12]) sewn(b, on, rows.map((at) => [at, a] as const), 0.0022, (_, at) => fingerSkin(f, at), 0.0009);
  // The middle knuckle, on the bones of the rows it lies between.
  worn(b, on, 1.0, Math.PI / 2, 0.17, 0.62, (at) => fingerSkin(f, at < 1 ? 0.92 : 1.07), 0.0013);
}

function thumb(b: MeshBuilder, rig: Rig): void {
  const { on, skin } = thumbOn(rig);
  sheet(b, {
    nu: THUMB_ROUND, nv: THUMB.length - 1, closed: true, flip: true, color: C.glove,
    at: (i, j) => {
      const a = column(i, THUMB_ROUND);
      return { p: on(j, a), paint: shade((Math.sin(a) * 0.8 + 0.5) * THUMB[j]![3]), skin: skin(j) };
    },
  });
  // Set in with a seam round its root, and sewn along its outer edge to the tip.
  sewn(b, on, [-0.4, 0.3, 1, 1.7, 2.4, 3.1].map((a) => [3, a] as const), 0.0022, () => skin(3), 0.001);
  sewn(b, on, [3, 4, 5, 6, 7, 8, 9, 10].map((row) => [row, 0.35] as const), 0.0022, (_, row) => skin(row), 0.0009);
  worn(b, on, 9, 0.35 + Math.PI / 2, 0.6, 0.55, skin, 0.0008);
}

export function glove(b: MeshBuilder, rig: Rig): void {
  const wrist = rig.restPos[B.handL]!;
  const on: Surface = (x, a, off = 0) => palmAt(x, a, off).add(wrist);
  fine(b, 0.6, () => {
    palm(b, on);
    for (let f = 1; f < 5; f++) finger(b, rig, f);
    thumb(b, rig);
  });
}
