/** The night of Hanabi: thirty kites, the net of their lines, a quay's railing, a crooked drum tower with its lamps, and the moon. */
import { Matrix4, Vector3, type Bone } from 'three';
import { rigid, type MeshBuilder, type Skin } from '../../characters/meshBuilder';
import { ellipsoid, rod, v } from '../../characters/shapes';
import { clamp01, easeInCubic, easeInOutCubic, easeOutCubic, lerp, smoothstep } from '../../core/math';
import { BURSTS, HANABI, HANG, PAPERS, sideOf, skySpot, SPRINGS, STAIR, STRIKES } from '../director/quill';
import { placeAt, shotAt, type Placement, type ShotSample } from '../director/sample';
import type { Local, Scenery } from '../director/types';
import { createParts, hidePart, setPart, type Piece } from './kit';

const D = 6;
const LAND = 360;
export const KITE_COUNT = 30;
const PER_MESH = 15;
/** The paper is lit from inside, like a lantern. */
const LIT = -0.75;
const RIM = 0x27336b;
const NOTCH = 0xfff6e0;
const NOTCH_ON_WHITE = 0x2a4fa8;
const WOOD = 0x6b3f2a;
const WOOD_DARK = 0x3f2418;
const WOOD_PALE = 0x8a5a38;
const LINE = 0xffdf8a;
const MOON = 0xfff3d0;

/** Each kite's own spot in the sky, and the side each blow of the stair comes from. */
const SKY = Array.from({ length: KITE_COUNT }, (_, i) => skySpot(i));
const SIDES = STRIKES.map((_, k) => sideOf(k));

/** A kite one high: its corners, from the middle of its cross. */
const TOP = 0.45;
const BOTTOM = -0.55;
const HALF = 0.36;
const CROSS = 0.12;
/** Each of the two pieces of a tail. */
const TAIL = 0.55;

type P2 = readonly [number, number];

/** One triangle seen from both sides; the corners turn left as seen from the front. */
function leaf(b: MeshBuilder, skin: Skin, color: number, out: number, a: P2, c: P2, d: P2): void {
  for (const side of [1, -1]) {
    const i = b.vertex(v(a[0], a[1], out * side), color, skin, LIT);
    const j = b.vertex(v(c[0], c[1], out * side), color, skin, LIT);
    const k = b.vertex(v(d[0], d[1], out * side), color, skin, LIT);
    if (side > 0) b.tri(i, j, k);
    else b.tri(i, k, j);
  }
}

/** Paper with three swallow-tail notches that grow toward the top, inside a dark bound edge. */
const kiteBody = (paper: number): Piece => ({
  bones: 1,
  build(b) {
    const skin = rigid(0);
    const corners: readonly P2[] = [[0, TOP], [-HALF, CROSS], [0, BOTTOM], [HALF, CROSS]];
    leaf(b, skin, paper, 0.004, corners[0]!, corners[1]!, corners[3]!);
    leaf(b, skin, paper, 0.004, corners[1]!, corners[2]!, corners[3]!);
    for (let i = 0; i < 4; i++) {
      const a = corners[i]!;
      const c = corners[(i + 1) % 4]!;
      const inA: P2 = [a[0] * 0.88, a[1] * 0.88];
      const inC: P2 = [c[0] * 0.88, c[1] * 0.88];
      leaf(b, skin, RIM, 0.008, a, c, inC);
      leaf(b, skin, RIM, 0.008, a, inC, inA);
    }
    const paint = paper === PAPERS[4] ? NOTCH_ON_WHITE : NOTCH;
    for (const [low, wide, high] of [[-0.29, 0.1, 0.07], [-0.14, 0.15, 0.1], [0.03, 0.22, 0.13]] as const) {
      leaf(b, skin, paint, 0.007, [0, low], [wide, low + high], [0, low + high * 0.75]);
      leaf(b, skin, paint, 0.007, [0, low], [0, low + high * 0.75], [-wide, low + high]);
    }
  },
});

