/**
 * The harness that carries the organ: two broad leather straps from the top of the case over the shoulders, down the front of
 * the coat, under the arms and back to the foot of the case, a waist strap, and a leather pad between back and wood.
 */
import { Vector3 } from 'three';
import { lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { strap } from '../orrin/figureKit';
import { loft, smooth, torus } from '../shapes';
import { seatOn, shade, thread } from '../voss/figureCloth';
import type { Surface } from '../voss/figureCloth';
import { C } from './build';
import { coatAt, coatSkin } from './figureCoat';
import { trunk, trunkSkin } from './figureForm';
import { buckle, button } from './figureKit';

/** The way of the left strap over the coat: the angle from the front toward their left, and the height. */
const WAY: readonly (readonly [angle: number, height: number])[] = [
  [2.5, 1.29], [2.32, 1.33], [1.95, 1.362], [1.5, 1.366], [1.14, 1.355], [0.93, 1.325], [0.86, 1.285], [0.86, 1.24], [0.88, 1.195], [0.97, 1.155], [1.25, 1.125], [1.65, 1.105], [2.0, 1.085], [2.2, 1.07],
];
const STEPS = 2;
const HALF = 0.0215;
const THICK = 0.006;
/** It lies in the hollow that it presses into the coat, and at the breast over the lapel. */
const offAt = (a: number, h: number): number => lerp(0.0015, 0.0085, smoothstep((h - 1.165) / 0.03) * smoothstep((1.3 - Math.abs(a)) / 0.2));
/** Where it goes in at the case, behind its front face: near the top, and near the foot. */
const HIGH = new Vector3(0.13, 1.196, -0.183);
const LOW = new Vector3(0.158, 1.03, -0.186);
const CASE = rigid(B.spine3);
const FREE = 3;

/** A line across the strap: its middle, the way out, the way across, its bones and its shade. */
interface Row { p: Vector3; out: Vector3; side: Vector3; skin: Skin; paint: number }

function rowsOf(s: 1 | -1): Row[] {
  const last = (WAY.length - 1) * STEPS;
  const steps = Array.from({ length: last + 1 }, (_, i) => i);
  const nth = WAY.map((_, i) => i);
  const places = steps.map((i) => {
    const k = Math.min(WAY.length - 2, Math.floor(i / STEPS));
    const t = i / STEPS - k;
    return [s * smooth(WAY.map((w) => w[0]), nth, k, t), smooth(WAY.map((w) => w[1]), nth, k, t)] as const;
  });
  const on = places.map(([a, h]) => ({ p: coatAt(h, a, offAt(a, h)), out: coatAt(h, a, 0.01).sub(coatAt(h, a, 0)).normalize(), skin: coatSkin(h, a), paint: shade(Math.min(Math.abs(Math.abs(a) - 1.6) * 0.06 + h - 1.125, 0.03)) }));
  /** From the coat through the air into the case. */
  const free = (from: (typeof on)[number], before: (typeof on)[number], to: Vector3): typeof on =>
    Array.from({ length: FREE }, (_, k) => {
      const t = (k + 1) / FREE;
      const goal = to.clone().setX(to.x * s);
      const long = from.p.distanceTo(goal);
      const lead = from.p.clone().sub(before.p).setLength(long * 0.7);
      const p = from.p.clone().lerp(goal, 3 * t * t - 2 * t ** 3).addScaledVector(lead, t ** 3 - 2 * t * t + t);
      const spine = from.skin[0] === B.spine3 ? 1 : from.skin[1] === B.spine3 ? from.skin[2] : 0;
      return { p, out: from.out.clone().lerp(new Vector3(s * 0.6, 0.5, 0.3), t * 0.6).normalize(), skin: t === 1 ? CASE : [B.spine2, B.spine3, lerp(spine, 1, t)] as Skin, paint: 0.3 };
    });
  const all = [...free(on[0]!, on[1]!, HIGH).reverse(), ...on, ...free(on[last]!, on[last - 1]!, LOW)];
  return all.map((r, i) => {
    const way = all[Math.min(all.length - 1, i + 1)]!.p.clone().sub(all[Math.max(0, i - 1)]!.p).normalize();
    const side = way.cross(r.out).normalize();
    return { ...r, side };
  });
}

function carrying(b: MeshBuilder, s: 1 | -1): void {
  const rows = rowsOf(s);
  /** One band along the strap, from line to line across it: `x` from edge to edge, metres out. */
  const band = (lines: readonly (readonly [x: number, off: number])[], color: number, paint = 1, from = 0, to = rows.length): void => {
    const ids = rows.slice(from, to).map((r) => lines.map(([x, off]) => {
      // It gives a little toward its edges with the round of the shoulder.
      const p = r.p.clone().addScaledVector(r.side, x * HALF).addScaledVector(r.out, off - 0.0015 * x * x);
      return b.vertex(p, color, r.skin, 0, { paint: Math.min(r.paint, paint) });
    }));
    for (let j = 0; j + 1 < ids.length; j++) for (let i = 0; i + 1 < lines.length; i++) b.quad(ids[j]![i]!, ids[j]![i + 1]!, ids[j + 1]![i + 1]!, ids[j + 1]![i]!);
  };
  band([[-1, -0.008], [-1, THICK], [-0.72, THICK + 0.001]], C.strapDeep);
  band([[-0.72, THICK + 0.001], [0, THICK + 0.0015], [0.72, THICK + 0.001]], C.strap);
  band([[0.72, THICK + 0.001], [1, THICK], [1, -0.008]], C.strapDeep);
  band([[1, -0.008], [-1, -0.008]], C.strapDeep, 0.2);
  // A brass ring at the breast, held by a loop over it, and one where the strap turns under the arm.
  for (const [i, r] of [[FREE + 7.5 * STEPS, 0.021], [FREE + 10 * STEPS, 0.017]] as const) {
    const d = rows[i]!;
    const w = d.out.clone().cross(d.side).normalize();
    const at = d.p.clone().addScaledVector(d.out, THICK + 0.004);
    b.line = 0.6;
    torus(b, at, d.side, w, r, 0.0038, C.brass, d.skin, 14);
    b.line = 1;
    button(b, { at, u: d.side.clone().multiplyScalar(d.side.clone().cross(w).dot(d.out) > 0 ? 1 : -1), w, skin: d.skin }, 0.0065);
  }
}

/** The round of coat and waistcoat at the waist, flat across the gap between the fronts. */
const waist: Surface = (h, a, off = 0) => trunk(h, a, 0.0115 + off);
const LEVEL = 1.045;
const level = (a: number): number => LEVEL - 0.006 * Math.cos(a);

export function harness(b: MeshBuilder): void {
  carrying(b, 1);
  carrying(b, -1);
  strap(b, waist, { line: level, half: 0.018, off: 0.0085, thick: 0.0095, cols: 34, color: C.strap, skin: (h) => trunkSkin(h) });
  for (const e of [1, -1]) {
    const edge = Array.from({ length: 27 }, (_, k) => 0.35 + (k * (Math.PI * 2 - 0.5)) / 26).map((a) => [level(a) + e * 0.0125, a] as const);
    thread(b, waist, edge, 0.0014, (p) => trunkSkin(p.y), C.ink, 0.0098);
  }
  buckle(b, seatOn(waist, level(0.1), 0.1, 0.012, trunkSkin(LEVEL)), 0.022, 0.0215, 0.0036);
  // The pad between their back and the case.
  const back = (y: number): number => trunk(y, Math.PI, 0.008).z;
  const pad = [[1.0, 0.09, 0], [1.012, 0.115, 1], [1.06, 0.125, 1], [1.12, 0.125, 1], [1.175, 0.118, 1], [1.188, 0.09, 0]] as const;
  loft(b, pad.map(([y, rx, full]) => {
    const [z0, z1] = [back(y), -0.178];
    return { p: new Vector3(0, y, (z0 + z1) / 2), rx, rz: Math.max(0.004, ((z0 - z1) / 2) * lerp(0.7, 1, full)), color: C.strapDeep, skin: CASE, power: 4 };
  }), { segments: 14, capStart: true, capEnd: true, spacing: 1 });
}
