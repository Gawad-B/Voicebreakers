/**
 * His lamp: a brass lighthouse lamp as large as a barrel. A domed back of turned rings, a belt of rivets, ribbed glass in steps
 * behind a cage of six bars, rings of glass round a bull's eye in front, a vented chimney with a hat and a handle bound in leather.
 */
import { Vector3 } from 'three';
import { fine } from '../marrow/figureFittings';
import type { MeshBuilder, Skin } from '../meshBuilder';
import type { Seat } from '../voss/clockwork';
import { sweep } from '../voss/clockworkKit';
import { sheet } from '../voss/figureCloth';
import { C } from './build';
import { AHEAD, RIGHT, UP, at, facing, rivet, round, spun, tube } from './lampKit';
import type { Band } from './lampKit';

const ROUND = 24;
/** The glass's own light, and that of its brighter ribs. */
const LIT = -0.12;
const BRIGHT = -0.3;
/** In the grooves the metal is dark. */
const DARK = 0.2;

const BACK: readonly Band[] = [
  { color: C.brassPale, rings: [[0, -0.262], [0.021, -0.261], [0.027, -0.256]] },
  { color: C.brassDeep, rings: [[0.027, -0.256], [0.042, -0.254], [0.045, -0.248]] },
  { color: C.brass, rings: [[0.045, -0.2505], [0.08, -0.246], [0.108, -0.236], [0.122, -0.2285]] },
  { color: C.brassDeep, rings: [[0.122, -0.2285, DARK], [0.127, -0.219, DARK]] },
  { color: C.brassPale, rings: [[0.127, -0.224], [0.135, -0.2265], [0.143, -0.2205], [0.145, -0.212]] },
  { color: C.brass, rings: [[0.145, -0.2125], [0.166, -0.198], [0.181, -0.182], [0.186, -0.173]] },
  { color: C.brassDeep, rings: [[0.186, -0.173], [0.209, -0.171], [0.213, -0.167], [0.213, -0.143], [0.209, -0.139], [0.188, -0.137]] },
  { color: C.brass, rings: [[0.188, -0.137, DARK], [0.187, -0.13], [0.187, -0.099], [0.188, -0.092, DARK]] },
  { color: C.brassPale, rings: [[0.188, -0.092], [0.209, -0.091], [0.214, -0.086], [0.214, -0.064], [0.209, -0.0585], [0.176, -0.057]] },
];

const BARREL: readonly Band[] = Array.from({ length: 5 }, (_, i): Band[] => {
  const s = -0.057 + i * 0.049;
  return [
    { color: C.glass, glow: LIT, rings: [[0.178, s, 0.3], [0.196, s + 0.005]] },
    { color: C.glassRib, glow: BRIGHT, rings: [[0.196, s + 0.005], [0.2035, s + 0.018], [0.203, s + 0.028]] },
    { color: C.glass, glow: LIT, rings: [[0.203, s + 0.028], [0.178, s + 0.049, 0.3]] },
  ];
}).flat();

const BEZEL: readonly Band[] = [
  { color: C.brassDeep, rings: [[0.176, 0.186, DARK], [0.203, 0.185]] },
  { color: C.brass, rings: [[0.203, 0.185], [0.219, 0.187], [0.227, 0.194], [0.229, 0.204], [0.224, 0.214]] },
  { color: C.brassPale, rings: [[0.224, 0.214], [0.215, 0.2205], [0.2, 0.223], [0.187, 0.2205]] },
  { color: C.brassDeep, rings: [[0.187, 0.2205, DARK], [0.18, 0.206, DARK]] },
];

const FRONT: readonly Band[] = [
  { color: C.glass, glow: LIT, rings: [[0.181, 0.205, 0.3], [0.172, 0.222], [0.137, 0.231]] },
  { color: C.glassRib, glow: BRIGHT, rings: [[0.137, 0.231], [0.133, 0.24]] },
  { color: C.glass, glow: LIT, rings: [[0.133, 0.238, 0.3], [0.125, 0.242], [0.096, 0.248]] },
  { color: C.glassRib, glow: BRIGHT, rings: [[0.096, 0.248], [0.092, 0.256]] },
  { color: C.glass, glow: LIT, rings: [[0.092, 0.254, 0.3], [0.085, 0.257], [0.056, 0.261]] },
  { color: C.glassRib, glow: BRIGHT, rings: [[0.056, 0.261], [0.051, 0.267], [0.024, 0.2715], [0.012, 0.274]] },
];

/** The bull's eye, whose glow is the fighter's own and can flare. */
const EYE: readonly Band[] = [{ color: C.glassRib, glow: 1, rings: [[0.012, 0.274], [0.008, 0.279], [0.002, 0.281], [0, 0.281]] }];

