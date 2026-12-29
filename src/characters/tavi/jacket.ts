import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { torsoSkin } from '../body';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import type { Rig } from '../rig';
import { ribbon, sheet } from '../sheet';
import { v } from '../shapes';
import { FRONT, onBody, trunkOut, trunkPoint } from './build';
import { TAVI_COLOURS as C } from './colours';
import { box, X, Y } from './parts';
import { stamp } from './stamps';

const HEM = 1.022;
const TOP = 1.292;
const GROW = 0.012;
const AROUND = 56;

/** The middle of the white stripe at `x` to the side: one line, high on their left and low on their right, front and back. */
const stripeAt = (x: number): number => 1.178 + 0.7 * x;
const STRIPE = 0.031;

/** The body of the jacket in three bands of rows, so that the stripe's edges are clean. */
function shellOf(b: MeshBuilder, rig: Rig): void {
  const column = (i: number): { a: number; low: number; high: number } => {
    const a = FRONT + (Math.PI * 2 * i) / AROUND;
    let y = 1.15;
    for (let k = 0; k < 3; k++) y = stripeAt(trunkPoint(y, a, GROW).x);
    return { a, low: Math.max(HEM + 0.006, y - STRIPE), high: Math.min(TOP - 0.008, y + STRIPE) };
  };
  const columns = Array.from({ length: AROUND }, (_, i) => column(i));
  const bands: readonly [number, number, (c: (typeof columns)[number]) => number, (c: (typeof columns)[number]) => number][] = [
    [6, C.cobalt, () => HEM, (c) => c.low], [3, C.white, (c) => c.low, (c) => c.high], [6, C.cobalt, (c) => c.high, () => TOP],
  ];
  const point = (y: number, a: number, grow: number): Vector3 => {
    // A little room at the hem, and creases where the waist bends.
    const flare = 0.006 * (1 - smoothstep(clamp01((y - HEM) / 0.05)));
    const crease = 0.0022 * Math.sin(a * 8 + y * 90) * (1 - smoothstep(clamp01((y - 1.04) / 0.1)));
    return trunkPoint(y, a, grow + flare + crease);
  };
  for (const [grow, lining] of [[GROW, false], [GROW - 0.007, true]] as const) {
    for (const [rows, color, from, to] of bands) {
      const made = Array.from({ length: rows + 1 }, (_, j) => columns.map((c) => {
        const y = lerp(from(c), to(c), j / rows);
        const toZip = Math.min(c.a - FRONT, FRONT + Math.PI * 2 - c.a) * 0.09;
        return b.vertex(point(y, c.a, grow), lining ? C.cobaltDeep : color, torsoSkin(rig, y), 0,
          lining ? {} : { seam: Math.min(Math.abs(y - HEM - 0.008), Math.abs(toZip - 0.012)), along: toZip < 0.02 ? y : c.a * 0.11 });
      }));
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < AROUND; i++) {
          const n = (i + 1) % AROUND;
          if (lining) b.quad(made[j]![i]!, made[j + 1]![i]!, made[j + 1]![n]!, made[j]![n]!);
          else b.quad(made[j]![i]!, made[j]![n]!, made[j + 1]![n]!, made[j + 1]![i]!);
        }
      }
    }
  }
}

/** Turned up, zipped to the throat and lying close round the neck to about half its height. */
function collarAt(s: number, t: number): Vector3 {
  const a = FRONT + 0.02 + s * (Math.PI * 2 - 0.04);
  const low = trunkPoint(1.28, a, 0.013);
  const mid = v(Math.cos(a) * 0.05, 1.31, -0.008 - Math.sin(a) * 0.049);
  const top = v(Math.cos(a) * 0.047, 1.343 + 0.008 * Math.sin(a), -0.006 - Math.sin(a) * 0.046);
  const u = 1 - t;
  return low.multiplyScalar(u * u).addScaledVector(mid, 2 * u * t).addScaledVector(top, t * t);
}

const COLLAR_FRONT = 1.305;

