/**
 * The fist of her left gauntlet, in places measured from the wrist, built with the hand open as the bones rest: the hand's
 * brass block, four plated fingers on the middle finger's two bones, three red knuckle plates, and the thumb.
 */
import { Quaternion, Vector2, Vector3 } from 'three';
import { lerp } from '../../core/math';
import { B, fingerBone } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import type { Rig } from '../rig';
import { lathe, plate } from '../voss/clockworkKit';
import { shade } from '../voss/figureCloth';
import { C } from './build';
import { rivet } from './figureFittings';
import { fine, grid, ringX, tube } from './gauntletsForm';

const TURN = Math.PI * 2;
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const BACKWARD = new Vector3(0, 0, -1);

/** The joints of the fingers along the hand: knuckle and middle joint. */
export const KNUCKLE = 0.128;
const MIDDLE = 0.173;
/** The middle of each finger across the hand, the thumb's side first. */
const FINGERS = [0.0525, 0.0175, -0.0175, -0.0525] as const;

/** A segment of a finger: a squarish bar, rounded into its joints. */
function segment(b: MeshBuilder, from: number, to: number, z: number, half: number, wide: number, skin: Skin): void {
  const rows = ([[-0.6, 0], [-0.5, 0.7], [0, 1], [1, 1], [1.3, 0.82], [1.5, 0]] as const).map(([at, size], k) => {
    const x = k < 2 ? from + at * half : k > 3 ? to + (at - 1) * half * 0.8 : lerp(from, to, at);
    return ringX(12, x, 0, z, half * size, wide * (size === 0 ? 0 : 0.5 + 0.5 * size), 3.4);
  });
  grid(b, rows, C.brass, skin, { closed: true, paint: (i) => shade((Math.cos((i * TURN) / 12) + 0.55) * 0.05) });
}

/** A pin across the hand that fingers turn on, its riveted ends seen at both sides. */
function pin(b: MeshBuilder, x: number, r: number, half: number, skin: Skin): void {
  const f = { at: new Vector3(x, 0, 0), u: X, w: Y };
  lathe(b, f, [[0, -half - 0.004], [r * 0.45, -half - 0.003, C.brassPale], [r * 0.55, -half], [r, -half], [r, half, C.ironDeep],
    [r * 0.55, half], [r * 0.45, half + 0.003, C.brassPale], [0, half + 0.004, C.brassPale]], 10, C.ironDeep, skin);
}

function fingers(b: MeshBuilder, hand: number, first: number, second: number): void {
  const near: Skin = [first, first, 0];
  const far: Skin = [second, second, 0];
  fine(b, 0.75, () => {
    for (const z of FINGERS) {
      segment(b, KNUCKLE + 0.006, MIDDLE - 0.001, z, 0.029, 0.0158, near);
      segment(b, MIDDLE + 0.001, MIDDLE + 0.04, z, 0.025, 0.0153, far);
      // A plate on each finger: the face of the fist when it is closed.
      plate(b, { at: new Vector3((KNUCKLE + MIDDLE) / 2 + 0.004, 0.027, z), u: X, w: BACKWARD },
        [[[-0.016, -0.011], [0.015, -0.011], [0.019, 0], [0.015, 0.011], [-0.016, 0.011]].map(([x, y]) => new Vector2(x, y))],
        { h0: 0, h1: 0.006, bevel: 0.0026, color: C.brass, edge: C.brassPale, skin: near });
    }
  });
  fine(b, 0.6, () => {
    pin(b, KNUCKLE, 0.024, 0.0695, [hand, hand, 0]);
    pin(b, MIDDLE, 0.016, 0.0672, near);
  });
}

/** Along the hand, the middle's height, half height, half width. */
const BLOCK: readonly (readonly [x: number, y: number, ry: number, rz: number])[] = [
  [0.014, 0.003, 0, 0], [0.015, 0.003, 0.038, 0.05], [0.024, 0.004, 0.046, 0.059], [0.06, 0.006, 0.05, 0.069],
  [0.096, 0.007, 0.05, 0.072], [0.116, 0.008, 0.047, 0.07], [0.125, 0.01, 0.03, 0.064], [0.127, 0.01, 0, 0],
];