/** A length of tail hanging from its bone's origin, a paper bow at its end. */
const kiteTail = (bow: number): Piece => ({
  bones: 1,
  build(b) {
    const skin = rigid(0);
    leaf(b, skin, RIM, 0, [-0.012, 0], [-0.012, -TAIL], [0.012, -TAIL]);
    leaf(b, skin, RIM, 0, [-0.012, 0], [0.012, -TAIL], [0.012, 0]);
    leaf(b, skin, bow, 0.003, [0, -TAIL], [-0.12, -TAIL + 0.06], [-0.12, -TAIL - 0.06]);
    leaf(b, skin, bow, 0.003, [0, -TAIL], [0.12, -TAIL - 0.06], [0.12, -TAIL + 0.06]);
  },
});

const kitePieces = (from: number): Piece[] => Array.from({ length: PER_MESH }, (_, n) => {
  const i = from + n;
  return [kiteBody(PAPERS[i % 5]!), kiteTail(PAPERS[(i + 2) % 5]!), kiteTail(PAPERS[(i + 1) % 5]!)];
}).flat();

/** A thread one long and one thick, to be stretched between two points by `stretch`. */
export const threadPiece: Piece = {
  bones: 1,
  build(b) {
    rod(b, v(0, 0, 0), v(0, 1, 0), 1, 1, LINE, rigid(0), 5, -1.3);
  },
};

/** The moon, one across from its middle. */
const moonPiece: Piece = {
  bones: 1,
  build(b) {
    const skin = rigid(0);
    const centre = b.vertex(v(0, 0, 0), MOON, skin, -1.5);
    const ring = Array.from({ length: 40 }, (_, i) => {
      const a = (i / 40) * Math.PI * 2;
      return b.vertex(v(Math.cos(a), Math.sin(a), 0), MOON, skin, -1.5);
    });
    ring.forEach((a, i) => b.tri(centre, a, ring[(i + 1) % ring.length]!));
  },
};

const UP = new Vector3(0, 1, 0);
const span = new Vector3();

/** Lays a `threadPiece` from `from` to `to`, `thick` from its middle. */
export function stretch(bone: Bone, from: Vector3, to: Vector3, thick: number): void {
  span.subVectors(to, from);
  const long = span.length();
  if (thick <= 0 || long < 0.02) {
    hidePart(bone);
    return;
  }
  bone.position.copy(from);
  bone.quaternion.setFromUnitVectors(UP, span.divideScalar(long));
  bone.scale.set(thick, long, thick);
}

const SECTORS = 12;
/** On the coping of the ring wall. */
const RAIL_AT = 17.35;
const COPING = 0.9;

/** A twelfth of the quay's railing round the middle of the court, standing on the wall. */
const railPiece = (n: number): Piece => ({
  bones: 1,
  build(b) {
    const skin = rigid(0);
    const at = (s: number, up: number): Vector3 => {
      const a = ((n + s) / SECTORS) * Math.PI * 2;
      return v(Math.cos(a) * RAIL_AT, up, Math.sin(a) * RAIL_AT);
    };
    for (let i = 0; i < 6; i++) {
      rod(b, at(i / 6, 0), at(i / 6, 0.62), 0.07, 0.055, WOOD, skin, 5);
      ellipsoid(b, at(i / 6, 0.68), 0.085, 0.085, 0.085, i % 3 ? WOOD_PALE : PAPERS[2], skin, 6, 4, i % 3 ? 0 : -1);
    }
    for (let i = 0; i < 6; i++) {
      rod(b, at(i / 6, 0.54), at((i + 1) / 6, 0.54), 0.045, 0.045, WOOD_PALE, skin, 4);
      rod(b, at(i / 6, 0.28), at((i + 1) / 6, 0.28), 0.03, 0.03, WOOD, skin, 4);
    }
  },
});

/**
 * A drum tower: three leaning legs, barrels stacked crookedly, each with its skin to the court, a flat stage on top with
 * one great drum on its side, and strings of paper lamps down to the wall. Its own +Z looks to the middle of the court.
 */
