import { Vector2, Vector3 } from 'three';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { circleOutline, extrude, gearOutline, v } from '../shapes';
import { TAVI_COLOURS as C } from './colours';

/** A flat outline in the stamp's own millimetres, x to the right of one who looks at it, and its colour. */
type Shape = readonly [readonly (readonly [number, number])[], number];

const points = (list: readonly Vector2[], x = 0, y = 0): [number, number][] => list.map((p) => [p.x + x, p.y + y]);
const rect = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const disc = (r: number, x: number, y: number, n = 10): [number, number][] => points(circleOutline(r, n), x, y);

/** Little pictures of this game's city: each its sky, then what stands in it, back to front. */
export const PICTURES = {
  tower: { sky: C.stampDusk, shapes: [[rect(-17, -21, 17, -16), C.stampInk], [[[-9, -16], [9, -16], [6, 9], [-6, 9]], C.stampPaper],
    [[[-10, 9], [10, 9], [0, 21]], C.stampRose], [disc(4, 0, 2), C.stampSun], [rect(-2.5, -16, 2.5, -8), C.stampInk]] },
  tram: { sky: C.stampSky, shapes: [[[[-14, -9], [14, -9], [14, 6], [10, 11], [-10, 11], [-14, 6]], C.stampRose], [rect(-11, -2, -4, 6), C.stampPaper],
    [rect(-2.5, -2, 4.5, 6), C.stampPaper], [rect(6, -2, 11.5, 6), C.stampPaper], [disc(3.6, -8, -11), C.stampInk], [disc(3.6, 8, -11), C.stampInk],
    [[[-7, 11], [0, 20], [2, 20], [-4.5, 11]], C.stampInk], [rect(-18, -18, 18, -15.5), C.stampInk]] },
  gear: { sky: C.stampLeaf, shapes: [[points(gearOutline(8, 15, 11)), C.stampSun], [disc(5.5, 0, 0, 12), C.stampLeaf], [disc(2.2, 0, 0, 8), C.stampPaper]] },
  boat: { sky: C.stampSky, shapes: [[[[-15, -6], [15, -6], [9, -15], [-9, -15]], C.stampInk], [rect(-1, -6, 1, 19), C.stampInk],
    [[[2.5, -3], [15, -3], [2.5, 17]], C.stampPaper], [[[-2.5, -3], [-12, -3], [-2.5, 12]], C.stampRose],
    [[[-18, -18], [-9, -15], [0, -18], [9, -15], [18, -18], [18, -21], [-18, -21]], C.stampLeaf]] },
  moon: { sky: C.stampInk, shapes: [[disc(12, -1, 3, 16), C.stampSun], [disc(10.5, 5, 7, 16), C.stampInk], [[[-18, -20], [-18, -11], [-10, -11], [-10, -15], [-3, -15], [-3, -8], [2, -5], [7, -8], [7, -16], [18, -16], [18, -20]], C.stampDusk],
    [disc(1.8, 12, 2, 6), C.stampPaper], [disc(1.4, 9, -7, 6), C.stampPaper]] },
  lamp: { sky: C.stampRose, shapes: [[rect(-1.6, -19, 1.6, 6), C.stampInk], [rect(-8, -21, 8, -18), C.stampInk], [[[-6, 5], [6, 5], [8, 15], [-8, 15]], C.stampSun],
    [[[-10, 15], [10, 15], [0, 21]], C.stampInk]] },
} satisfies Record<string, { sky: number; shapes: readonly Shape[] }>;

/** Metres to one of the stamp's own units. */
const SIZE = 0.00112;

/** The perforated edge of the paper, toothed all round. */
function paper(): [number, number][] {
  const half: readonly [number, number] = [22, 26];
  const out: [number, number][] = [];
  for (const [ax, ay, bx, by] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]] as const) {
    const teeth = ay === by ? 5 : 6;
    for (let i = 0; i < teeth; i++) {
      for (const [f, dent] of [[0, 0], [0.34, 0], [0.5, 2.6], [0.66, 0]] as const) {
        // The corner of a tooth is also the foot of the last one.
        if (f === 0 && i > 0) continue;
        const t = (i + f) / teeth;
        const x = (ax + (bx - ax) * t) * half[0];
        const y = (ay + (by - ay) * t) * half[1];
        out.push([x - (ay === by ? 0 : Math.sign(x) * dent), y - (ay === by ? Math.sign(y) * dent : 0)]);
      }
    }
  }
  return out;
}

/** A stamp sewn on flat: its middle, the way out of the cloth there, and a tilt. */
export function stamp(b: MeshBuilder, picture: keyof typeof PICTURES, at: Vector3, out: Vector3, tilt: number, skin: Skin): void {
  const flat = v(0, 1, 0).cross(out).normalize();
  const rise = out.clone().cross(flat).normalize();
  const right = flat.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(rise, Math.sin(tilt));
  const up = out.clone().cross(right).normalize();
  const put = (list: readonly (readonly [number, number])[], layer: number, color: number): void => {
    extrude(b, list.map(([x, y]) => new Vector2(x * SIZE, y * SIZE)), at.clone().addScaledVector(out, layer * 0.0009), right, up, 0.0016, color, skin);
  };
  const line = b.line;
  b.line = 0.25;
  const { sky, shapes } = PICTURES[picture];
  put(paper(), 0, C.stampPaper);
  b.line = 0;
  put(rect(-18, -21.5, 18, 21.5), 1, sky);
  shapes.forEach(([list, color], i) => put(list, 2 + i * 0.55, color));
  b.line = line;
}
