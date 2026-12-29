/** Her pendulum blade, built along +Z from the grip: a banded haft, a clock in a gold ring and the great crescent. */
import { ShapeUtils, Vector2, Vector3 } from 'three';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { C } from './build';
import { dial } from './clockwork';
import { lathe, plate, spot, sweep } from './clockworkKit';
import type { Frame, Step } from './clockworkKit';
import { backAt, CLOCK_AT, crescent } from './weaponBlade';

export { CLOCK_AT, REACH } from './weaponBlade';

const SKIN = rigid(0);
const Y = new Vector3(0, 1, 0);
/** Turned parts of the haft: heights are places along +Z. */
const HAFT: Frame = { at: new Vector3(), u: new Vector3(1, 0, 0), w: Y };
/** The plane of the blade: x is along +Z from the clock's middle, y along +Y. */
const PLANE: Frame = { at: new Vector3(0, 0, CLOCK_AT), u: new Vector3(0, 0, 1), w: Y };
/** A plate of the blade's plane faces -X. */
const SIDE = new Vector3(-1, 0, 0);

/** How many sides the turned gold has: round beside her hand, and a little less so at the ends. */
const COLLAR = 19;
const TURNED = 12;

/** A raised collar about the haft from `z` on, `long` of it. */
function collar(b: MeshBuilder, z: number, long: number, radius: number): void {
  const k = Math.min(long * 0.24, 0.0045);
  lathe(b, HAFT, [[0, z], [radius - k, z], [radius, z + k, C.goldPale], [radius, z + long - k],
    [radius - k, z + long, C.goldPale], [0, z + long]], COLLAR, C.gold, SKIN);
}

function haft(b: MeshBuilder): void {
  lathe(b, HAFT, [[0, -0.2], [0.014, -0.2], [0.014, 0.68], [0, 0.68]], 12, C.haft, SKIN);
  // The end cap, the lowest of it at -0.215.
  lathe(b, HAFT, [[0, -0.215], [0.013, -0.21], [0.021, -0.198, C.goldPale], [0.021, -0.184], [0.016, -0.178, C.goldDeep],
    [0.019, -0.172], [0.019, -0.164, C.goldPale], [0, -0.158]], TURNED, C.gold, SKIN);
  collar(b, -0.115, 0.03, 0.022);
  collar(b, -0.082, 0.008, 0.018);
  collar(b, 0.092, 0.03, 0.022);
  collar(b, 0.345, 0.038, 0.02);
  // The stepped neck up into the ring.
  const neck: Step[] = [[0, 0.61], [0.019, 0.614, C.goldDeep]];
  for (const [z, long, r] of [[0.62, 0.03, 0.021], [0.662, 0.048, 0.025], [0.722, 0.022, 0.02], [0.756, 0.046, 0.027]] as const) {
    neck.push([r - 0.005, z, C.goldDeep], [r, z + 0.005, C.goldPale], [r, z + long - 0.005], [r - 0.005, z + long, C.goldPale], [0.012, z + long + 0.005, C.goldDeep]);
  }
  neck.push([0, 0.812, C.goldDeep]);
  lathe(b, HAFT, neck, TURNED, C.gold, SKIN);
}

const polar = (degrees: number, r: number): Vector2 =>
  new Vector2(Math.cos((degrees * Math.PI) / 180) * r, Math.sin((degrees * Math.PI) / 180) * r);

/** A piece of a ring from one angle to another, counter-clockwise. */
function arc(from: number, to: number, inner: number, outer: number, step = 10): Vector2[] {
  const n = Math.max(1, Math.round((to - from) / step));
  const at = (i: number, r: number): Vector2 => polar(from + ((to - from) * i) / n, r);
  return [...Array.from({ length: n + 1 }, (_, i) => at(i, outer)), ...Array.from({ length: n + 1 }, (_, i) => at(n - i, inner))];
}

function flatPlate(b: MeshBuilder, outline: Vector2[], half: number, color: number, edge: number): void {
  plate(b, PLANE, [outline], { h0: -half, h1: half, bevel: 0.0028, backBevel: 0.0028, color, edge, skin: SKIN });
}

/** Opposite the crescent's mass: half a dark gear ring with gold teeth and two struts in to the clock. */
function halfGear(b: MeshBuilder): void {
  flatPlate(b, arc(62, 190, 0.094, 0.114), 0.0085, C.haft, C.goldDeep);
  for (const a of [74, 99, 124, 149, 174]) {
    flatPlate(b, [polar(a - 8, 0.11), polar(a - 4.5, 0.134), polar(a + 4.5, 0.134), polar(a + 8, 0.11)], 0.0095, C.gold, C.goldPale);
  }
  for (const a of [88, 150]) strut(b, a, 0.066, 0.098, 0.012);
}

