/**
 * The forearm of her left gauntlet, in places measured from the wrist along the arm stretched out: the hard iron collar,
 * two brass plates that overlap, their rivets and glowing slits, the piston on the outside with its rod to the fist, and
 * the iron bellows that closes the wrist.
 */
import { Vector3 } from 'three';
import { lerp, smoothstep } from '../../core/math';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { lathe } from '../voss/clockworkKit';
import { shade } from '../voss/figureCloth';
import { C } from './build';
import { rivet } from './figureFittings';
import { fine, grid, ringX, tube } from './gauntletsForm';

const AROUND = 24;
const TURN = Math.PI * 2;

/** Along the arm and the radius there; it begins 0.33 m from the shoulder joint. */
type Step = readonly [x: number, r: number];
const UPPER: readonly Step[] = [[-0.119, 0.0495], [-0.112, 0.0535], [-0.09, 0.0575], [-0.07, 0.0615], [-0.052, 0.064]];
const LOWER: readonly Step[] = [[-0.068, 0.0675], [-0.06, 0.071], [-0.038, 0.0755], [-0.022, 0.0775], [-0.012, 0.0755]];

/** A little deeper across than high, as a forearm is. */
const WIDE = 1.04;

const radius = (steps: readonly Step[], x: number): number => {
  let i = 0;
  while (i + 2 < steps.length && steps[i + 1]![0] < x) i++;
  const [a, b] = [steps[i]!, steps[i + 1]!];
  return lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]));
};

/** A place on a plate: along the arm, round it from the top toward the thumb, and metres off. */
const on = (steps: readonly Step[], x: number, a: number, off = 0): Vector3 => {
  const r = radius(steps, x) + off;
  return new Vector3(x, Math.cos(a) * r, Math.sin(a) * r * WIDE);
};

/** The underside lies in shade, and further round near the wrist. */
const under = (i: number, border: number): number => shade((Math.cos((i * TURN) / AROUND) - border) * 0.045);

function shell(b: MeshBuilder, steps: readonly Step[], skin: Skin, covered: number): void {
  const rows = steps.filter((_, i) => i !== 2).map(([x, r]) => ringX(AROUND, x, 0, 0, r, r * WIDE));
  grid(b, rows, C.brass, skin, {
    closed: true,
    // Under the lip of the plate that lies over it.
    paint: (i, j) => Math.min(under(i, -0.45), rows[j]![0]!.x > covered ? 0.25 : 1),
  });
  // The raised lip at its upper end, with the step down behind it.
  const [x, r] = steps[0]!;
  const lip = (at: number, out: number): Vector3[] => ringX(AROUND, x + at, 0, 0, r + out, (r + out) * WIDE);
  grid(b, [lip(0, -0.01), lip(0, 0.0035)], C.brassDeep, skin, { closed: true, paint: () => 0.3 });
  grid(b, [lip(0, 0.0035), lip(0.007, 0.0045)], C.brassPale, skin, { closed: true, paint: (i) => under(i, -0.45) });
  grid(b, [lip(0.007, 0.0045), lip(0.009, radius(steps, x + 0.009) - r)], C.brass, skin, { closed: true, paint: () => 0.3 });
}

function collar(b: MeshBuilder, skin: Skin): void {
  // Its mouth hugs the bare arm.
  const ring = (x: number, r: number, wide = WIDE): Vector3[] => ringX(AROUND, x, 0, 0, r, r * wide);
  grid(b, [ring(-0.131, 0.036, 1.16), ring(-0.139, 0.0435, 1.08)], C.ironDeep, skin, { closed: true, paint: () => 0.25 });
  grid(b, [ring(-0.139, 0.0435, 1.08), ring(-0.14, 0.051), ring(-0.136, 0.0555)], C.iron, skin, { closed: true, paint: (i) => under(i, -0.35) });
  grid(b, [ring(-0.136, 0.0555), ring(-0.119, 0.057)], C.iron, skin, { closed: true, paint: (i) => under(i, -0.2) });
  grid(b, [ring(-0.119, 0.057), ring(-0.114, 0.05)], C.ironDeep, skin, { closed: true, paint: (i) => under(i, -0.2) });
  for (let k = 0; k < 5; k++) {
    const a = ((k + 0.5) * TURN) / 5;
    const way = new Vector3(0, Math.cos(a), Math.sin(a));
    rivet(b, { at: new Vector3(-0.1275, way.y * 0.056, way.z * 0.056 * WIDE), u: new Vector3(1, 0, 0), w: new Vector3().crossVectors(way, new Vector3(1, 0, 0)), skin }, 0.0055, C.brassPale);
  }
}

/** A strip lying along a plate from `x0` to `x1`, `half` radians wide at its middle. */
function strip(b: MeshBuilder, x0: number, x1: number, a: number, half: number, off: number, color: number, skin: Skin, glow = 0): void {
  const rows = [0, 0.15, 0.5, 0.85, 1].map((t) => {
    const x = lerp(x0, x1, t);
    const w = half * (t === 0 || t === 1 ? 0.25 : 1);
    return [-w, 0, w].map((d) => on(LOWER, x, a + d, d === 0 ? off + 0.0004 : off));
  });
  grid(b, rows, color, skin, { paint: () => 0.9, glow });
}