const towerPiece: Piece = {
  bones: 1,
  build(b) {
    const skin = rigid(0);
    for (const [x, z] of [[-1.9, 0.9], [1.7, 1.1], [0.2, -1.8]] as const) rod(b, v(x, -0.2, z), v(x * 0.45, 4.2, z * 0.45), 0.17, 0.12, WOOD_DARK, skin, 6);
    rod(b, v(-1.6, 0.7, 0.8), v(0.8, 3.6, 0.5), 0.07, 0.07, WOOD, skin, 5);
    rod(b, v(1.45, 0.7, 0.95), v(-0.85, 3.6, 0.4), 0.07, 0.07, WOOD, skin, 5);
    const barrels = [[0, 4.1, 1.45, 1.9, 0.08], [0.35, 5.95, 1.2, 1.7, -0.12], [-0.15, 7.6, 1.02, 1.6, 0.14], [0.3, 9.15, 0.86, 1.4, -0.06]] as const;
    for (const [x, y, r, h, lean] of barrels) {
      const low = v(x, y, 0);
      const high = v(x + Math.sin(lean) * h, y + Math.cos(lean) * h, 0);
      const middle = low.clone().lerp(high, 0.5);
      rod(b, low, middle, r * 0.9, r * 1.08, WOOD, skin, 10);
      rod(b, middle, high, r * 1.08, r * 0.88, WOOD_PALE, skin, 10);
      for (const t of [0.04, 0.96]) {
        const p = low.clone().lerp(high, t);
        rod(b, p, p.clone().add(v(Math.sin(lean) * 0.12, Math.cos(lean) * 0.12, 0)), r * 1.02, r * 1.02, WOOD_DARK, skin, 10);
      }
      // A lit window in the side toward the court.
      ellipsoid(b, v(middle.x, middle.y, r * 1.05), r * 0.3, r * 0.3, 0.06, PAPERS[2], skin, 8, 4, -1.2);
    }
    rod(b, v(0.2, 10.5, 0), v(0.2, 10.7, 0), 1.5, 1.5, WOOD_DARK, skin, 12);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const foot = v(0.2 + Math.cos(a) * 1.4, 10.7, Math.sin(a) * 1.4);
      rod(b, foot, foot.clone().add(v(0, 0.55, 0)), 0.05, 0.05, WOOD, skin, 4);
    }
    rod(b, v(-0.4, 11.55, 0), v(0.95, 11.65, 0), 0.72, 0.72, 0xb4452c, skin, 12, -0.3);
    for (const x of [-0.42, 0.97]) ellipsoid(b, v(x, x < 0 ? 11.55 : 11.65, 0), 0.05, 0.66, 0.66, NOTCH, skin, 12, 6, -0.35);
    // Lamps on sagging strings.
    for (const [x, y, z, top] of [[-9.5, 1.5, 2.6, 10.4], [9.5, 1.5, 2.6, 9.2], [-5, 1.2, 3, 6], [5.5, 1.2, 3, 7.6]] as const) {
      const from = v(0.2, top, 0.9);
      const to = v(x, y, z);
      const at = (t: number): Vector3 => from.clone().lerp(to, t).add(v(0, -Math.sin(Math.PI * t) * 1.3, 0));
      for (let i = 0; i < 6; i++) rod(b, at(i / 6), at((i + 1) / 6), 0.018, 0.018, WOOD_DARK, skin, 3);
      for (let i = 1; i < 8; i++) {
        const p = at(i / 8);
        p.y -= 0.24;
        ellipsoid(b, p, 0.19, 0.24, 0.19, i % 2 ? PAPERS[2] : PAPERS[1], skin, 6, 4, -1.3);
      }
    }
  },
};

/** Where the tower stands: radians from forward toward Quill's right, its distance from the middle of the court, the least from them. */
const TOWER = { way: -0.5, ring: 21, least: 17 } as const;

const NET = 10;
const THREAD = 0.012;
/** A net line's ends and its knee, as [forward, right, up]. */
const NET_LINES = Array.from({ length: NET }, (_, i) => {
  const a = (i / NET) * Math.PI * 2 + 0.25;
  const low: Local = [D + Math.cos(a + 2.4) * 2.3, Math.sin(a + 2.4) * 2.3, 0];
  const mid: Local = [D + Math.cos(a) * 3, Math.sin(a) * 3, 7];
  const top: Local = [mid[0] * 2 - low[0], mid[1] * 2 - low[1], 14];
  const knee: Local = [lerp(low[0], mid[0], 0.34), lerp(low[1], mid[1], 0.34), 2.4];
  return { low, top, knee };
});