function block(b: MeshBuilder, skin: Skin): void {
  grid(b, BLOCK.map(([x, y, ry, rz]) => ringX(22, x, y, 0, ry, rz, 3.6)), C.brass, skin, {
    closed: true, paint: (i) => shade((Math.cos((i * TURN) / 22) + 0.6) * 0.04),
  });
  // An iron band round the root of the hand.
  const band = (x: number, out: number): Vector3[] => ringX(22, x, 0.0045, 0, 0.0465 + out, 0.06 + out, 3.6);
  grid(b, [band(0.022, -0.004), band(0.024, 0.0025), band(0.037, 0.004), band(0.04, -0.002)], C.iron, skin,
    { closed: true, paint: (i) => shade((Math.cos((i * TURN) / 22) + 0.5) * 0.04) });
  // The plate on the back of the hand.
  fine(b, 0.7, () => {
    plate(b, { at: new Vector3(0.066, 0.052, 0), u: X, w: BACKWARD },
      [[[-0.022, -0.03], [-0.012, -0.044], [0.022, -0.048], [0.022, 0.048], [-0.012, 0.044], [-0.022, 0.03]].map(([x, y]) => new Vector2(x, y))],
      { h0: 0, h1: 0.009, bevel: 0.004, color: C.brass, edge: C.brassPale, skin });
    for (const [x, z] of [[0.055, 0.032], [0.055, -0.032], [0.076, 0.035], [0.076, -0.035], [0.05, 0]] as const) {
      rivet(b, { at: new Vector3(x, 0.061, z), u: X, w: BACKWARD, skin }, 0.0048, C.brassPale);
    }
  });
}

/** Round the knuckle: the angle from straight up toward the fingers, and how far out the plate's top lies. */
const ARCH: readonly (readonly [turn: number, r: number, follow: number])[] = [
  [-0.74, 0.074, 0], [-0.6, 0.0745, 0], [-0.3, 0.066, 0], [0, 0.0615, 0], [0.3, 0.059, 0.08], [0.6, 0.056, 0.3], [0.85, 0.054, 0.55], [1.02, 0.052, 0.72],
];

/** Three red plates over the knuckles, their brass edges worn unevenly. */
function knuckles(b: MeshBuilder, hand: number, first: number): void {
  const half = 0.0228;
  /** The front rows go part of the way with the fingers, so that closed they lie over the face of the fist. */
  const skin = (t: number): Skin => [hand, first, ARCH[t]![2]];
  fine(b, 0.6, () => {
    for (const [k, z] of [0.047, 0, -0.047].entries()) {
      /** `s` across the plate from one side to the other, `t` its row, `off` out from it. */
      const at = (s: number, t: number, off: number): Vector3 => {
        const [turn, r] = ARCH[t]!;
        // Highest along its middle.
        const out = r - 0.004 * s * s + off + (k === 1 ? 0.0015 : 0);
        return new Vector3(KNUCKLE + Math.sin(turn) * out, Math.cos(turn) * out, z + s * half);
      };
      const top = ARCH.length - 1;
      // Worn: the edge is broader in some places than in others.
      const edge = (t: number, side: number): number => side * (0.74 - 0.16 * Math.abs(Math.sin(t * 2.3 + k * 1.9 + side)));
      const strip = (from: (t: number) => number, to: (t: number) => number, off: number, first: number, last: number, color: number): void => {
        const rows = ARCH.slice(first, last + 1).map((_, i) => [from(i + first), (from(i + first) + to(i + first)) / 2, to(i + first)].map((s) => at(s, i + first, off)));
        grid(b, rows, color, (j) => skin(j + first), { paint: () => 0.93 });
      };
      strip((t) => edge(t, -1), (t) => edge(t, 1), 0, 1, top - 1, C.plate);
      strip(() => -1, (t) => edge(t, -1), 0.0014, 0, top, C.brassPale);
      strip((t) => edge(t, 1), () => 1, 0.0014, 0, top, C.brassPale);
      strip((t) => edge(t, -1), (t) => edge(t, 1), 0.0014, 0, 1, C.brassPale);
      strip((t) => edge(t, -1), (t) => edge(t, 1), 0.0014, top - 1, top, C.brassPale);
      // The cut edges down to the hand.
      for (const s of [-1, 1]) {
        grid(b, ARCH.map((_, t) => (s < 0 ? [at(s, t, -0.011), at(s, t, 0.0014)] : [at(s, t, 0.0014), at(s, t, -0.011)])), C.brassDeep, skin, { paint: () => 0.3 });
      }
      // Closed at both ends, the front one run the other way round.
      for (const [t, s] of [[0, 1], [top, -1]] as const) {
        const row = (off: number): Vector3[] => [-1, -0.5, 0, 0.5, 1].map((v) => at(v * s, t, off));
        grid(b, [row(-0.011), row(0.0014)], C.brass, skin(t), { paint: () => 0.9 });
      }
      for (const [s, t] of [[-0.5, 2], [0.5, 2]] as const) {
        const [turn] = ARCH[t]!;
        rivet(b, { at: at(s, t, 0.001), u: X.clone().applyAxisAngle(BACKWARD, turn), w: BACKWARD, skin: skin(t) }, 0.0042, C.brassPale);
      }
    }
  });
}