/** A waisted bar from the clock outward, with a ridge on both sides. */
function strut(b: MeshBuilder, degrees: number, from: number, to: number, width: number): void {
  const along = polar(degrees, 1);
  const rings = ([[from, 1], [(from + to) / 2, 0.55], [to, 1]] as const).map(([r, share]) => {
    const w = width * share;
    const p = (side: number, h: number): Vector3 => spot(PLANE, SIDE, along.x * r - along.y * side, along.y * r + along.x * side, h);
    return [p(w, 0), p(0, 0.01), p(-w, 0), p(0, -0.01)];
  });
  sweep(b, rings, { color: (i) => (i % 2 === 0 ? C.goldDeep : C.gold), skin: () => SKIN });
}

/** A dark plate with a gold edge about the given outline. */
function dark(b: MeshBuilder, outline: Vector2[], half: number): void {
  if (ShapeUtils.area(outline) < 0) outline.reverse();
  plate(b, PLANE, [outline], { h0: -half, h1: half, bevel: 0.0032, backBevel: 0.0032, color: C.haft, edge: C.gold, skin: SKIN });
}

/** A curved limb of the frame along places given as angle, radius and half width; a width of nothing is a point. */
function limb(b: MeshBuilder, spine: readonly (readonly [number, number, number])[], half: number): void {
  const at = spine.map(([a, r]) => polar(a, r));
  const left: Vector2[] = [];
  const right: Vector2[] = [];
  at.forEach((p, i) => {
    const along = at[Math.min(at.length - 1, i + 1)]!.clone().sub(at[Math.max(0, i - 1)]!).normalize();
    const across = new Vector2(-along.y, along.x).multiplyScalar(spine[i]![2]);
    left.push(p.clone().add(across));
    if (spine[i]![2] > 0) right.push(p.clone().sub(across));
  });
  dark(b, [...left, ...right.reverse()], half);
}

/** The frame between clock and blade: a jagged web, three claws that all hook the same way and two ties to the back. */
function claws(b: MeshBuilder): void {
  const web = ([[-84, 0.092], [-64, 0.132], [-52, 0.11], [-24, 0.124], [-8, 0.106], [22, 0.129], [34, 0.108], [56, 0.119], [68, 0.09],
    [30, 0.08], [0, 0.08], [-30, 0.08], [-60, 0.08]] as const).map(([a, r]) => polar(a, r));
  dark(b, web, 0.0065);
  limb(b, [[62, 0.088, 0.017], [46, 0.118, 0.018], [30, 0.137, 0.015], [12, 0.14, 0]], 0.0095);
  limb(b, [[14, 0.088, 0.018], [-4, 0.118, 0.019], [-20, 0.14, 0.015], [-42, 0.143, 0]], 0.0088);
  limb(b, [[-38, 0.088, 0.017], [-58, 0.12, 0.018], [-74, 0.146, 0.014], [-97, 0.158, 0]], 0.0095);
  for (const [from, to] of [[34, 44], [-60, -52]] as const) limb(b, [[from, 0.105, 0.013], [to, backAt(to) + 0.004, 0.017]], 0.008);
}

/** The thinner ring outside the clock's own, the same on both faces. */
function outerRing(b: MeshBuilder): void {
  lathe(b, { at: PLANE.at, u: new Vector3(0, 0, -1), w: Y }, [[0.083, -0.012], [0.091, -0.012, C.goldDeep], [0.0945, -0.0085, C.goldPale],
    [0.0945, 0.0085, C.gold], [0.091, 0.012, C.goldPale], [0.083, 0.012, C.gold], [0.083, -0.012, C.haft]], 20, C.gold, SKIN);
}

/** The clock on both faces: one heavy ring that stands well forward on either side, a deep dark wall and the face at its bottom. */
function clock(b: MeshBuilder): void {
  lathe(b, { at: PLANE.at, u: new Vector3(0, 0, -1), w: Y }, [[0.05, -0.008], [0.056, -0.02, C.haft], [0.061, -0.0245, C.goldPale], [0.069, -0.0245, C.gold],
    [0.074, -0.019, C.goldPale], [0.074, 0.019, C.goldDeep], [0.069, 0.0245, C.goldPale], [0.061, 0.0245, C.gold], [0.056, 0.02, C.goldPale],
    [0.05, 0.008, C.haft], [0.05, -0.008, C.haft]], 20, C.gold, SKIN);
  for (const way of [1, -1]) {
    dial(b, { at: new Vector3(way * 0.0055, 0, CLOCK_AT), u: new Vector3(0, 0, -way), w: Y, skin: SKIN },
      { radius: 0.0505, depth: 0.009, hour: 10, minute: 10, bare: true, face: 0.88 });
  }
}

export function weapon(b: MeshBuilder): void {
  const held = b.line;
  b.line = held * 0.9;
  haft(b);
  b.line = held * 1.25;
  crescent(b);
  b.line = held * 0.7;
  halfGear(b);
  claws(b);
  // A dark seat between the two rings.
  flatPlate(b, arc(0, 350, 0.069, 0.085, 19), 0.006, C.haft, C.goldDeep);
  outerRing(b);
  clock(b);
  b.line = held;
}
