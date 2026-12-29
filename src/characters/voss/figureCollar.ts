/** The jacket's tall collar, its lapels, and the gold that edges and fastens it. */
import { Vector3 } from 'three';
import { lerp, smoothstep, wrapAngle } from '../../core/math';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { C } from './build';
import { gear, piping, stud } from './clockwork';
import { deep, seatOn, shade, sheet, thread } from './figureCloth';
import type { Dot, Surface } from './figureCloth';
import { CHEST, NECKLINE } from './figureForm';
import { ARM_ANGLE, BODY_ROWS, edgeAngle, hem, HOLE_TOP, jacket, jacketSkin, onJacket } from './figureJacket';

const CHEST_BONE = rigid(B.spine3);
/** The gold along the jacket's edges. */
const EDGE_WIDTH = 0.009;
const COLS = 34;
const ROWS = 7;
/** Where the columns and rows lie: a narrow one along each edge for its gold. */
const share = (k: number, count: number, first: number, last: number): number => {
  if (k === 0) return 0;
  if (k === count) return 1;
  const cells = count - (first > 0 ? 1 : 0) - 1;
  return lerp(first, 1 - last, (k - (first > 0 ? 1 : 0)) / cells);
};

const START = edgeAngle(NECKLINE);
const foot = new Vector3();
const top = new Vector3();
const turn = new Vector3();

/** The collar by the way round (0 at her left front edge, 1 at her right one) and up. It leaves the neck upright, then falls open. */
function collarAt(u: number, t: number): Vector3 {
  const a = lerp(START, Math.PI * 2 - START, u);
  const s = Math.sin(a);
  const c = Math.cos(a);
  // 1 at the two front points, 0 behind.
  const point = smoothstep((c + 0.35) / 1.0) ** 1.2;
  jacket(NECKLINE, a > Math.PI ? a - Math.PI * 2 : a, -0.002, foot);
  const out = lerp(0.027, 0.072, point);
  const high = lerp(0.044, 0.072, point);
  top.set(foot.x + s * out * (1 + 0.25 * point), foot.y + high, foot.z + c * out * (c > 0 ? 0.55 : 1) + 0.004 * point);
  turn.set(foot.x + s * 0.004, foot.y + high * 0.62, foot.z + c * 0.004);
  // It begins a little inside, so that its lining covers the gold on the jacket's own edge.
  foot.y -= 0.006;
  return foot.clone().multiplyScalar((1 - t) ** 2).addScaledVector(turn, 2 * t * (1 - t)).addScaledVector(top, t * t);
}

function collar(b: MeshBuilder): void {
  const gold = (i: number, j: number): boolean => i === 0 || i === COLS - 1 || j === ROWS - 1;
  const u = (i: number): number => share(i, COLS, 0.028, 0.028);
  // The first row is left out, so the foot stays open: its gold hem would shine inside the neck.
  const t = (j: number): number => share(Math.max(0, j - 1), ROWS - 1, 0, 0.115);
  sheet(b, {
    nu: COLS, nv: ROWS, skip: (_, j) => j === 0, color: (i, j) => (gold(i, j) ? C.gold : C.navy),
    at: (i, j) => {
      const p = collarAt(u(i), t(j));
      // It bends over its own foot, and one long fold runs down each side.
      const fold = Math.min(Math.abs(u(i) - 0.2), Math.abs(u(i) - 0.83)) * 0.4 - 0.012 * (1 - t(j));
      return { p, paint: gold(Math.min(i, COLS - 1), j) && j >= ROWS - 1 ? 1 : shade(Math.min(t(j) * 0.09 - 0.016, fold)), skin: CHEST_BONE };
    },
    back: {
      thickness: 0.004, color: (i, j) => (gold(i, j) ? C.gold : C.lapel), hem: C.gold,
      paint: (i, j) => (j >= ROWS - 1 ? 1 : i <= 1 || i >= COLS - 1 ? 0.8 : deep(t(j) * 0.1 - 0.045)),
    },
  });
}