function cage(b: MeshBuilder, skin: Skin, seat: Seat): void {
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 6 + (i * Math.PI) / 3;
    const across = new Vector3().addScaledVector(RIGHT, -Math.sin(a)).addScaledVector(UP, Math.cos(a));
    // Flat bars with their edges cut, a little thicker where they are fixed.
    const rings = ([[-0.072, 0.2125, 0.0125], [-0.045, 0.2125, 0.0095], [0.17, 0.2145, 0.0095], [0.196, 0.219, 0.0125]] as const).map(([s, r, half]) =>
      ([[-1, 0], [-0.62, 0.0065], [0.62, 0.0065], [1, 0], [0.7, -0.005], [-0.7, -0.005]] as const).map(([x, up]) => round(a, r + up, s).addScaledVector(across, x * half)));
    sweep(b, rings, { color: (k) => (k === 1 ? C.brassPale : C.brass), skin: () => skin });
    rivet(b, facing(round(a, 0.2135, -0.075), round(a, 1, 0).sub(at(0)), skin), 0.0068, C.brassDeep);
    rivet(b, facing(round(a, 0.2075, 0.2215), AHEAD, skin), 0.0072, C.brassDeep);
  }
  // A hoop half way holds them together.
  spun(b, seat, ROUND, [{ color: C.brass, rings: [[0.2065, 0.06], [0.2165, 0.0595], [0.2185, 0.066], [0.2165, 0.0725], [0.2065, 0.072]] }]);
}

/** The chimney over the belt: a stepped foot, a ring of vents and a hat. */
function chimney(b: MeshBuilder, skin: Skin): void {
  const seat: Seat = { at: at(-0.125), u: AHEAD, w: RIGHT, skin };
  spun(b, seat, 14, [
    { color: C.brass, rings: [[0.068, 0.17], [0.062, 0.19], [0.052, 0.2025]] },
    { color: C.brassPale, rings: [[0.052, 0.2025], [0.056, 0.2065], [0.052, 0.2105], [0.044, 0.2115]] },
    { color: C.ink, rings: [[0.044, 0.2115, DARK], [0.029, 0.2115, DARK], [0.029, 0.242, DARK]] },
    { color: C.brassDeep, rings: [[0.029, 0.24, DARK], [0.064, 0.2405, DARK]] },
    { color: C.brassPale, rings: [[0.064, 0.2405], [0.068, 0.2445], [0.064, 0.249]] },
    { color: C.brass, rings: [[0.064, 0.249], [0.052, 0.2595], [0.034, 0.268], [0.018, 0.2725]] },
    { color: C.brassPale, rings: [[0.018, 0.2725], [0.0125, 0.275], [0.0155, 0.2815], [0.0105, 0.2885], [0, 0.29]] },
  ]);
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) * Math.PI) / 4;
    const out = AHEAD.clone().multiplyScalar(Math.cos(a)).addScaledVector(RIGHT, Math.sin(a));
    const side = out.clone().cross(UP);
    const bar = (y: number): Vector3[] => ([[-1, 0.0305], [1, 0.0305], [1, 0.0385], [-1, 0.0385]] as const).map(([x, r]) => at(-0.125, 0, y).addScaledVector(out, r).addScaledVector(side, x * 0.0062));
    sweep(b, [bar(0.21), bar(0.242)], { color: () => C.brass, skin: () => skin });
  }
}

/** Two feet and a bar, bound with leather where it is held. */
function handle(b: MeshBuilder, skin: Skin): void {
  const bow = [at(-0.052, 0, 0.206), at(-0.046, 0, 0.236), at(-0.022, 0, 0.268), at(0.03, 0, 0.283), at(0.0875, 0, 0.286), at(0.145, 0, 0.282), at(0.182, 0, 0.262), at(0.2, 0, 0.222)];
  tube(b, bow, { radius: (t) => 0.0125 + 0.004 * Math.max(0, 1 - Math.min(t, 1 - t) * 12), sides: 8, rings: 14, color: C.brass, skin: () => skin });
  for (const [s, r, y] of [[-0.052, 0.024, 0.212], [0.2, 0.021, 0.226]] as const) {
    spun(b, { at: at(s), u: AHEAD, w: RIGHT, skin }, 10, [{ color: C.brassDeep, rings: [[r, y - 0.008], [r, y + 0.002], [0.012, y + 0.007]] }]);
  }
  const grip: Seat = { at: at(0, 0, 0.2855), u: RIGHT, w: UP, skin };
  const wraps = 7;
  const rings = Array.from({ length: wraps * 2 + 1 }, (_, k) => [k % 2 === 0 ? 0.0185 : 0.022, 0.043 + (k * 0.089) / (wraps * 2), k % 2 === 0 ? DARK : 1] as const);
  spun(b, grip, 9, [
    { color: C.brassPale, rings: [[0.012, 0.0365], [0.0215, 0.037], [0.0215, 0.043], [0.0185, 0.0435]] },
    { color: C.strap, rings },
    { color: C.brassPale, rings: [[0.0185, 0.1315], [0.0215, 0.132], [0.0215, 0.138], [0.012, 0.1385]] },
  ]);
}