export interface Sky extends Scenery {
  triangles: number;
  draws: number;
  bones: number;
}

export function quillScenery(): Sky {
  const meshes = [
    createParts(kitePieces(0), null),
    createParts(kitePieces(PER_MESH), null),
    createParts([
      ...Array.from({ length: SECTORS }, (_, n) => railPiece(n)), towerPiece, moonPiece,
      ...Array.from({ length: NET * 2 + 2 }, () => threadPiece),
    ], null),
  ] as const;
  const root = meshes[0].root;
  root.add(meshes[1].root, meshes[2].root);

  let next = 0;
  const take = (n: number): readonly Bone[] => meshes[2].bones.slice(next, (next += n));
  const rails = take(SECTORS);
  const tower = take(1)[0]!;
  const moon = take(1)[0]!;
  const net = take(NET * 2);
  const wrists = take(2);

  const shot: ShotSample = { eye: [0, 0, 0], look: [0, 0, 0], fov: 0, roll: 0 };
  const who: Placement = { f: 0, r: 0, u: 0, yaw: 0 };
  const quill: Placement = { f: 0, r: 0, u: 0, yaw: 0 };
  const then: Placement = { f: 0, r: 0, u: 0, yaw: 0 };
  const eye = new Vector3();
  const spot = new Vector3();
  const before = new Vector3();
  const foe = new Vector3();
  const hero = new Vector3();
  const a = new Vector3();
  const c = new Vector3();
  const up = new Vector3();
  const side = new Vector3();
  const front = new Vector3();
  const hang = new Vector3();
  const basis = new Matrix4();

  /** Forward, right and up into the scenery's own space. */
  const at = (out: Vector3, f: number, r: number, u: number): Vector3 => out.set(-r, u, f);

  /** Turns a bone so that its +Y lies along `along` and its face, as far as that lets it, to the camera. */
  function face(bone: Bone, along: Vector3): void {
    up.copy(along).normalize();
    front.subVectors(eye, bone.position).normalize();
    front.addScaledVector(up, -front.dot(up));
    if (front.lengthSq() < 1e-4) front.set(1, 0, 0).addScaledVector(up, -up.x);
    front.normalize();
    side.crossVectors(up, front);
    bone.quaternion.setFromRotationMatrix(basis.makeBasis(side, up, front));
  }

  /** Where a kite stands against the sky before and after it is used. */
  const restingSpot = (i: number): Local => (i < STAIR.length ? STAIR[i]! : SKY[i]!);

  /**
   * Where kite `i` is at `tick`, into `out`, and its size. `dive` is 1 while it falls on the foe, `flat` 1 while it lies
   * under Quill's feet.
   */
  const pose = { size: 0, dive: 0, flat: 0 };
  function kiteAt(i: number, tick: number, out: Vector3): void {
    const own = restingSpot(i);
    // A step of the stair waits higher up and swoops down to its place shortly before the spring.
    const waits = i < STAIR.length - 1 ? 3 * (1 - smoothstep(clamp01((tick - (SPRINGS[i]! - 26)) / 20))) : 0;
    const start = i < 3 ? 52 + i * 3 : i < 15 ? 63 + i * 0.7 : 72 + i * 0.5;
    const rise = easeOutCubic(clamp01((tick - start) / 20));
    pose.size = tick < start ? 0 : lerp(0.4, i < STAIR.length ? 1.6 : 1.5, rise);
    pose.dive = 0;
    pose.flat = 0;
    // Up from behind the roofs, from far outside.
    const out0 = Math.hypot(own[0] - D, own[1]) || 1;
    const far = 27 / out0;
    at(out, lerp(D + (own[0] - D) * far, own[0], rise), lerp(own[1] * far, own[1], rise), lerp(-1.5, own[2] - 0.08 + waits, rise));
    const bob = Math.sin(tick * 0.07 + i * 2.1) * 0.12;
    out.y += bob;

    if (i < STAIR.length) {
      pose.flat = smoothstep(clamp01((tick - (SPRINGS[i]! - 14)) / 10));
      out.y -= bob * pose.flat;
    }
    if (i < STRIKES.length) {
      const sprung = SPRINGS[i]!;
      const struck = STRIKES[i]!;
      if (tick > sprung) {
        const [f, r] = SIDES[i]!;
        const middle = HANG + 0.95 + ((i % 3) - 1) * 0.3;
        const dip = clamp01((tick - sprung) / 3);
        const dart = easeInCubic(clamp01((tick - sprung - 3) / (struck - sprung - 3)));
        const past = easeOutCubic(clamp01((tick - struck) / 7));
        const back = easeInOutCubic(clamp01((tick - struck - 6) / 30));
        out.y -= 0.4 * dip;
        out.lerp(at(a, D + f * 0.45, r * 0.45, middle), dart);
        out.lerp(at(a, D - f * 1.7, -r * 1.7, 0.7), past);
        out.lerp(at(a, ...SKY[i]!), back);
        pose.flat *= 1 - dip;
        pose.dive = clamp01(dip - back * 1.4);
      }
    } else if (i === STRIKES.length && tick > 306) pose.flat *= 1 - clamp01((tick - 306) / 8);

    // All turn after Quill and follow as one long tail.
    const follow = smoothstep(clamp01((tick - 313 - i * 0.35) / 22));
    if (follow > 0) {
      // A spot of its own, apart from `quill`: that one still says where they are now.
      placeAt(HANABI.attackerPath, Math.min(LAND, Math.max(312, tick - 4 - i * 0.6)), then);
      const sway = Math.sin(tick * 0.16 + i) * 0.3;
      at(a, then.f - 0.4 - ((i * 3) % 7) * 0.16, then.r - 0.7 - (i % 5) * 0.34 + sway, then.u + 0.5 + (i % 4) * 0.3 + i * 0.02);
      out.lerp(a, follow);
      pose.size *= lerp(1, 0.7, follow);
    }

    if (tick < LAND) return;
    const burst = BURSTS[i - STAIR.length];
    if (burst) {
      // Out to its own place in the sky, and there it goes off.
      out.lerp(at(a, ...burst.pos), easeOutCubic(clamp01((tick - LAND) / Math.max(1, burst.at - LAND))));
      if (tick >= burst.at) pose.size = 0;
      return;
    }
    const spread = SKY[i]!;
    const gone = LAND + 3 + (spread[2] - 4) * 2.8 + (i % 3);
    out.lerp(at(a, ...spread), easeOutCubic(clamp01((tick - LAND) / 30)));
    pose.size *= 1 - clamp01((tick - gone) / 3);
  }

  /** Pushes a kite aside that would stand between the camera and `body`, the middle of a fighter. */
  function clear(at: Vector3, size: number, body: Vector3): void {
    front.subVectors(body, eye);
    const far = front.length();
    front.divideScalar(far);
    side.subVectors(at, eye);
    const along = side.dot(front);
    if (along <= 0 || along > far + 0.6) return;
    side.addScaledVector(front, -along);
    const off = side.length();
    const room = (1.05 * along) / far + size * 0.5;
    if (off >= room) return;
    if (off < 0.05) side.crossVectors(front, up.set(0, 1, 0));
    at.addScaledVector(side.normalize(), room - off);
  }

  function kites(tick: number): void {
    placeAt(HANABI.victimPath, tick, who);
    at(foe, who.f, who.r, who.u + 0.9);
    placeAt(HANABI.attackerPath, tick, quill);
    at(hero, quill.f, quill.r, quill.u + 0.9);
    for (let i = 0; i < KITE_COUNT; i++) {
      const mesh = meshes[i < PER_MESH ? 0 : 1];
      const n = (i % PER_MESH) * 3;
      const body = mesh.bones[n]!;
      const first = mesh.bones[n + 1]!;
      const second = mesh.bones[n + 2]!;
      kiteAt(i, tick - 2, before);
      kiteAt(i, tick, spot);
      const { size, dive, flat } = pose;
      if (size <= 0.02) {
        hidePart(body);
        hidePart(first);
        hidePart(second);
        continue;
      }
      if (flat < 0.5 && dive < 0.5) {
        clear(spot, size, foe);
        clear(spot, size, hero);
      }
      // Nothing of them comes near the camera.
      c.subVectors(spot, eye);
      const near = 3.4 + size * 0.8;
      const away = c.length();
      if (away < near) spot.addScaledVector(c, (near - away) / Math.max(0.1, away));
      body.position.copy(spot);
      body.scale.setScalar(size);
      // Upright, swaying; nose first when it dives; on its back under a foot.
      hang.set(Math.sin(tick * 0.045 + i * 1.7) * 0.22, 1, 0);
      if (dive > 0) {
        c.subVectors(spot, before);
        if (c.lengthSq() > 0.01) hang.lerp(c.normalize(), dive).normalize();
      }
      if (flat > 0) hang.lerp(c.set(0, 0.06, 1), flat).normalize();
      face(body, hang);
      // The tail hangs from the lower corner and trails after it.
      c.set(0, BOTTOM * size, 0).applyQuaternion(body.quaternion);
      a.copy(spot).add(c);
      c.subVectors(before, spot).multiplyScalar(1.6);
      for (let k = 0; k < 2; k++) {
        const bone = k ? second : first;
        const wave = Math.sin(tick * 0.19 + i * 2.3 - k * 1.6) * (0.35 + k * 0.2);
        hang.set(c.x + wave, c.y - 0.9, c.z + wave * 0.4).normalize();
        bone.position.copy(a);
        bone.scale.setScalar(size);
        a.addScaledVector(hang, TAIL * size);
        face(bone, hang.negate());
      }
    }
  }

  /** The net: lines come down like rain that stays, cross, tighten, hang slack, pull once more and part. */
  function lines(tick: number): void {
    const tight = easeInOutCubic(clamp01((tick - 104) / 14));
    const slack = smoothstep(clamp01((tick - 262) / 8)) * (1 - smoothstep(clamp01((tick - 336) / 10)));
    const thick = THREAD * (1 - clamp01((tick - LAND) / 7));
    for (let i = 0; i < NET; i++) {
      const line = NET_LINES[i]!;
      const upper = net[i * 2]!;
      const lower = net[i * 2 + 1]!;
      const fallen = easeInCubic(clamp01((tick - 90 - i * 1.5) / 9));
      if (fallen <= 0 || thick <= 0) {
        hidePart(upper);
        hidePart(lower);
        continue;
      }
      // Its knee, from the straight line to close round the foe, and down and out when it hangs slack.
      const [f, r, u] = line.knee;
      const round = Math.hypot(f - D, r) || 1;
      const to = lerp(round, 0.8, tight) + slack * 0.7;
      at(a, lerp(line.low[0], line.top[0], u / 14), lerp(line.low[1], line.top[1], u / 14), u);
      at(c, D + ((f - D) / round) * to, (r / round) * to, u - slack * 1.5);
      a.lerp(c, tight);
      at(spot, ...line.top);
      at(before, ...line.low);
      const share = spot.distanceTo(a) / (spot.distanceTo(a) + a.distanceTo(before));
      if (fallen < share) {
        c.copy(spot).lerp(a, fallen / share);
        stretch(upper, spot, c, thick);
        hidePart(lower);
      } else {
        stretch(upper, spot, a, thick);
        c.copy(a).lerp(before, (fallen - share) / (1 - share));
        stretch(lower, a, c, thick);
      }
    }
    // Two more take the foe by the wrists.
    placeAt(HANABI.victimPath, tick, who);
    const reach = easeOutCubic(clamp01((tick - 96) / 10));
    for (let k = 0; k < 2; k++) {
      const bone = wrists[k]!;
      if (reach <= 0 || thick <= 0) {
        hidePart(bone);
        continue;
      }
      const s = k * 2 - 1;
      // To the foe's left and right, which turn with them.
      at(a, D, -s * 1.3, 13);
      at(c, who.f + Math.sin(who.yaw) * s * 0.56, who.r + Math.cos(who.yaw) * s * 0.56, who.u + 1.22);
      c.lerp(a, 1 - reach);
      stretch(bone, a, c, thick * 1.2);
    }
  }

  /** From Quill's place and way, how far along `way` the circle of `radius` round the court is. */
  function toRing(way: number, radius: number): number {
    const yaw = root.rotation.y;
    const x = -Math.sin(way);
    const z = Math.cos(way);
    const dx = x * Math.cos(yaw) + z * Math.sin(yaw);
    const dz = -x * Math.sin(yaw) + z * Math.cos(yaw);
    const { position: p } = root;
    const inward = p.x * dx + p.z * dz;
    return -inward + Math.sqrt(Math.max(0, inward * inward - p.x * p.x - p.z * p.z + radius * radius));
  }

  function town(tick: number): void {
    const grown = easeOutCubic(clamp01((tick - 52) / 24));
    const left = 1 - easeInCubic(clamp01((tick - 396) / 16));
    const here = grown * left;
    // The railing is round the court, wherever Quill stands in it.
    const yaw = root.rotation.y;
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const ox = -(root.position.x * cos - root.position.z * sin);
    const oz = -(root.position.x * sin + root.position.z * cos);
    let n0 = 0;
    while (n0 < HANABI.shots.length - 1 && tick >= HANABI.shots[n0]!.to) n0++;
    const span = HANABI.shots[n0]!;
    for (let n = 0; n < SECTORS; n++) {
      const bone = rails[n]!;
      if (here <= 0) {
        hidePart(bone);
        continue;
      }
      // A stretch that would stand before the camera of this shot is left out for all of it.
      let near = false;
      for (let e = 0; e < 2; e++) {
        const from = e ? span.eyeEnd ?? span.eye : span.eye;
        const x = -from[1] - ox;
        const z = from[0] - oz;
        for (let s = 0; s <= 4; s++) {
          const angle = ((n + s / 4) / SECTORS) * Math.PI * 2 - yaw;
          if (Math.hypot(Math.cos(angle) * RAIL_AT - x, Math.sin(angle) * RAIL_AT - z) < 5.5) near = true;
        }
      }
      if (near) {
        hidePart(bone);
        continue;
      }
      bone.position.set(ox, COPING, oz);
      bone.rotation.set(0, -yaw, 0);
      bone.scale.set(1, here, 1);
    }
    const reach = Math.max(TOWER.least, toRing(TOWER.way, TOWER.ring));
    const x = -Math.sin(TOWER.way) * reach;
    const z = Math.cos(TOWER.way) * reach;
    // It looks to the middle of the court, and rises out of the town behind the wall.
    setPart(tower, x, -(1 - here) * 3, z, here, Math.atan2(ox - x, oz - z));
  }

  // Behind the top of the stair as the far camera sees it.
  const [mf, mr, mu] = STAIR[STAIR.length - 1]!;
  const seen = HANABI.shots.find((one) => one.from === SPRINGS[SPRINGS.length - 1])!;
  const behind = new Vector3(-(mr - seen.eye[1]), mu + 0.9 - seen.eye[2], mf - seen.eye[0]).normalize();

  function moonlight(tick: number): void {
    if (tick < SPRINGS[10] || tick >= 312) {
      hidePart(moon);
      return;
    }
    moon.position.set(-mr, mu + 0.9, mf).addScaledVector(behind, 11);
    moon.scale.setScalar(2.5);
    moon.quaternion.setFromUnitVectors(front.set(0, 0, 1), side.copy(behind).negate());
  }

  return {
    root,
    triangles: meshes[0].triangles + meshes[1].triangles + meshes[2].triangles,
    draws: meshes[0].draws + meshes[1].draws + meshes[2].draws,
    bones: Math.max(...meshes.map((m) => m.bones.length)),
    update(tick) {
      shotAt(HANABI.shots, tick, shot);
      at(eye, ...shot.eye);
      town(tick);
      kites(tick);
      lines(tick);
      moonlight(tick);
    },
    reset() {
      for (const mesh of meshes) for (const bone of mesh.bones) hidePart(bone);
    },
    dispose() {
      meshes[2].dispose();
      meshes[1].dispose();
      meshes[0].dispose();
    },
  };
}