/** The two slits the steam glows through, on the outside. */
function slits(b: MeshBuilder, skin: Skin): void {
  fine(b, 0.3, () => {
    for (const a of [0.02, 0.5]) {
      strip(b, -0.057, -0.017, a, 0.13, 0.0012, C.brassPale, skin);
      strip(b, -0.055, -0.019, a, 0.095, 0.0022, C.ink, skin);
      strip(b, -0.051, -0.023, a, 0.04, 0.0032, C.plate, skin, 1);
    }
  });
}

function rivets(b: MeshBuilder, skin: Skin): void {
  for (const [steps, x, count] of [[UPPER, -0.081, 5], [LOWER, -0.0175, 6]] as const) {
    for (let k = 0; k < count; k++) {
      const a = (k * TURN) / count + 1.05;
      const way = new Vector3(0, Math.cos(a), Math.sin(a));
      rivet(b, { at: on(steps, x, a), u: new Vector3(1, 0, 0), w: new Vector3().crossVectors(way, new Vector3(1, 0, 0)), skin }, 0.0056, C.brassPale);
    }
  }
}

/** Outer and a little behind, where it is seen with the fists up. */
const PISTON = -0.82;

function piston(b: MeshBuilder, fore: number, hand: number): void {
  const rigid: Skin = [fore, fore, 0];
  const at = (x: number, r: number): Vector3 => new Vector3(x, Math.cos(PISTON) * r, Math.sin(PISTON) * r);
  /** It leans out toward the fist as the plates under it do. */
  const axis = (x: number): number => lerp(0.077, 0.093, (x + 0.114) / 0.1);
  const along = (steps: readonly (readonly [number, number])[], color: number): void => {
    tube(b, steps.map(([x]) => at(x, axis(x))), steps.map(([, r]) => r), { sides: 10, color, skin: rigid });
  };
  fine(b, 0.6, () => {
    along([[-0.114, 0], [-0.1138, 0.0135], [-0.1, 0.0135], [-0.0998, 0.011]], C.brass);
    along([[-0.1, 0.011], [-0.044, 0.011]], C.iron);
    along([[-0.0442, 0.011], [-0.044, 0.0135], [-0.03, 0.0135], [-0.0298, 0]], C.brass);
    // The two feet it stands on.
    for (const x of [-0.092, -0.042]) tube(b, [at(x, 0.05), at(x, axis(x) - 0.006)], [0.008, 0.006], { sides: 6, color: C.ironDeep, skin: rigid });
    // The rod runs over the wrist and stretches as it bends.
    const end = new Vector3(0.046, 0.053, -0.066);
    tube(b, [at(-0.031, axis(-0.031)), at(0.004, 0.0955), end], [0.0055, 0.0055, 0.0055], {
      sides: 6, color: C.brassPale, skin: (j) => (j === 0 ? rigid : j === 1 ? [fore, hand, 0.5] : [hand, hand, 0]),
    });
    lathe(b, { at: end, u: new Vector3(1, 0, 0), w: new Vector3(0, -0.77, -0.64) },
      [[0.012, -0.014], [0.012, 0.004, C.iron], [0.008, 0.008, C.brassPale], [0, 0.009]], 12, C.iron, [hand, hand, 0]);
  });
}

/** Folds of the bellows, and how many points go round it. */
const FOLDS = 3;
const SIDES = 20;

/**
 * The joint of the wrist: an iron bellows from inside the lower plate to inside the hand's block. It goes over from the
 * forearm's bone to the hand's fold by fold, so that it bends as one skin and leaves no gap however the hand turns.
 */
function bellows(b: MeshBuilder, fore: number, hand: number): void {
  const last = FOLDS * 2;
  const share = (j: number): number => j / last;
  const rows = Array.from({ length: last + 1 }, (_, j) => {
    const t = share(j);
    const out = j % 2 ? 0.0045 : -0.0025;
    // Round at the arm, and as square as the hand's block where it goes into that.
    return ringX(SIDES, lerp(-0.022, 0.024, t), 0.003 * t, 0, lerp(0.0635, 0.0465, t) + out, lerp(0.066, 0.0575, t) + out, lerp(2, 3, t));
  });
  fine(b, 0.4, () => {
    for (let j = 0; j < last; j++) {
      // The slope toward the arm lies in the shade of the fold before it.
      grid(b, [rows[j]!, rows[j + 1]!], j % 2 ? C.iron : C.ironDeep, (k) => [fore, hand, smoothstep(share(j + k))], {
        closed: true, paint: (i) => Math.min(shade((Math.cos((i * TURN) / SIDES) + 0.35) * 0.05), j === 0 ? 0.25 : 0.9),
      });
    }
  });
}

export function gauntletArm(b: MeshBuilder, fore: number, hand: number): void {
  const skin: Skin = [fore, fore, 0];
  collar(b, skin);
  shell(b, UPPER, skin, -0.069);
  shell(b, LOWER, skin, 1);
  // The mouth toward the hand, rolled in to where the bellows begins.
  const [x, r] = LOWER[LOWER.length - 1]!;
  const ring = (dx: number, own: number): Vector3[] => ringX(AROUND, x + dx, 0, 0, own, own * WIDE);
  grid(b, [ring(0, r), ring(0.003, r - 0.003), ring(0.002, r - 0.0075)], C.brassPale, skin, { closed: true, paint: () => 0.9 });
  grid(b, [ring(0.002, r - 0.0075), ring(-0.01, 0.0605)], C.ironDeep, skin, { closed: true, paint: () => 0.25 });
  rivets(b, skin);
  slits(b, skin);
  piston(b, fore, hand);
  bellows(b, fore, hand);
}