/** Small things on the housing: the rivets of the belt, and the maker's plate with its lines on either side. */
function fittings(b: MeshBuilder, skin: Skin): void {
  for (let k = 0; k < 14; k++) {
    const a = ((k + 0.5) * Math.PI * 2) / 14;
    rivet(b, facing(round(a, 0.2125, -0.155), round(a, 1, 0).sub(at(0)), skin), 0.0062, C.brassPale);
  }
  for (const middle of [Math.PI - 0.52, 0.52]) {
    sheet(b, {
      nu: 4, nv: 1, color: C.dial, back: { thickness: 0.002, color: C.brassDeep, only: () => false },
      at: (i, j) => ({ p: round(middle + (i / 4 - 0.5) * 0.44, 0.1895, -0.126 + j * 0.022), skin }),
    });
    fine(b, 0, () => {
      for (const [s, long] of [[-0.1205, 0.32], [-0.1155, 0.2], [-0.1105, 0.27]] as const) {
        sheet(b, { nu: 3, nv: 1, color: C.ink, at: (i, j) => ({ p: round(middle + (i / 3 - 0.5) * long, 0.1902, s + j * 0.0018), skin }) });
      }
    });
  }
}

/** The fork that carries it: a flat iron bow from side to side under the lamp, on a pin with a brass cap at each end. */
function fork(b: MeshBuilder, skin: Skin): void {
  const way = [[0.231, 0.012], [0.231, -0.03], [0.229, -0.085], [0.212, -0.15], [0.172, -0.211], [0.11, -0.247], [0.04, -0.262], [0, -0.264]] as const;
  const points = [...way, ...way.slice(0, -1).reverse().map(([x, y]) => [-x, y] as const)];
  const rings = points.map(([x, y], k) => {
    const [p, q] = [points[Math.max(0, k - 1)]!, points[Math.min(points.length - 1, k + 1)]!];
    const along = new Vector3().addScaledVector(RIGHT, q[0] - p[0]).addScaledVector(UP, q[1] - p[1]).normalize();
    const out = along.clone().cross(AHEAD).normalize();
    // Broad at its foot and lighter toward the pins.
    const half = 0.017 + 0.007 * Math.max(0, 1 - Math.abs(k - 7) / 4);
    const s = -0.04 - 0.02 * Math.min(1, -Math.min(0, y) / 0.2);
    return ([[-1, -0.004], [-0.8, -0.0075], [0.8, -0.0075], [1, -0.004], [1, 0.004], [0.8, 0.0075], [-0.8, 0.0075], [-1, 0.004]] as const)
      .map(([z, t]) => at(s, x, y).addScaledVector(AHEAD, z * half).addScaledVector(out, t));
  });
  sweep(b, rings, { color: () => C.iron, skin: () => skin });
  for (const s of [1, -1]) {
    const seat = facing(at(-0.04), RIGHT.clone().multiplyScalar(s), skin);
    spun(b, seat, 12, [
      { color: C.brassDeep, rings: [[0.034, 0.194], [0.032, 0.217], [0.02, 0.219]] },
      { color: C.iron, rings: [[0.029, 0.221], [0.03, 0.225], [0.03, 0.238], [0.027, 0.2415]] },
      { color: C.brass, rings: [[0.02, 0.2415], [0.02, 0.247], [0.016, 0.253], [0, 0.256]] },
    ]);
  }
}

export function lamp(b: MeshBuilder, skin: Skin): void {
  const seat: Seat = { at: at(0), u: RIGHT, w: UP, skin };
  spun(b, seat, ROUND, BACK);
  fine(b, 0.25, () => {
    spun(b, seat, ROUND, BARREL);
    spun(b, seat, ROUND, FRONT);
    spun(b, seat, 12, EYE);
  });
  spun(b, seat, ROUND, BEZEL);
  fine(b, 0.6, () => {
    cage(b, skin, seat);
    chimney(b, skin);
    handle(b, skin);
    fittings(b, skin);
  });
  fine(b, 0.8, () => fork(b, skin));
}
