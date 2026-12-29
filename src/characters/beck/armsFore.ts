/** His left forearm, bare and sinewy from the elbow down, and the wide cuff of the glove, strapped at the wrist. */
import { B } from '../bones';
import { fine, sewn } from '../marrow/figureFittings';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { lathe } from '../voss/clockworkKit';
import { creases, folded, seatOn, shade, sheet } from '../voss/figureCloth';
import type { Fold, Surface } from '../voss/figureCloth';
import { curves } from '../voss/figureForm';
import { column } from './armsForm';
import { C } from './build';
import { ELBOW, arm, armSkin } from './figureForm';

/** As many as the upper arm has, whose last ring is the first one here. */
const ROUND = 20;
const ROWS = [ELBOW, 0.344, 0.359, 0.376, 0.396, 0.42, 0.447, 0.476, 0.505, 0.533, 0.555] as const;
/** Turns angles round the arm into metres. */
const RADIUS = 0.05;

/** Its underside lies in the shade, as that of the upper arm does. */
const under = (a: number): number => (Math.abs(Math.atan2(Math.sin(a + 1.6), Math.cos(a + 1.6))) - 0.7) * 0.05;

/** Pressed in and drawn: long lean muscles that run out into sinews, and the fold of the elbow. */
const MUSCLES: readonly Fold[] = [
  [1.15, 0.352, 0.42, 0.505, 0.017, 0.0022, 0.006], [2.2, 0.372, 2.55, 0.515, 0.0125, 0.0018, -0.003], [-0.35, 0.385, -0.5, 0.52, 0.01, 0.0014, 0],
  [2.9, 0.352, 3.35, 0.43, 0.012, 0.0014, 0.002], [1.55, 0.45, 1.5, 0.528, 0.006, 0.0008, 0],
];

const skin: Surface = (along, a, off = 0) => arm(along, a, off);

function bare(b: MeshBuilder): void {
  sheet(b, {
    nu: ROUND, nv: ROWS.length - 1, closed: true, flip: true, color: C.skin,
    beyond: (i, j) => arm(j < 0 ? ELBOW - 0.01 : 0.565, column(i, ROUND)),
    at: (i, j) => {
      const along = ROWS[j]!;
      const a = column(i, ROUND);
      const { press } = folded(MUSCLES, a, along, RADIUS);
      return { p: arm(along, a, j === 0 ? 0 : -press), calm: arm(along, a), paint: shade(Math.min(under(a), 0.522 - along)), skin: armSkin('L', along) };
    },
  });
  creases(b, skin, MUSCLES, RADIUS, (h) => armSkin('L', h), C.skin, 0.0007);
}

/** The cuff by the place along the arm: how far it stands off, wide open toward the elbow. */
const CUFF = curves([[0.508, 0.0245], [0.52, 0.0235], [0.545, 0.0195], [0.575, 0.0135], [0.6, 0.0085], [0.615, 0.0058], [0.628, 0.006], [0.64, 0.0075], [0.65, 0.005]]);
const FORE: Skin = rigid(B.foreArmL);
const cuffOn: Surface = (along, a, off = 0) => arm(along, a, CUFF(along, 1) + off);
/** Its open edge is cut in a shallow bow, longest over the back of the arm. */
const edge = (a: number): number => 0.514 - 0.006 * Math.sin(a);
const CUFF_ROWS = [0, 0.09, 0.25, 0.45, 0.62, 0.76, 0.87, 0.95, 1] as const;
const CUFF_FOLDS: readonly Fold[] = [[0.2, 0.612, 0.75, 0.55, 0.015, 0.002, 0.002], [2.4, 0.612, 2.0, 0.555, 0.014, 0.002, 0], [3.7, 0.612, 3.9, 0.56, 0.014, 0.002, 0], [-0.9, 0.612, -0.7, 0.56, 0.013, 0.002, 0]];

