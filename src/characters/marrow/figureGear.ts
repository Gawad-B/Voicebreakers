/** What hangs on his apron: the bow behind, the pocket with the paper name tags, and the pruning knife in its loop. */
import { Vector2, Vector3 } from 'three';
import { lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { rigid } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import type { ChainSpec } from '../springs';
import type { Seat } from '../voss/clockwork';
import { lathe, normalOf, plate, spot, sweep } from '../voss/clockworkKit';
import { seatOn, shade, sheet } from '../voss/figureCloth';
import type { Surface } from '../voss/figureCloth';
import type { Skirt } from './figureApron';
import { C } from './build';
import { band, fine, sewn } from './figureFittings';

/** A strip of canvas in the air: its middle, the way across it, half its width, and its bones. */
interface Ribbon { p: Vector3; across: Vector3; half: number; skin: Skin; paint?: number }

/** Round a strip's cross-section: share of the half width, and which face. */
const SECTION = [[-1, 0], [-0.9, 1], [0, 1.15], [0.9, 1], [1, 0], [0.9, -1], [0, -1.15], [-0.9, -1]] as const;

function ribbon(b: MeshBuilder, line: readonly Ribbon[], thick: number): void {
  const last = line.length - 1;
  const rows = line.map((k, j) => {
    const way = line[Math.min(last, j + 1)]!.p.clone().sub(line[Math.max(0, j - 1)]!.p).normalize();
    const across = k.across.clone().addScaledVector(way, -k.across.dot(way)).normalize();
    const out = across.clone().cross(way);
    return SECTION.map(([x, h]) => k.p.clone().addScaledVector(across, x * k.half).addScaledVector(out, (h * thick) / 2));
  });
  // Both ends are drawn together to a closed edge.
  const n = SECTION.length;
  sheet(b, {
    nu: n, nv: last + 2, closed: true, color: C.apronEdge,
    at: (i, j) => {
      const own = Math.min(last, Math.max(0, j - 1));
      const k = line[own]!;
      return { p: j === 0 || j === last + 2 ? k.p.clone() : rows[own]![i]!, paint: k.paint ?? 1, skin: k.skin };
    },
  });
}

/** Where the bow is tied: over the band at the small of the back. */
const KNOT = new Vector3(0, 1.082, -0.222);

/** One loose bow: two loops that droop, a knot, and two short ends that swing on a bone each. */
export function bow(b: MeshBuilder, rig: Rig): ChainSpec[] {
  const still = rigid(B.spine1);
  fine(b, 0.7, () => {
    for (const s of [1, -1]) {
      const [far, droop] = s > 0 ? [0.128, 0.05] : [0.114, 0.062];
      // Out along the back and home again further off it, so that the loop stands open.
      const loop = Array.from({ length: 13 }, (_, k): Ribbon => {
        const t = k / 12;
        const out = Math.sin(Math.PI * t) ** 0.75;
        const open = lerp(0.006, -0.012, t) - 0.026 * Math.sin(Math.PI * t) * (t - 0.36) * 2;
        return {
          p: KNOT.clone().add(new Vector3(s * (0.006 + far * out), 0.012 * out - droop * out * out, open)),
          across: new Vector3(0.35 * s * out, 1, -0.25), half: lerp(0.0095, 0.023, smoothstep(out * 1.3)), skin: still,
          paint: shade((out - 0.42 - (t < 0.5 ? 0.6 : 0)) * 0.08),
        };
      });
      ribbon(b, loop, 0.0055);
    }
    // The knot is a short turn of the same canvas.
    const knot = Array.from({ length: 9 }, (_, k): Ribbon => {
      const a = -0.35 * Math.PI + (k / 8) * 1.7 * Math.PI;
      return { p: KNOT.clone().add(new Vector3(0.002, 0.0205 * Math.cos(a), -0.004 - 0.0165 * Math.sin(a))), across: new Vector3(1, 0.12, 0), half: 0.0165, skin: still, paint: shade((Math.cos(a) + 0.6) * 0.05) };
    });
    ribbon(b, knot, 0.007);
  });
  return [1, -1].map((s): ChainSpec => {
    const length = s > 0 ? 0.2 : 0.165;
    const from = KNOT.clone().add(new Vector3(s * 0.012, -0.012, -0.006));
    const end = from.clone().add(new Vector3(s * 0.05, -length, -0.032));
    const [bone] = addChain(rig, B.spine1, [from]) as [number];
    const tail = Array.from({ length: 9 }, (_, k): Ribbon => {
      const t = k / 8;
      const p = from.clone().lerp(end, t);
      p.x += s * 0.012 * Math.sin(Math.PI * t);
      p.z -= 0.008 * Math.sin(Math.PI * t * 2);
      return { p, across: new Vector3(1, s * 0.25 + (k === 8 ? s * 0.35 : 0), 0.3 * s * Math.sin(t * 3)), half: lerp(0.01, 0.0215, smoothstep(t * 2.6)), skin: [B.spine1, bone, smoothstep(t * 5)], paint: shade((t - 0.14) * 0.2) };
    });
    fine(b, 0.7, () => ribbon(b, tail, 0.005));
    return { bones: [bone], end, stiffness: 0.04, damping: 0.86, gravity: 14, maxAngle: 0.9, keep: { side: -1, slack: 0.05 } };
  });
}

const [POCKET_IN, POCKET_OUT] = [-0.17, -0.6];
const [POCKET_LOW, POCKET_HIGH] = [0.715, 0.915];

/** The large pocket at his right, worn a little open by what he carries in it. */
function pocket(b: MeshBuilder, skirt: Skirt): void {
  const [cols, rows] = [10, 9];
  const place = (x: number, y: number, off: number): readonly [h: number, u: number, off: number] => {
    const round = 0.02 * Math.max(0, 1 - y * 4) * Math.abs(x) ** 3;
    const gape = 0.011 * smoothstep(y * 1.3 - 0.3) * (1 - x * x) + 0.004 * (1 - x ** 4) * Math.sin(Math.PI * Math.min(1, y * 1.6));
    return [lerp(POCKET_LOW, POCKET_HIGH, y) + round - 0.009 * (1 - x * x) * y, lerp(POCKET_OUT, POCKET_IN, (x + 1) / 2) * (1 - 0.03 * (1 - y)), 0.0055 + gape + off];
  };
  const cloth: Surface = (y, x, off = 0) => {
    const [h, u, o] = place(x, y, off);
    return skirt.on(h, u, o);
  };
  const skin = (y: number, x: number): Skin => {
    const [h, u] = place(x, y, 0);
    return skirt.skin(u, h);
  };
  sheet(b, {
    nu: cols, nv: rows, loose: true, color: (_, j) => (j === rows - 1 ? C.apronEdge : C.apron),
    at: (i, j) => {
      const [x, y] = [(i / cols) * 2 - 1, j < rows - 1 ? (j / (rows - 1)) * 0.86 : j === rows ? 1 : 0.86];
      return { p: cloth(y, x), paint: shade(Math.min(0.09 - Math.abs(x - 0.1) * 0.06, 0.02 + y * 0.12, 0.05)), skin: skin(y, x) };
    },
    back: { thickness: 0.005, color: C.apron, hem: C.apronEdge, paint: () => 0.2, only: (_, j) => j > rows - 4 },
  });
  const line = [...[0.84, 0.6, 0.36, 0.12].map((y) => [y, -0.92] as const), ...[-0.8, -0.4, 0, 0.4, 0.8].map((x) => [0.06, x] as const), ...[0.12, 0.36, 0.6, 0.84].map((y) => [y, 0.92] as const)];
  sewn(b, cloth, line, 0.0022, (_, y, x) => skin(y, x), 0.003);
  sewn(b, cloth, [-0.94, -0.5, 0, 0.5, 0.94].map((x) => [0.84, x] as const), 0.0022, (_, y, x) => skin(y, x), 0.003);
}

/** Blank paper tags threaded on a cord, standing out of the pocket like a hand of cards. */
function tags(b: MeshBuilder, skirt: Skirt): void {
  const shape = [[-0.021, -0.045], [0.021, -0.045], [0.021, 0.034], [0.011, 0.045], [-0.011, 0.045], [-0.021, 0.034]].map(([x, y]) => new Vector2(x, y));
  const hole = Array.from({ length: 6 }, (_, k) => new Vector2(Math.cos((-k * Math.PI) / 3) * 0.0042, 0.033 + Math.sin((-k * Math.PI) / 3) * 0.0042));
  const holes: Vector3[] = [];
  const deck = [[-0.47, 0.918, 0.32], [-0.41, 0.93, 0.1], [-0.35, 0.922, -0.14], [-0.295, 0.908, -0.36]] as const;
  deck.forEach(([u, h, turn], k) => {
    const seat = seatOn(skirt.on, h, u, 0.0042 + k * 0.0027, skirt.skin(u, h), turn);
    fine(b, 0.5, () => plate(b, seat, [shape, hole], { h0: 0, h1: 0.0016, bevel: 0.0004, color: C.paper, skin: seat.skin }));
    holes.push(spot(seat, normalOf(seat), 0, 0.034, 0.002));
  });
  // The cord goes through all of them, and its two ends hang over the pocket's edge.
  const skin = skirt.skin(-0.38, 0.92);
  const out = normalOf(seatOn(skirt.on, 0.92, -0.38, 0, skin));
  const knots = [
    skirt.on(0.862, -0.52, 0.026), skirt.on(0.905, -0.505, 0.025), ...holes.map((p, k) => p.addScaledVector(out, 0.004 + (k % 2) * 0.002)), skirt.on(0.915, -0.25, 0.024), skirt.on(0.875, -0.235, 0.027), skirt.on(0.84, -0.243, 0.026),
  ];
  fine(b, 0.5, () => cord(b, knots, 0.0026, C.cord, () => skin));
}

/** A round string through the points. */
function cord(b: MeshBuilder, points: readonly Vector3[], radius: number, color: number, skin: (ring: number) => Skin, radii?: readonly number[]): void {
  const sides = 6;
  const last = points.length - 1;
  const side = new Vector3(0, 0, 1);
  const rings = points.map((p, k) => {
    const way = points[Math.min(last, k + 1)]!.clone().sub(points[Math.max(0, k - 1)]!).normalize();
    const u = side.addScaledVector(way, -side.dot(way)).normalize().clone();
    const w = way.clone().cross(u);
    return Array.from({ length: sides }, (_, i) => {
      const a = (i * Math.PI * 2) / sides;
      return p.clone().addScaledVector(u, Math.cos(a) * (radii?.[k] ?? radius)).addScaledVector(w, Math.sin(a) * (radii?.[k] ?? radius));
    });
  });
  sweep(b, rings, { color: () => color, skin, round: true });
}

/** The pruning knife at his left: a bent handle of horn, a steel collar and a short hooked blade, in a loop of canvas. */
function knife(b: MeshBuilder, skirt: Skirt): void {
  const [u, h] = [0.62, 0.885];
  const seat: Seat = seatOn(skirt.on, h, u, 0.018, skirt.skin(u, h), 0.16);
  const n = normalOf(seat);
  const at = (x: number, y: number, up = 0): Vector3 => spot(seat, n, x, y, up);
  fine(b, 0.7, () => {
    const handle = [[0.012, 0.108, 0.008], [0.0125, 0.103, 0.0125], [0.0095, 0.085, 0.0145], [0.003, 0.06, 0.0125], [-0.001, 0.035, 0.012], [0, 0.012, 0.0125], [0, 0, 0.011]] as const;
    cord(b, handle.map(([x, y]) => at(x, y)), 0.01, C.horn, () => seat.skin, handle.map(([, , r]) => r));
    const down: Seat = { at: at(0, 0.006), u: seat.u, w: n.clone(), skin: seat.skin };
    lathe(b, down, [[0, -0.001], [0.0135, 0], [0.0135, 0.015], [0.0105, 0.018], [0, 0.018]], 10, C.steel, seat.skin);
    const blade = [[-0.0095, -0.008], [-0.0105, -0.045], [-0.006, -0.071], [0.006, -0.089], [0.022, -0.096], [0.0135, -0.08], [0.0095, -0.06], [0.0095, -0.008]].map(([x, y]) => new Vector2(x, y));
    plate(b, seat, [blade], { h0: -0.0022, h1: 0.0022, bevel: 0.0014, color: C.steel, skin: seat.skin });
  });
  // The loop: up both sides of the handle and round over it.
  const loop: Surface = (y, x, off = 0) => {
    const over = 0.031 * Math.sqrt(Math.max(0, 1 - Math.min(1, Math.abs(x)) ** 2.6));
    return at(x * 0.03, y, -0.0155 + over + off);
  };
  band(b, loop, { path: Array.from({ length: 11 }, (_, k) => [0.048, lerp(-1.1, 1.1, k / 10)] as const), half: 0.0145, thick: 0.0045, color: C.apronEdge, off: () => 0.0045, skin: () => seat.skin });
}

export function gear(b: MeshBuilder, skirt: Skirt): void {
  tags(b, skirt);
  pocket(b, skirt);
  knife(b, skirt);
}