function collar(b: MeshBuilder): void {
  // Its foot stays with the chest and its top goes with the neck, so the two cannot part when the head moves.
  const skin = (p: Vector3): Skin => [B.spine3, B.neck, clamp01((p.y - 1.28) / 0.05)];
  sheet(b, { cols: 32, rows: 6, color: C.cobalt, lining: C.cobaltDeep, thickness: 0.005, stitched: true, skin, at: collarAt });
  ribbon(b, (t) => collarAt(t, 0.97), (t) => trunkOut(COLLAR_FRONT, FRONT + 0.02 + t * (Math.PI * 2 - 0.04)), () => 0.0038, 32,
    { cols: 2, skin, color: C.white, lining: C.white, thickness: 0.0035 });
  // The zip goes on up the middle of it, its pull at the throat.
  const out = trunkOut(COLLAR_FRONT, FRONT);
  const front = (t: number): Vector3 => collarAt(0, t).add(collarAt(1, t)).multiplyScalar(0.5).addScaledVector(out, 0.004);
  ribbon(b, (t) => front(t * 0.9), () => out, () => 0.0046, 8, { cols: 2, skin, color: C.brassDeep, lining: C.brassDeep, thickness: 0.003 });
  const pull = front(0.86).addScaledVector(out, 0.004);
  box(b, pull, X, Y, 0.0055, 0.0055, 0.0028, C.brass, skin(pull));
  box(b, pull.clone().add(v(0, -0.016, 0.001)), X, Y, 0.0042, 0.011, 0.002, C.brass, skin(pull));
}

/** A brass zip up the front with its pull, the ribbed band at the hem and two slanted pocket welts. */
function trim(b: MeshBuilder, rig: Rig): void {
  const skin = (p: Vector3): Skin => torsoSkin(rig, p.y);
  ribbon(b, (t) => trunkPoint(lerp(HEM, 1.29, t), FRONT, GROW + 0.003), (t) => trunkOut(lerp(HEM, 1.29, t), FRONT), () => 0.0052, 24,
    { cols: 2, skin, color: C.brassDeep, lining: C.brassDeep, thickness: 0.004 });
  ribbon(b, (t) => trunkPoint(HEM + 0.012, t * Math.PI * 2, GROW + 0.008), (t) => trunkOut(HEM + 0.012, t * Math.PI * 2), () => 0.014, 40,
    { cols: 2, skin, color: C.cobaltDeep, lining: C.cobaltDeep, thickness: 0.007, stitched: true });
  for (const s of [1, -1]) {
    const a = FRONT + s * 0.95;
    ribbon(b, (t) => trunkPoint(lerp(1.05, 1.09, t), a - s * t * 0.22, GROW + 0.004), (t) => trunkOut(lerp(1.05, 1.09, t), a), () => 0.0046, 6,
      { cols: 2, skin, color: C.cobaltDeep, lining: C.cobaltDeep, thickness: 0.004 });
  }
}

/** Six stamps sewn on where nothing covers them: chest, ribs, both sleeves and the back of a shoulder. */
function stamps(b: MeshBuilder, rig: Rig): void {
  const chest = (picture: 'tower' | 'tram' | 'boat' | 'lamp', x: number, y: number, way: 1 | -1, tilt: number): void => {
    const at = onBody(x, y, way, GROW + 0.006);
    const out = at.clone().sub(onBody(x, y, way, 0)).normalize();
    stamp(b, picture, at, out, tilt, torsoSkin(rig, y));
  };
  chest('tower', -0.08, 1.188, 1, 0.1);
  chest('tram', 0.07, 1.162, 1, -0.12);
  chest('boat', 0.052, 1.082, 1, 0.08);
  chest('lamp', -0.042, 1.246, -1, 0.1);
  // On the sleeves, facing out and a little forward: the arm points sideways at rest, so a quarter turn stands the picture up when it hangs.
  for (const [s, picture, bone] of [[1, 'gear', B.upperArmL], [-1, 'moon', B.upperArmR]] as const) {
    const at = v(0.23 * s, 1.25 + 0.012, 0.024);
    const out = v(0, 0.45, 0.89).normalize();
    at.addScaledVector(out, 0.006);
    stamp(b, picture, at, out, (s * Math.PI) / 2, rigid(bone));
  }
}

export function jacket(b: MeshBuilder, rig: Rig): void {
  b.line = 1.2;
  shellOf(b, rig);
  b.line = 0.8;
  collar(b);
  b.line = 1;
  trim(b, rig);
  stamps(b, rig);
}