/** Folded back from the front edge: from the breast it opens to a broad, pointed notch under the collar. */
function lapels(b: MeshBuilder): void {
  const [nu, nv] = [7, 15];
  const [low, tip] = [1.258, 1.43];
  for (const s of [1, -1]) {
    const point = (i: number, j: number): Dot => {
      // The last column and row are the gold edge, equally wide all along.
      const open = (j / nv) ** 0.72;
      const gold = 1 - Math.min(0.5, 0.075 / Math.max(0.01, open));
      const across = i === nu ? 1 : (gold * i) / (nu - 1);
      const t = j === nv ? 1 : (j / (nv - 1)) * 0.95;
      const h = lerp(lerp(low, NECKLINE - 0.012, t), lerp(low, tip, t), across);
      const a = s * (edgeAngle(h) - 0.02 + 0.69 * t ** 0.72 * across);
      // It rolls over at the front edge and lies down toward its own.
      const lift = 0.0045 + 0.0075 * Math.sin(Math.PI * Math.min(1, 0.12 + across * 0.95)) ** 1.5 * smoothstep(t * 3);
      return { ...onJacket(h, a, lift), paint: j >= nv - 1 || i >= nu - 1 ? 1 : shade(NECKLINE - 0.03 - h) };
    };
    sheet(b, {
      nu, nv, flip: s < 0, color: (i, j) => (i === nu - 1 || j === nv - 1 ? C.gold : C.lapel), at: point,
      back: { thickness: 0.004, color: C.lapel, hem: C.gold, only: () => false },
    });
  }
}

const on: Surface = (h, a, off = 0) => onJacket(h, a, off).p;

function edges(b: MeshBuilder): void {
  // Down one front edge, round the hem and up the other, on the rows of the cloth: it is sewn on and bends with it.
  const half = EDGE_WIDTH / 2;
  const front = Array.from({ length: BODY_ROWS - 2 }, (_, k) => lerp(hem(0.6), CHEST, (k + 1) / BODY_ROWS));
  const inset = (h: number): number => edgeAngle(h) + half / 0.1;
  const corner = inset(1.185);
  const line: (readonly [number, number])[] = [...front].reverse().map((h) => [h, inset(h)] as const);
  for (let k = 0; k <= 26; k++) {
    const a = wrapAngle(lerp(corner, Math.PI * 2 - corner, k / 26));
    line.push([hem(a) + half, a]);
  }
  for (const h of front) line.push([h, -inset(h)]);
  thread(b, on, line, EDGE_WIDTH, (_, h, a) => jacketSkin(h, a), C.gold, 0.002);
  // Over each shoulder from the collar, and down the middle of the back under the wheel.
  for (const s of [1, -1]) {
    const seam = [HOLE_TOP + 0.01, 1.465, 1.48, 1.5, NECKLINE].map((h) => [h, s * (ARM_ANGLE + 0.05)] as const);
    thread(b, on, seam, 0.0055, (_, h, a) => jacketSkin(h, a), C.gold, 0.003);
  }
  piping(b, [1.23, 1.245, 1.265, 1.285, 1.305].map((h) => ({ p: on(h, Math.PI, 0.0005), skin: jacketSkin(h, Math.PI) })), 0.002);
  piping(b, [1.41, 1.43, 1.46, 1.49, NECKLINE].map((h) => ({ p: on(h, Math.PI, 0.0005), skin: jacketSkin(h, Math.PI) })), 0.002);
}

/** The seam that shapes each front: from the arm hole in a bow over the breast down to the hem. */
function frontSeams(b: MeshBuilder): void {
  const path = [[1.375, 0.9], [1.345, 0.83], [1.31, 0.79], [1.275, 0.79], [1.24, 0.84], [1.215, 0.9], [1.192, 0.96]] as const;
  for (const s of [1, -1]) thread(b, on, path.map(([h, a]) => [h, s * a] as const), 0.0018, (_, h, a) => jacketSkin(h, a), C.ink, 0.0024);
}

export function jacketTrim(b: MeshBuilder): void {
  frontSeams(b);
  collar(b);
  lapels(b);
  edges(b);
  for (const s of [1, -1]) for (const h of [1.232, 1.207]) stud(b, seatOn(on, h, s * (edgeAngle(h) + 0.2), 0.001, jacketSkin(h, s)), 0.0048);
  // The wheel between her shoulder blades.
  gear(b, seatOn(on, 1.352, Math.PI, 0.007, CHEST_BONE), { radius: 0.065, teeth: 8, depth: 0.011 });
}
