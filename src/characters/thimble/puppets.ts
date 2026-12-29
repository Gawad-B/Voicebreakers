/**
 * Her two shadow puppets, the heron in her left hand and the dog in her right: thick black card with a pale cut edge, brass pins
 * and a lit eye, each on a thin rod. Their shapes, places and bones are those of the old ones, for props and stage use them too.
 */
import { ShapeUtils, Vector2, Vector3 } from 'three';
import { B, sideSign } from '../bones';
import type { Side } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { NELL_COLOURS } from '../nell/colours';
import { DOG, HERON } from '../nell/puppetShapes';
import type { Piece, Puppet } from '../nell/puppetShapes';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import { v } from '../shapes';
import type { ChainSpec } from '../springs';
import { lathe } from '../voss/clockworkKit';
import type { Frame } from '../voss/clockworkKit';
import { C, PROPORTIONS } from './build';
import { tube } from './figureKit';

const DEPTH = 0.0085;
/** From the middle of one layer of card to the next. */
const LAYER = 0.0042;
/** The pale rim round every face of the card, and how far it slopes down to the cut edge. */
const RIM = 0.0098;
const SLOPE = 0.0016;
/** From the middle of the fist to the animal's feet: far enough that it stands above her head when her fists are at her chin. */
const ROD = 0.23;
const THIN = 0.0056;
/** Where the leather round the rod begins and ends, along it from the middle of the fist. */
const WRAP = [-0.06, 0.066] as const;

/** A place on the card: forward, up, and out of it. */
type Place = (u: number, up: number, depth: number) => Vector3;

/** Each corner of a loop moved into the card: the outline turns one way and the holes the other. */
function inset(loop: readonly Vector2[], width: number): Vector2[] {
  return loop.map((p, i) => {
    const before = p.clone().sub(loop[(i + loop.length - 1) % loop.length]!).normalize();
    const after = loop[(i + 1) % loop.length]!.clone().sub(p).normalize();
    const n = new Vector2(-before.y, before.x);
    const miter = n.clone().add(new Vector2(-after.y, after.x)).normalize();
    return p.clone().addScaledVector(miter, width / Math.max(0.45, miter.dot(n)));
  });
}

/** A flat cut-out with its holes right through it. The rim slopes to the edge, and the cut itself lies in the shade: so it has thickness from anywhere. */
function card(b: MeshBuilder, piece: Piece, at: Place, skin: Skin): void {
  const loops = [piece.outline, ...(piece.holes ?? [])].map((loop, i) => {
    const points = loop.map(([u, up]) => new Vector2(u, up));
    return ShapeUtils.isClockWise(points) === (i === 0) ? points.reverse() : points;
  });
  const z = piece.layer * LAYER;
  const low = DEPTH / 2 - SLOPE;
  const n = at(0, 0, 1).sub(at(0, 0, 0));
  const a = new Vector3();
  const c = new Vector3();
  /** A triangle of one face, turned by where it ends up, for the frame may be mirrored. */
  const flat = (corners: readonly (readonly [Vector2, number])[], side: 1 | -1, color: number): void => {
    const [p, q, r] = corners.map(([s, h]) => at(s.x, s.y, z + side * h)) as [Vector3, Vector3, Vector3];
    const way = a.copy(q).sub(p).cross(c.copy(r).sub(p)).dot(n) * side > 0;
    const [i, j, k] = [p, way ? q : r, way ? r : q].map((s) => b.vertex(s, color, skin));
    b.tri(i!, j!, k!);
  };
  const all = loops.flat();
  for (const tri of ShapeUtils.triangulateShape(loops[0]!, loops.slice(1))) {
    for (const side of [1, -1] as const) flat(tri.map((i) => [all[i]!, low] as const), side, C.card);
  }
  const mirrored = at(1, 0, 0).sub(at(0, 0, 0)).cross(at(0, 1, 0).sub(at(0, 0, 0))).dot(n) < 0;
  for (const loop of loops) {
    const inner = inset(loop, RIM);
    loop.forEach((p, i) => {
      const k = (i + 1) % loop.length;
      const q = loop[k]!;
      for (const side of [1, -1] as const) {
        flat([[p, low], [q, low], [inner[k]!, DEPTH / 2]], side, C.rim);
        flat([[p, low], [inner[k]!, DEPTH / 2], [inner[i]!, DEPTH / 2]], side, C.rim);
      }
      const [from, to] = mirrored ? [q, p] : [p, q];
      const cut = (s: Vector2, h: number): number => b.vertex(at(s.x, s.y, z + h), C.rim, skin, 0, { paint: 0.2 });
      b.quad(cut(from, low), cut(from, -low), cut(to, -low), cut(to, low));
    });
  }
}

/** The middle of the fist, where the rod runs through it. */
function grip(rig: Rig, side: Side): Vector3 {
  const wrist = rig.restPos[side === 'L' ? B.handL : B.handR]!;
  return v(wrist.x + sideSign(side) * 0.075 * PROPORTIONS.handScale, wrist.y - 0.02, wrist.z + 0.012);
}

