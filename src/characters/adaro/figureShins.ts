/**
 * Her shins: a dancer's calf under sand-coloured bandage, wound aslant to and fro so that its turns cross in front and behind,
 * and the ink-blue ties that gather her trousers over it.
 */
import { lerp } from '../../core/math';
import { B, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import { strap } from '../kettle/figureFittings';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import type { ChainSpec } from '../springs';
import { normalOf, spot } from '../voss/clockworkKit';
import { creases, folded, seatOn, shade, sheet, thread } from '../voss/figureCloth';
import type { Fold, Surface } from '../voss/figureCloth';
import { C } from './build';
import { leg, legSkin } from './figureForm';
import { band, clothEnd, endAt, knot } from './figureKit';

const COLS = 22;
const ROWS = 15;
const HIGH = 0.45;
const LOW = 0.098;
/** How far the bandage stands off the skin. */
const OFF = 0.0028;

/**
 * Turns of the bandage from the ankle up, in a figure of eight: every second one leans the other way, so that they cross in front
 * and behind, each over the ones before it. They lean by two whole steps, so that they lie evenly on the sides.
 */
const TURNS = 14;
const STEP = 0.031;
const LEAN = 0.048;
const HALF = 0.021;
const windAt = (k: number, a: number): number => 0.06 + k * STEP + (k % 2 ? -1 : 1) * LEAN * Math.asin(0.96 * Math.sin(a)) + 0.002 * Math.sin(2 * a + k * 1.7);

/** By the angle from the front to the outside: the inside of the calf, away from the light. */
const INSIDE: readonly Fold[] = [[-1.85, 0.46, -1.6, 0.06, 0.05]];

const surface = (side: Side): Surface => {
  const s = sideSign(side);
  return (h, a, off = 0) => {
    const p = leg(h, a, OFF + off);
    return p.setX(p.x * s);
  };
};

/** Does a later turn lie over turn `k` at this place? */
function covered(k: number, h: number, a: number): boolean {
  for (let later = k + 1; later < TURNS; later++) if (Math.abs(windAt(later, a) - h) < HALF) return true;
  return false;
}

/** The edges of the bandage where they are seen: a thin line, and under a lower edge a narrow shade. */
function edges(b: MeshBuilder, side: Side): void {
  const on = surface(side);
  const skin = (h: number): Skin => legSkin(side, h);
  const steps = 24;
  for (let k = 0; k < TURNS; k++) {
    for (const edge of [-1, 1]) {
      let run: (readonly [number, number])[] = [];
      const close = (): void => {
        if (run.length > 2) {
          thread(b, on, run, 0.0019, (p) => skin(p.y), C.ink, 0.0014);
          if (edge < 0) band(b, on, run, { across: [[-0.0036, 0.001, C.wrap], [0.0002, 0.001, C.wrap]], skin, paint: () => 0.2 });
        }
        run = [];
      };
      for (let i = 0; i <= steps; i++) {
        const a = -Math.PI + (i * Math.PI * 2) / steps;
        const h = windAt(k, a) + edge * HALF;
        if (h < LOW + 0.004 || h > 0.428 || covered(k, h, a)) close();
        else run.push([h, a]);
      }
      close();
    }
  }
}

function bandage(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  sheet(b, {
    nu: COLS, nv: ROWS, closed: true, flip: s < 0, color: C.wrap,
    at: (i, j) => {
      const h = lerp(LOW, HIGH, j / ROWS);
      const a = (i * Math.PI * 2) / COLS;
      const p = leg(h, a, OFF);
      // In the shade of the trousers above, and on the inside.
      const d = Math.min(folded(INSIDE, a, h, 0.045).d, 0.402 + 0.004 * Math.cos(3 * a) - h);
      return { p: p.setX(p.x * s), paint: shade(d), skin: legSkin(side, h) };
    },
  });
  edges(b, side);
  // The end, tucked in under a turn on the outside of the calf.
  band(b, surface(side), [[0.262, 1.02], [0.246, 1.1], [0.23, 1.16]], {
    across: [[-0.0085, 0.0018, C.wrap], [0, 0.0032, C.wrap], [0.0085, 0.0018, C.wrap]], skin: (h) => legSkin(side, h), thick: 0.0016,
  });
}

/** Where a tie lies: aslant, lower behind. */
const tieAt = (a: number): number => 0.431 + 0.004 * Math.cos(a);

function tie(b: MeshBuilder, rig: Rig, side: Side): ChainSpec {
  const s = sideSign(side);
  const on: Surface = (h, a, off = 0) => {
    const p = leg(h, s * a, off);
    return p.setX(p.x * s);
  };
  const skin = (h: number): Skin => legSkin(side, h - 0.02);
  strap(b, on, { line: tieAt, half: 0.0125, off: 0.0143, thick: 0.007, cols: 22, color: C.tie, skin });
  creases(b, (h, a, off = 0) => on(h, a, 0.0143 + off), [[s * 1.0, 0.4335, s * -0.6, 0.4325, 0.006, 0, 0.002], [s * 1.9, 0.429, s * 3.3, 0.426, 0.006, 0, -0.002]], 0.058, (h) => skin(h), C.tie, 0.001);

  const seat = seatOn(on, 0.431, s * 1.38, 0.0155, skin(0.431), s * 0.1);
  const out = normalOf(seat);
  const outer = { from: spot(seat, out, 0.002, -0.006, 0.005), out, side: seat.u, length: 0.098, wide: [0.0075, 0.0135] as const, drift: -s * 0.02, away: 0.012 };
  const shin = side === 'L' ? B.shinL : B.shinR;
  const [bone] = addChain(rig, shin, [outer.from]) as [number];
  for (const [length, drift, away] of [[0.098, -0.022, 0.012], [0.07, 0.02, 0.017]] as const) {
    clothEnd(b, { ...outer, length, away, drift: s * drift, color: C.tie, lining: C.tie, skin: (t) => [shin, bone, Math.min(1, 0.3 + t * 4)] });
  }
  knot(b, seat, 0.0155, 0.0115, 0.011, C.tie);
  return { bones: [bone], end: endAt(outer, 1), stiffness: 0.09, damping: 0.84, gravity: 3, maxAngle: 0.6 };
}

export function shins(b: MeshBuilder, rig: Rig): ChainSpec[] {
  return SIDES.map((side) => {
    bandage(b, side);
    return tie(b, rig, side);
  });
}

