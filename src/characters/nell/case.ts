import { Vector2, Vector3 } from 'three';
import { lerp } from '../../core/math';
import { torsoSkin } from '../body';
import { B } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import type { Rig } from '../rig';
import { ribbon } from '../sheet';
import { circleOutline, extrude, loft, rod, torus, v } from '../shapes';
import { BACK, FRONT, trunkPoint } from './build';
import { NELL_COLOURS as C } from './colours';
import { coatPoint } from './coatShape';

/** Half width, bottom and top of the case, metres. */
const HALF = 0.083;
const LOW = 0.958;
const HIGH = 1.084;
const DEPTH = 0.032;
const BEHIND = -0.11;

const skin: Skin = [B.spine2, B.spine3, 0.5];
const right = v(-1, 0, 0);
const up = v(0, 1, 0);

/** A flat piece on the lid, seen from behind: `x` to the right of one who looks, `y` above the case's middle. */
function paint(b: MeshBuilder, points: readonly (readonly [number, number])[], layer: number, color: number): void {
  extrude(b, points.map(([x, y]) => new Vector2(x, y)), v(0, (LOW + HIGH) / 2, BEHIND - DEPTH / 2 - 0.001 - layer * 0.0016), right, up, 0.0018, color, skin);
}

/** The painted front: a lit little stage between drawn-back curtains, with a heron on it. */
function stage(b: MeshBuilder): void {
  paint(b, [[-0.068, -0.048], [0.068, -0.048], [0.068, 0.048], [-0.068, 0.048]], 0, C.woodDeep);
  paint(b, [[-0.058, -0.03], [0.058, -0.03], [0.058, 0.036], [-0.058, 0.036]], 1, C.stageLight);
  for (const s of [1, -1]) {
    paint(b, [[0.062 * s, 0.044], [0.018 * s, 0.042], [0.036 * s, 0.014], [0.048 * s, -0.008], [0.043 * s, -0.032], [0.062 * s, -0.032]], 2, C.stageRed);
    paint(b, [[0.049 * s, -0.002], [0.062 * s, -0.001], [0.062 * s, -0.011], [0.047 * s, -0.012]], 3, C.gold);
  }
  // The pelmet's scallops.
  const top: [number, number][] = [[-0.064, 0.048], [0.064, 0.048]];
  for (let i = 0; i <= 12; i++) top.push([0.064 - (0.128 * i) / 12, 0.034 - (i % 2 ? 0.007 : 0)]);
  paint(b, top, 4, C.stageRed);
  paint(b, [[-0.064, -0.03], [0.064, -0.03], [0.064, -0.042], [-0.064, -0.042]], 3, C.gold);
  paint(b, [[-0.012, -0.03], [-0.008, -0.03], [-0.004, -0.012], [0.001, -0.03], [0.005, -0.03], [0.001, -0.01], [0.012, -0.004], [0.006, 0.002],
    [0.009, 0.016], [0.026, 0.017], [0.008, 0.023], [0.001, 0.02], [0.002, 0.004], [-0.013, -0.003], [-0.022, -0.016], [-0.005, -0.01]], 2, C.card);
}

/** A box with rounded corners, the leather straps that carry it, brass corners and clasp. */
export function puppetCase(b: MeshBuilder, rig: Rig): void {
  const ring = (z: number, shrink: number, color: number) =>
    ({ p: v(0, (LOW + HIGH) / 2, z), rx: HALF - shrink, rz: (HIGH - LOW) / 2 - shrink, color, skin, power: 7 });
  b.line = 1.25;
  loft(b, [ring(BEHIND + DEPTH / 2, 0.006, C.wood), ring(BEHIND + DEPTH / 2 - 0.005, 0, C.wood), ring(BEHIND - DEPTH / 2 + 0.005, 0, C.wood),
    ring(BEHIND - DEPTH / 2, 0.006, C.wood)], { segments: 24, capStart: true, capEnd: true, spacing: 1 });
  b.line = 0.7;
  stage(b);
  for (const x of [-1, 1]) {
    for (const y of [LOW + 0.012, HIGH - 0.012]) {
      extrude(b, circleOutline(0.0075, 10), v(x * (HALF - 0.01), y, BEHIND - DEPTH / 2 - 0.002), right, up, 0.004, C.brass, skin);
    }
  }
  // The clasp on the top edge and a handle beside it.
  extrude(b, [new Vector2(-0.013, -0.022), new Vector2(0.013, -0.022), new Vector2(0.016, 0.006), new Vector2(-0.016, 0.006)],
    v(0, HIGH, BEHIND - DEPTH / 2 - 0.008), right, up, 0.005, C.brass, skin);
  torus(b, v(0, HIGH - 0.011, BEHIND - DEPTH / 2 - 0.012), right, up, 0.006, 0.002, C.woodDeep, skin, 10);
  for (const x of [-0.028, 0.028]) rod(b, v(x, HIGH - 0.004, BEHIND), v(x * 0.8, HIGH + 0.018, BEHIND), 0.005, 0.005, C.brass, skin, 8);
  rod(b, v(-0.024, HIGH + 0.018, BEHIND), v(0.024, HIGH + 0.018, BEHIND), 0.007, 0.007, C.woodDeep, skin, 10);
  b.line = 1;
  straps(b, rig);
}

/** Over each shoulder and down the front of the coat, then round under the arm to the foot of the case. */
function straps(b: MeshBuilder, rig: Rig): void {
  const on = (p: Vector3): Skin => torsoSkin(rig, p.y);
  for (const s of [1, -1]) {
    // [height, angle from the middle of the front toward this side].
    const way: readonly (readonly [number, number])[] = [[1.072, 2.55], [1.135, 2.3], [1.163, 1.65], [1.14, 1.05], [1.075, 0.9], [1.0, 1.05], [0.975, 1.7], [0.972, 2.6]];
    const at = (t: number): [number, number] => {
      const k = Math.min(way.length - 2, Math.floor(t * (way.length - 1)));
      const f = t * (way.length - 1) - k;
      return [lerp(way[k]![0], way[k + 1]![0], f), FRONT + s * lerp(way[k]![1], way[k + 1]![1], f)];
    };
    ribbon(b, (t) => coatPoint(...at(t), 0.004), (t) => { const [y, a] = at(t); return trunkPoint(y, a, 0.1).sub(trunkPoint(y, a, 0)).normalize(); },
      () => 0.0095, 40, { cols: 2, skin: on, color: C.woodDeep, lining: C.woodDeep, thickness: 0.006, stitched: true });
    const buckle = coatPoint(1.04, FRONT + s * 0.95, 0.012);
    torus(b, buckle, v(Math.cos(0.6), 0, -s * Math.sin(0.6)), up, 0.011, 0.003, C.brass, on(buckle), 4);
    extrude(b, circleOutline(0.008, 10), v(s * 0.062, 1.068, BEHIND + 0.004), v(0, 0, 1), up, (HALF - 0.062) * 2 + 0.006, C.brass, skin);
  }
  const back = coatPoint(1.072, BACK, 0);
  rod(b, v(0, back.y, back.z), v(0, back.y, BEHIND + DEPTH / 2), 0.012, 0.012, C.woodDeep, skin, 8);
}
