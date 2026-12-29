import { ShapeUtils, Vector2, Vector3 } from 'three';
import { B, sideSign } from '../bones';
import type { Side } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import { circleOutline, extrude, rod, v } from '../shapes';
import type { ChainSpec } from '../springs';
import { PROPORTIONS } from './build';
import { NELL_COLOURS as C } from './colours';
import { DOG, HERON } from './puppetShapes';
import type { Puppet, Piece } from './puppetShapes';

const DEPTH = 0.006;
/** The pale rim round every face of the card. */
const RIM = 0.0098;
/** From the middle of the fist to the animal's feet: far enough that it stands above her head when her fists are at her chin. */
const ROD = 0.23;

type Frame = (u: number, up: number, depth: number) => Vector3;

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

/** A flat cut-out with thickness and a pale edge, its holes right through it. */
function card(b: MeshBuilder, piece: Piece, at: Frame, skin: Skin): void {
  const loops = [piece.outline, ...(piece.holes ?? [])].map((loop, i) => {
    const points = loop.map(([u, up]) => new Vector2(u, up));
    return ShapeUtils.isClockWise(points) === (i === 0) ? points.reverse() : points;
  });
  const z = piece.layer * DEPTH * 0.7;
  const n = at(0, 0, 1).sub(at(0, 0, 0));
  const a = new Vector3();
  const c = new Vector3();
  /** A triangle of one face, turned by where it ends up, for the frame may be mirrored. */
  const flat = (points: readonly Vector2[], side: 1 | -1, lift: number, color: number): void => {
    const [p, q, r] = points.map((s) => at(s.x, s.y, z + side * (DEPTH / 2 + lift))) as [Vector3, Vector3, Vector3];
    const way = a.copy(q).sub(p).cross(c.copy(r).sub(p)).dot(n) * side > 0;
    const [i, j, k] = [p, way ? q : r, way ? r : q].map((s) => b.vertex(s, color, skin));
    b.tri(i!, j!, k!);
  };
  const all = loops.flat();
  for (const tri of ShapeUtils.triangulateShape(loops[0]!, loops.slice(1))) {
    for (const side of [1, -1] as const) flat(tri.map((i) => all[i]!), side, 0, C.card);
  }
  const mirrored = at(1, 0, 0).sub(at(0, 0, 0)).cross(at(0, 1, 0).sub(at(0, 0, 0))).dot(n) < 0;
  for (const loop of loops) {
    const inner = inset(loop, RIM);
    loop.forEach((p, i) => {
      const k = (i + 1) % loop.length;
      const q = loop[k]!;
      for (const side of [1, -1] as const) {
        flat([p, q, inner[k]!], side, 0.0006, C.rim);
        flat([p, inner[k]!, inner[i]!], side, 0.0006, C.rim);
      }
      const [from, to] = mirrored ? [q, p] : [p, q];
      b.quad(b.vertex(at(from.x, from.y, z + DEPTH / 2), C.rim, skin), b.vertex(at(from.x, from.y, z - DEPTH / 2), C.rim, skin),
        b.vertex(at(to.x, to.y, z - DEPTH / 2), C.rim, skin), b.vertex(at(to.x, to.y, z + DEPTH / 2), C.rim, skin));
    });
  }
}

export function grip(rig: Rig, side: Side): Vector3 {
  const wrist = rig.restPos[side === 'L' ? B.handL : B.handR]!;
  return v(wrist.x + sideSign(side) * 0.075 * PROPORTIONS.handScale, wrist.y - 0.02, wrist.z + 0.012);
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
  const at: Frame = (u, h, depth) => foot.clone().addScaledVector(ahead, u).addScaledVector(up, h).addScaledVector(n, depth);
  b.line = 1.2;
  for (const piece of what.pieces) card(b, piece, at, skin);
  b.line = 0.65;
  for (const s of [1, -1]) {
    for (const [u, h] of what.pins) extrude(b, circleOutline(0.0075, 10), at(u, h, s * 0.0095), ahead, up, 0.004, C.brass, skin);
  }
  const [u, h, r] = what.eye;
  extrude(b, circleOutline(r, 10), at(u, h, 0.0042), ahead, up, 0.0085, C.stageLight, skin);
  rod(b, from, at(0, 0.035, 0), 0.0085, 0.0075, C.pale, skin, 8);
  b.line = 1;
  return { bones, end: at(0, 0.22, 0), stiffness: 0, damping: 0.78, gravity: -120, maxAngle: Math.PI };
}

/** The heron in her left hand and the dog in her right. */
export function puppets(b: MeshBuilder, rig: Rig): ChainSpec[] {
  return [puppet(b, rig, 'L', HERON), puppet(b, rig, 'R', DOG)];
}

/** What stays fixed in her right fist: the handle of the dog's rod, knobbed at its end. Built round the grip. */
export function dog(b: MeshBuilder): void {
  b.line = 0.55;
  rod(b, v(0, 0, -0.05), v(0, 0, 0.012), 0.0085, 0.0085, C.pale, rigid(0), 8);
  extrude(b, circleOutline(0.0115, 10), v(0, 0, -0.055), v(1, 0, 0), v(0, 1, 0), 0.014, C.woodDeep, rigid(0));
  b.line = 1;
}