/** A stretch of the rod wound with two strips of leather, `from` and `to` metres along it, in the direction `way`. */
function wound(b: MeshBuilder, middle: Vector3, way: Vector3, from: number, to: number, skin: Skin): void {
  const n = Math.ceil((to - from) / 0.0075);
  const last = n + 2;
  tube(b, {
    line: Array.from({ length: last + 1 }, (_, j) => middle.clone().addScaledVector(way, from + (to - from) * Math.max(0, Math.min(1, (j - 1) / n)) + (j === 0 ? -0.0008 : j === last ? 0.0008 : 0))),
    // Closed at the ends, for a hand that turns over shows them.
    radius: (j) => (j === 0 || j === last ? 0.0003 : j % 2 ? 0.0082 : 0.0076), round: 8, twisted: 0.5,
    color: (i) => (i % 4 < 2 ? C.strap : C.woodDeep), skin: () => skin, out: new Vector3(way.y, way.z, way.x),
  });
}

/** What stays fixed in a fist: the wound handle of its rod with a brass knob at the lower end. */
function handle(b: MeshBuilder, middle: Vector3, skin: Skin): void {
  const up = v(0, 0, 1);
  wound(b, middle, up, WRAP[0], 0.02, skin);
  const below: Frame = { at: middle.clone().addScaledVector(up, WRAP[0]), u: v(0, 1, 0), w: v(1, 0, 0) };
  lathe(b, below, [[0.0066, -0.002], [0.0098, 0.0015, C.brass], [0.0102, 0.006, C.brass], [0.0062, 0.0105, C.goldPale], [0, 0.0115, C.goldPale]], 10, C.brass, skin);
}

/**
 * A puppet on its rod, on a bone of its own that floats: it stands upright above the fist however the hand turns.
 * The card is spanned by the thumb, which the rod follows at rest, and the arm, so that once upright it shows its flat
 * side to whoever watches from the side, nose forward.
 */
function puppet(b: MeshBuilder, rig: Rig, side: Side, what: Puppet): ChainSpec {
  const from = grip(rig, side);
  const bones = addChain(rig, side === 'L' ? B.handL : B.handR, [from]);
  const skin = rigid(bones[0]!);
  const ahead = v(sideSign(side), 0, 0);
  const up = v(0, 0, 1);
  const n = ahead.clone().cross(up);
  const foot = from.clone().addScaledVector(up, ROD);
  const at: Place = (u, h, depth) => foot.clone().addScaledVector(ahead, u).addScaledVector(up, h).addScaledVector(n, depth);
  /** A round thing on one face of the card. */
  const on = (u: number, h: number, depth: number): Frame => ({ at: at(u, h, depth), u: depth > 0 ? ahead : up, w: depth > 0 ? up : ahead });
  b.line = 1.2;
  for (const piece of what.pieces) card(b, piece, at, skin);
  b.line = 0.6;
  const [eyeU, eyeH, eye] = what.eye;
  for (const s of [1, -1]) {
    for (const [u, h] of what.pins) {
      lathe(b, on(u, h, s * 0.0078), [[0.0088, -0.002], [0.0088, 0.0028, C.brass], [0.0066, 0.0046, C.brass], [0.0062, 0.0046, C.goldDeep], [0.0036, 0.006, C.goldPale], [0, 0.0064, C.goldPale]], 10, C.brass, skin);
    }
    // A window of lit paper in a ring of brass.
    const front = LAYER + DEPTH / 2;
    const face = s > 0 ? front : LAYER - DEPTH / 2;
    lathe(b, on(eyeU, eyeH, s > 0 ? face : Math.min(face, -0.0001)), [[eye * 1.22, -0.001], [eye * 1.2, 0.0018, C.brass], [eye, 0.0022, C.brass], [eye * 0.98, 0.0012, C.goldDeep], [eye * 0.6, 0.0026, NELL_COLOURS.stageLight], [0, 0.0032, NELL_COLOURS.stageLight]], 14, C.brass, skin);
  }
  // The rod ends in a brass clip that holds the card between two tongues.
  const stick = (h: number, r: number): readonly [Vector3, number] => [at(0, h, 0), r];
  const line = [stick(-ROD, THIN), stick(-ROD * 0.66, THIN), stick(-ROD * 0.33, THIN * 0.96), stick(-0.016, THIN * 0.92)];
  tube(b, { line: line.map(([p]) => p), radius: (j) => line[j]![1], round: 8, color: C.rim, skin: () => skin, out: ahead });
  const clip = [stick(-0.019, 0.004), stick(-0.0185, 0.0078), stick(-0.004, 0.0082), stick(0.0, 0.0098), stick(0.021, 0.0092), stick(0.0225, 0.002)];
  tube(b, { line: clip.map(([p]) => p), radius: (j) => clip[j]![1], round: 8, color: C.brass, skin: () => skin, out: ahead });
  wound(b, from, up, 0, WRAP[1], skin);
  b.line = 1;
  return { bones, end: at(0, 0.22, 0), stiffness: 0, damping: 0.78, gravity: -120, maxAngle: Math.PI };
}

/** The heron in her left hand and the dog in her right. */
export function puppets(b: MeshBuilder, rig: Rig): ChainSpec[] {
  const chains = [puppet(b, rig, 'L', HERON), puppet(b, rig, 'R', DOG)];
  // The other handle is a thing of its own, as every weapon is: `dog`.
  b.line = 0.55;
  handle(b, grip(rig, 'L'), rigid(B.handL));
  b.line = 1;
  return chains;
}

/** What stays fixed in her right fist: the handle of the dog's rod. Built round the grip. */
export function dog(b: MeshBuilder): void {
  b.line = 0.55;
  handle(b, v(0, 0, 0), rigid(0));
  b.line = 1;
}
