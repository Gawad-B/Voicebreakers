/** Under the coat: the striped waistcoat with its five buttons and watch chain, the shirt open at the throat, its collar, and the loose plum bow. */
import { Vector3 } from 'three';
import { lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { ellipsoid, loft } from '../shapes';
import { creases, seatOn, shade, sheet, thread } from '../voss/figureCloth';
import type { Surface } from '../voss/figureCloth';
import { bell } from '../voss/figureForm';
import { C } from './build';
import { OPEN } from './figureCoat';
import { NECKLINE, trunk, trunkSkin } from './figureForm';
import { button, chain } from './figureKit';

const waistcoatAt: Surface = (h, a, off = 0) => trunk(h, a, 0.006 + off);

/** Half its breadth in front, as an angle, and its stripes: broad ones, the middle one under the buttons. */
const WIDE = 1.05;
const STRIPES = 15;
/** How high it reaches, a V over the shirt, and how low: two points beside the middle. */
const vee = (a: number): number => 1.215 + 0.185 * Math.min(1, Math.abs(a) / 0.62) ** 0.85 - 0.13 * smoothstep((Math.abs(a) - 0.68) / 0.15);
const hem = (a: number): number => 0.99 - 0.042 * bell(Math.abs(a) - 0.21, 0.15) + 0.02 * smoothstep((Math.abs(a) - 0.4) / 0.5);

function waistcoat(b: MeshBuilder): void {
  // Two columns to a stripe, or the belly would have corners.
  const cols = STRIPES * 2;
  const rows = 12;
  sheet(b, {
    nu: cols, nv: rows, color: (i, j) => (j === rows - 1 ? C.plumDeep : Math.floor(i / 2) % 2 ? C.cream : C.plum),
    at: (i, j) => {
      const a = lerp(-WIDE, WIDE, i / cols);
      // Two rows close under the edge, for its darker border.
      const t = j === rows ? 1 : (j / (rows - 1)) * 0.955;
      const h = lerp(hem(a), vee(a), t);
      // The coat's edges throw their shade on it, and so does the bust.
      return { p: waistcoatAt(h, a), paint: shade((OPEN(h, 1) - Math.abs(a)) * 0.15 - (a > 0 ? 0.003 : 0.012)), skin: trunkSkin(h) };
    },
    back: { thickness: 0.004, color: C.plumDeep, only: () => false },
  });
  const sewn = (_: Vector3, h: number): Skin => trunkSkin(h);
  thread(b, waistcoatAt, [1.205, 1.17, 1.135, 1.1, 1.065, 1.03, 0.995].map((h) => [h, -0.07] as const), 0.002, sewn, C.ink);
  creases(b, waistcoatAt, [[0.5, 1.09, 0.12, 1.15, 0.015, 0, 0.004], [-0.5, 1.085, -0.15, 1.14, 0.015, 0, -0.004]], 0.15, (h) => trunkSkin(h), C.creamDeep, 0.0016);
  for (const h of [1.2, 1.165, 1.13, 1.095, 1.005]) button(b, seatOn(waistcoatAt, h, 0, 0.002, trunkSkin(h)), 0.0085);
  // The watch chain hangs from a button to its pocket.
  const from = 1.095;
  chain(b, (t) => waistcoatAt(lerp(from, 1.092, t) - 0.022 * 4 * t * (1 - t), 0.03 + 0.38 * t, 0.007), 13, trunkSkin(1.085));
  sheet(b, {
    nu: 4, nv: 1, color: C.plumDeep,
    at: (i, j) => ({ p: waistcoatAt(1.088 + 0.012 * j + 0.004 * (i / 4), 0.33 + 0.05 * i, 0.003), skin: trunkSkin(1.09) }),
    back: { thickness: 0.004, color: C.plumDeep, only: () => false },
  });
}

/** Where the shirt stands open at the throat: the angle of its edges by the height. */
const throat = (h: number): number => 0.62 * smoothstep((h - 1.262) / 0.11) ** 0.8;

function shirt(b: MeshBuilder): void {
  const [cols, rows] = [6, 10];
  sheet(b, {
    nu: 10, nv: 6, color: C.skin,
    at: (i, j) => {
      const h = lerp(1.25, NECKLINE, j / 6);
      return { p: trunk(h, lerp(-0.75, 0.75, i / 10), 0.0005), paint: shade((h - 1.27) * 0.8), skin: trunkSkin(h) };
    },
  });
  for (const s of [1, -1]) {
    sheet(b, {
      nu: cols, nv: rows, flip: s < 0, color: C.cream,
      at: (i, j) => {
        const h = lerp(1.18, NECKLINE, j / rows);
        const a = lerp(throat(h) - (h < 1.27 ? 0.03 : 0), OPEN(h, 1) + 0.2, i / cols);
        return { p: trunk(h, s * a, 0.003), paint: shade((OPEN(h, 1) - a) * 0.13 + 0.004), skin: trunkSkin(h) };
      },
      back: { thickness: 0.0035, color: C.creamDeep, only: () => false },
    });
  }
}

/** Round the neck, from the coat's collar to under the jaw. */
const neckAt: Surface = (y, a, off = 0) => {
  const c = Math.cos(a);
  return new Vector3(Math.sin(a) * (0.062 + off), y - 0.014 * Math.max(0, c), -0.018 + c * (0.061 + off));
};

/** The collar: it stands up round the neck, turns over, and falls open in two soft points. */
function shirtCollar(b: MeshBuilder): void {
  const cols = 26;
  const across = [[1.332, 0.002, 0.2], [1.352, 0.004, 0.2], [1.368, 0.0065, 1], [1.372, 0.0105, 1], [1.366, 0.0155, 1], [1.35, 0.019, 1], [1.336, 0.022, 1]] as const;
  sheet(b, {
    nu: cols, nv: across.length - 1, loose: true, flip: true, color: C.cream,
    at: (i, j) => {
      const a = lerp(0.6, Math.PI * 2 - 0.6, i / cols);
      const point = 1 - smoothstep(Math.min(i, cols - i) / 5.5);
      const [y, off] = across[j]!;
      const fall = Math.max(0, j - 3) / 3;
      const p = neckAt(y - 0.036 * point * fall, a, off + 0.026 * point * fall);
      p.y -= 0.008 * point;
      return { p, paint: across[j]![2], skin: [B.spine3, B.neck, 0.3] };
    },
    back: { thickness: 0.003, color: C.cream, paint: () => 0.2, only: (_, j) => j > 2 },
  });
}

/** The bow, tied loosely and a little undone: one loop hangs lower, and its two ends are not alike. */
function bow(b: MeshBuilder): void {
  const middle = trunk(1.258, 0, 0.026);
  const skin = trunkSkin(1.25);
  const at = (x: number, y: number, z: number): Vector3 => new Vector3(middle.x + x, middle.y + y, middle.z + z);
  b.line = 0.8;
  for (const [s, drop, long] of [[1, 0.004, 1], [-1, 0.016, 1.12]] as const) {
    const ring = (t: number, rx: number, rz: number, color: number) => {
      const x = s * 0.084 * long * t;
      return { p: at(x, 0.004 + 0.012 * Math.sin(t * 2.4) - drop * t * t * 1.4, 0.004 - 0.026 * t * t), rx, rz, color, skin };
    };
    // Along each loop: narrow at the knot, full, and turned in at the end.
    loft(b, [ring(0.05, 0.009, 0.007, C.plumDeep), ring(0.22, 0.018, 0.0125, C.plum), ring(0.5, 0.03, 0.016, C.plum), ring(0.8, 0.034, 0.0145, C.plum), ring(1, 0.027, 0.0095, C.plum), ring(1.06, 0.008, 0.003, C.plumDeep)],
      { segments: 12, side: new Vector3(0, 1, 0), capStart: true, capEnd: true, spacing: 0.02 });
    // The band that goes up under the collar.
    loft(b, [at(s * 0.006, 0.004, -0.002), trunk(1.335, s * 0.5, 0.0095), neckAt(1.35, s * 0.85, 0.009)].map((p) => ({ p, rx: 0.009, rz: 0.0035, color: C.plumDeep, skin })), { segments: 6, capStart: true, capEnd: true, spacing: 0.02 });
    const [low, out] = s > 0 ? [0.098, 0.036] : [0.07, 0.044];
    sheet(b, {
      nu: 3, nv: 5, loose: true, color: C.plum, flip: true,
      at: (i, j) => {
        const [u, t] = [(i / 3) * 2 - 1, j / 5];
        const y = middle.y - 0.006 - low * t + 0.008 * u * s * t * t;
        const x = s * out * t ** 0.8 + u * lerp(0.008, 0.0225, smoothstep(t * 1.4));
        const z = trunk(Math.min(y, 1.225), x / 0.2, 0.014).z;
        return { p: new Vector3(x, y, lerp(middle.z, z, smoothstep(t * 3)) + 0.006 * Math.sin(t * 5) * u), paint: shade((u * s + 0.75) * 0.03), skin: trunkSkin(y) };
      },
      back: { thickness: 0.0035, color: C.plumDeep, paint: () => 0.2 },
    });
  }
  ellipsoid(b, at(0, 0.003, 0.005), 0.0155, 0.0175, 0.0145, C.plum, skin, 10, 7);
  b.line = 1;
}

export function underclothes(b: MeshBuilder): void {
  waistcoat(b);
  shirt(b);
  shirtCollar(b);
  bow(b);
}