/** How a bone of the thumb is turned with the hand closed, as the solver turns it. */
const bend = (seg: number): Quaternion => new Quaternion().setFromAxisAngle(Y, 0.35 + seg * 0.35)
  .multiply(new Quaternion().setFromAxisAngle(BACKWARD, 0.25 + seg * 0.2));

/**
 * The thumb as it lies across the front of the closed fist, joint by joint: down past the index finger's side, round its fold,
 * and over the middle parts of index and middle finger, its tip where the ring finger begins. It touches them and cuts into neither.
 */
const THUMB = [new Vector3(0.03, -0.024, 0.05), new Vector3(0.058, -0.081, 0.078), new Vector3(0.128, -0.099, 0.084), new Vector3(0.146, -0.088, 0.008)];
const THICK = [0.031, 0.025, 0.02, 0.019] as const;

/**
 * It is shaped where it is seen, across the closed fist, and each piece is then taken back by its bone's turn to where it
 * lies with the hand open.
 */
function thumb(b: MeshBuilder, rig: Rig): void {
  const wrist = rig.restPos[B.handL];
  const rest = [0, 1, 2].map((s) => rig.restPos[fingerBone('L', 0, s)].clone().sub(wrist));
  const closed = [rest[0]!.clone()];
  for (let s = 1; s < 3; s++) closed.push(rest[s]!.clone().sub(rest[s - 1]!).applyQuaternion(bend(s - 1)).add(closed[s - 1]!));
  fine(b, 0.75, () => {
    for (let seg = 0; seg < 3; seg++) {
      const bone = fingerBone('L', 0, seg);
      const back = bend(seg).invert();
      const open = (p: Vector3): Vector3 => p.clone().sub(closed[seg]!).applyQuaternion(back).add(rest[seg]!);
      const from = THUMB[seg]!;
      const to = THUMB[seg + 1]!;
      const [r0, r1] = [THICK[seg]!, THICK[seg + 1]!];
      const way = to.clone().sub(from).normalize();
      const at = (t: number): Vector3 => open(from.clone().lerp(to, t));
      const past = (d: number): Vector3 => open(to.clone().addScaledVector(way, d));
      const path = [open(from.clone().addScaledVector(way, -r0 * 0.6)), at(0), at(0.3), at(0.82), past(0), past(r1 * 0.55), past(r1 * 0.85)];
      tube(b, path, [0, r0 * 0.92, r0, r1, r1 * 0.95, r1 * 0.68, 0], {
        sides: 11, color: C.brass, skin: [bone, bone, 0], paint: (_, j) => (j === 1 ? 0.25 : 1),
      });
      if (seg > 0) {
        const band = [at(-0.04), at(0.02), at(0.16), at(0.2)];
        tube(b, band, [r0 * 0.8, r0 * 1.1, r0 * 1.1, r0 * 0.8], { sides: 11, color: C.iron, skin: [bone, bone, 0] });
      }
    }
  });
}

export function gauntletFist(b: MeshBuilder, rig: Rig): void {
  const skin: Skin = [B.handL, B.handL, 0];
  block(b, skin);
  fingers(b, B.handL, fingerBone('L', 2, 0), fingerBone('L', 2, 1));
  knuckles(b, B.handL, fingerBone('L', 2, 0));
  thumb(b, rig);
}