function cuff(b: MeshBuilder): void {
  const cols = 22;
  const place = (t: number, a: number): number => edge(a) + (0.646 - edge(a)) * t;
  sheet(b, {
    nu: cols, nv: CUFF_ROWS.length - 1, closed: true, flip: true, color: C.glove,
    at: (i, j) => {
      const a = column(i, cols);
      const along = place(CUFF_ROWS[j]!, a);
      const { press } = folded(CUFF_FOLDS, a, along, RADIUS);
      return { p: cuffOn(along, a, -press), calm: cuffOn(along, a), paint: shade((Math.sin(a) + 0.5) * 0.06), skin: FORE };
    },
  });
  creases(b, cuffOn, CUFF_FOLDS, RADIUS, () => FORE, C.glove, 0.0008);
  // Its edge is bound with a darker strip that turns inside; inside it is dark.
  const rim = [[0.013, 0.0014], [0.012, 0.003], [-0.0015, 0.0034], [-0.0035, 0.0005], [-0.001, -0.0035], [0.03, -0.0065]] as const;
  sheet(b, {
    nu: cols, nv: rim.length - 1, closed: true, flip: false, color: C.gloveDeep,
    at: (i, j) => {
      const a = column(i, cols);
      const [along, off] = rim[j]!;
      return { p: cuffOn(edge(a) + along, a, off), paint: j < 4 ? 1 : 0.1, skin: FORE };
    },
  });
  // Closed toward the hand, whose ball turns in it.
  sheet(b, {
    nu: cols, nv: 2, closed: true, flip: true, color: C.gloveDeep,
    at: (i, j) => ({ p: arm(0.646 - j * 0.003, column(i, cols), CUFF(0.646, 1) - [0, 0.006, 0.02][j]!), paint: 0.1, skin: FORE }),
  });
  // One seam along the outside, and one round it where the cuff is set on.
  for (const a of [Math.PI + 0.35]) sewn(b, cuffOn, [0.532, 0.55, 0.57, 0.588, 0.604].map((x) => [x, a] as const), 0.0024, () => FORE, 0.0011);
  const round = Array.from({ length: cols + 1 }, (_, k) => [0.531 - 0.006 * Math.sin(column(k, cols)), column(k, cols)] as const);
  sewn(b, cuffOn, round, 0.0016, () => FORE, 0.0011);
}

/** A strap drawn tight round the wrist, its end through a small brass buckle on the back. */
function strap(b: MeshBuilder): void {
  const cols = 22;
  const profile = [[-0.0095, -0.002], [-0.01, 0.0025], [-0.008, 0.0045], [0.008, 0.0045], [0.01, 0.0025], [0.0095, -0.002]] as const;
  sheet(b, {
    nu: cols, nv: profile.length - 1, closed: true, flip: true, color: C.strap,
    at: (i, j) => {
      const [along, off] = profile[j]!;
      return { p: cuffOn(0.62 + along, column(i, cols), off), paint: j === 0 || j === 5 ? 0.15 : 1, skin: FORE };
    },
  });
  const seat = seatOn(cuffOn, 0.62, 1.95, 0.0046, FORE);
  const out = seat.u.clone().cross(seat.w);
  // Angles run toward the top here, so that the seat looks inward: it is turned about.
  const s = out.dot(cuffOn(0.62, 1.95, 0.02).sub(seat.at)) > 0 ? seat : { ...seat, u: seat.u.clone().negate() };
  const n = s.u.clone().cross(s.w);
  fine(b, 0.6, () => {
    const bar = [[1, 0], [1, 0.0035], [0, 0.0035], [0, 0]] as const;
    sheet(b, {
      nu: 4, nv: 3, closed: true, color: C.brass,
      at: (i, j) => {
        const [x, y] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][i] as [number, number];
        const [wide, up] = bar[j]!;
        return { p: s.at.clone().addScaledVector(s.u, x * (0.0075 + wide * 0.0042)).addScaledVector(s.w, y * (0.0095 + wide * 0.0042)).addScaledVector(n, up), skin: FORE };
      },
    });
    const stud = seatOn(cuffOn, 0.62, 2.62, 0.0046, FORE);
    lathe(b, { ...stud, u: stud.u.clone().negate() }, [[0.0045, -0.001], [0.0036, 0.0022], [0, 0.0034]], 8, C.brass, FORE);
  });
}

export function forearm(b: MeshBuilder): void {
  fine(b, 0.8, () => bare(b));
  fine(b, 0.8, () => {
    cuff(b);
    strap(b);
  });
}
