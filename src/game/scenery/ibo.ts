/** The orchard of Minori: old trees that shoot up, walk in and shut, the root that carries the foe, and apples. */
import { Quaternion, Vector3 } from 'three';
import { IBO_COLOURS as C } from '../../characters/ibo/colours';
import { rigid, type MeshBuilder } from '../../characters/meshBuilder';
import { ellipsoid, loft, rod, v, type Ring } from '../../characters/shapes';
import { clamp01, easeInCubic, easeInOutCubic, easeOutBack, easeOutCubic, lerp, smoothstep } from '../../core/math';
import { HARVEST, STRUCK } from '../director/ibo';
import { placeAt, type Placement } from '../director/sample';
import type { Scenery } from '../director/types';
import { createParts, hidePart, setPart, setRing, tube, type Piece } from './kit';

const D = 6;
const UP = new Vector3(0, 1, 0);
const INK = 0x1e1519;

/**
 * Those beyond the wall: the way from him, radians from forward toward his right, how far out from the middle of the
 * court they stand, the least they are from him, size and turn. Nearest first, which is the order they come in.
 */
export const FAR = [
  { way: 3.12, ring: 17.6, least: 11, scale: 1.8, turn: 0.9 },
  { way: -2.72, ring: 18.2, least: 13, scale: 2, turn: 5.1 },
  { way: 2.68, ring: 18.8, least: 15, scale: 1.9, turn: 3.6 },
  { way: -2.05, ring: 19.6, least: 17, scale: 2.2, turn: 2.2 },
  { way: 2, ring: 20.4, least: 19, scale: 2.3, turn: 0.2 },
] as const;
/** When each of the struck breaks the grass, in the order they stand in `STRUCK`: the biggest first. */
const SPROUT = [71, 80, 89, 62] as const;
/** Where round the foe each of the struck goes to close it in, and the bare trunks that fill the gaps. Degrees. */
// The four with crowns stand on the far side from where the burst is seen; only bare trunks fall toward it.
const SLOTS = [-112.5, -22.5, -67.5, -157.5] as const;
const POSTS = [22.5, 67.5, 112.5, 157.5] as const;
/** How wide the ring of trunks is while it waits, and shut. */
const RING = 2;
const SHUT = 0.45;
const CROWN_UP = 3.15;

const MAIN = 21;
const WRAP = 8;
const STEM = MAIN - WRAP;
const THIN = 2;
const THIN_RINGS = 7;
const HAIL = 18;
/** Metres. */
const APPLE = 0.14;

const trunkPiece = (post: boolean): Piece => ({
  bones: 1,
  build(b) {
    const skin = rigid(0);
    const ring = (x: number, y: number, z: number, r: number, color: number): Ring => ({ p: v(x, y, z), rx: r, rz: r, color, skin });
    const top = post ? 2.5 : 2.3;
    loft(b, [
      ring(0, -0.2, 0, 0.66, C.barkDeep), ring(0.02, 0.22, 0, 0.45, C.bark), ring(0.17, 0.85, 0.05, 0.36, C.bark),
      ring(0.02, 1.6, -0.04, 0.32, C.bark), ring(-0.08, top, 0, post ? 0.2 : 0.38, C.bark),
    ], { segments: 12, capStart: true, capEnd: true, spacing: 0.3 });
    // Ridges that wind up it: what makes it old.
    for (let i = 0; i < 4; i++) {
      const at = (y: number, turn: number, out: number) => v(Math.cos(i * 1.57 + turn) * out, y, Math.sin(i * 1.57 + turn) * out);
      loft(b, [
        ring(at(0.02, 0, 0.6).x, 0.02, at(0.02, 0, 0.6).z, 0.1, C.barkLight),
        ring(at(0.75, 0.7, 0.36).x + 0.12, 0.75, at(0.75, 0.7, 0.36).z, 0.075, i % 2 ? C.barkLight : C.barkDeep),
        ring(at(1.45, 1.5, 0.3).x + 0.02, 1.45, at(1.45, 1.5, 0.3).z, 0.07, C.barkDeep),
        ring(at(top, 2.3, 0.3).x - 0.08, top - 0.05, at(top, 2.3, 0.3).z, 0.04, C.barkLight),
      ], { segments: 5, capEnd: true, spacing: 0.4 });
    }
    // Roots that hold on to the ground.
    for (let i = 0; i < 4; i++) {
      const a = i * 1.62 + 0.5;
      rod(b, v(Math.cos(a) * 0.3, 0.35, Math.sin(a) * 0.3), v(Math.cos(a) * 1.05, -0.04, Math.sin(a) * 1.05), 0.17, 0.05, C.bark, skin, 6);
    }
    if (post) return;
    for (const [x, z] of [[-0.95, 0.15], [0.8, -0.4], [0.15, 0.85]] as const) {
      rod(b, v(-0.07, 2.05, 0), v(x, 3.0, z), 0.24, 0.09, C.bark, skin, 8);
    }
  },
});

/** One flat round crown of clumps in two greens, with apples all round its underside. */
const crownPiece: Piece = {
  bones: 1,
  build(b: MeshBuilder) {
    const skin = rigid(0);
    for (const [x, y, z, r, color] of [
      [0, 0.05, 0, 1.45, C.leaf], [1.05, -0.12, 0.3, 1.0, C.tuft], [-1.0, -0.05, 0.4, 1.05, C.leaf],
      [-0.2, -0.12, -1.0, 1.0, C.tuft], [0.15, 0.5, 0.15, 1.0, C.leafLight], [0.35, -0.1, 1.0, 0.85, C.leaf],
    ] as const) ellipsoid(b, v(x, y, z), r, r * 0.6, r, color, skin, 9, 6);
    for (let i = 0; i < 13; i++) {
      const a = i * 2.39996;
      const low = i % 3;
      const out = 1.95 - low * 0.22;
      ellipsoid(b, v(Math.cos(a) * out, -0.28 - low * 0.17 + (i % 2) * 0.22, Math.sin(a) * out), 0.17, 0.16, 0.17, C.apple, skin, 7, 5);
    }
  },
};

/** An apple of radius 1, with its stalk and one leaf. */
const applePiece: Piece = {
  bones: 1,
  build(b) {
    const skin = rigid(0);
    ellipsoid(b, v(0, 0, 0), 1, 0.92, 1, C.apple, skin, 10, 7);
    rod(b, v(0, 0.8, 0), v(0.18, 1.45, 0), 0.11, 0.08, C.stem, skin, 5);
    ellipsoid(b, v(0.55, 1.2, 0), 0.5, 0.08, 0.28, C.leafLight, skin, 7, 4);
  },
};

const BARKS = [C.barkDeep, C.bark, C.bark, C.barkLight, C.bark, C.barkDeep, C.bark];

export interface Orchard extends Scenery {
  triangles: number;
  draws: number;
  bones: number;
}

export function iboScenery(): Orchard {
  const bark = createParts([
    ...STRUCK.map(() => trunkPiece(false)), ...FAR.map(() => trunkPiece(false)), ...POSTS.map(() => trunkPiece(true)),
    tube(MAIN, 9, BARKS, 0.55), ...Array.from({ length: THIN }, () => tube(THIN_RINGS, 6, BARKS, 0.5)),
  ], INK);
  const green = createParts([
    ...STRUCK.map(() => crownPiece), ...FAR.map(() => crownPiece), ...Array.from({ length: HAIL + 1 }, () => applePiece),
  ], null);

  let next = 0;
  const take = (n: number) => bark.bones.slice(next, (next += n));
  const trunks = take(STRUCK.length + FAR.length);
  const posts = take(POSTS.length);
  const main = take(MAIN);
  const thin = Array.from({ length: THIN }, () => take(THIN_RINGS));
  const crowns = green.bones.slice(0, STRUCK.length + FAR.length);
  const apples = green.bones.slice(crowns.length, crowns.length + HAIL);
  const rolling = green.bones[crowns.length + HAIL]!;

  const root = bark.root;
  root.add(green.root);

  const lean = new Quaternion();
  const axis = new Vector3();
  const top = new Vector3();
  const who: Placement = { f: 0, r: 0, u: 0, yaw: 0 };
  /** The rings of a root, rebuilt each frame. */
  const points = Array.from({ length: MAIN }, () => new Vector3());
  const along = new Vector3();

  /** From the way he is turned and where he stands, how far along `way` the circle of `radius` round the court is. */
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

  /**
   * One tree: its trunk at (f, r), leaned by `angle` toward (tf, tr), grown so far in trunk and crown, and sunk.
   * `scale` is its size once grown.
   */
  function tree(k: number, f: number, r: number, scale: number, turn: number, tf: number, tr: number, angle: number,
    grown: number, bloom: number, sunk: number): void {
    const trunk = trunks[k]!;
    const crown = crowns[k]!;
    if (grown <= 0 || sunk >= 1) {
      hidePart(trunk);
      hidePart(crown);
      return;
    }
    const size = scale * (1 - 0.35 * sunk);
    const high = easeOutBack(grown);
    trunk.position.set(-r, -sunk * scale * 4.6, f);
    trunk.scale.set(size * clamp01(0.35 + grown), size * high, size * clamp01(0.35 + grown));
    const toward = Math.hypot(tr - r, tf - f);
    if (toward > 1e-3) axis.set((tf - f) / toward, 0, (tr - r) / toward);
    else axis.set(1, 0, 0);
    lean.setFromAxisAngle(axis, angle);
    trunk.quaternion.setFromAxisAngle(UP, turn).premultiply(lean);
    if (bloom <= 0) {
      hidePart(crown);
      return;
    }
    top.set(-0.08, CROWN_UP, 0).multiply(trunk.scale).applyQuaternion(trunk.quaternion).add(trunk.position);
    crown.position.copy(top);
    crown.quaternion.copy(trunk.quaternion);
    // Leaves go before the wood does.
    crown.scale.setScalar(size * easeOutBack(bloom) * (1 - 0.7 * sunk));
  }

  /** How a struck trunk quivers after its blow, radians. */
  const quiver = (tick: number, k: number): number => {
    const since = tick - (174 + k * 40);
    return since < 0 || since > 26 ? 0 : Math.sin(since * 0.95) * 0.13 * (1 - since / 26) ** 2;
  };

  /** The walk in to the foe, and the burst outward: the ring's radius and how far the trunks lean toward its middle. */
  const ringRadius = (tick: number): number => (tick < 354 ? RING
    : tick < 362 ? lerp(RING, SHUT, easeInCubic(clamp01((tick - 354) / 6)))
      : lerp(SHUT, 2.7, easeOutCubic(clamp01((tick - 362) / 10))));
  /** Burst, they fall outward like petals: the bare ones, which are on the near side, flat to the ground. */
  const ringLean = (tick: number, flat: number): number => (tick < 362 ? lerp(0.1, 0.24, clamp01((tick - 350) / 10))
    : lerp(0.24, -flat, easeOutCubic(clamp01((tick - 362) / 9))));

  function orchard(tick: number): void {
    const gone = easeInCubic(clamp01((tick - 370) / 18));
    const walked = easeInOutCubic(clamp01((tick - 300) / 44));
    const R = ringRadius(tick);
    for (let k = 0; k < STRUCK.length; k++) {
      const t = STRUCK[k]!;
      const a = (SLOTS[k]! * Math.PI) / 180;
      const f = lerp(t.f, D + Math.cos(a) * R, walked);
      const r = lerp(t.r, Math.sin(a) * R, walked);
      const grown = clamp01((tick - SPROUT[k]!) / 16);
      // A blow drives the crown back from where the foe came; walking and shut, they bend over the middle.
      const angle = walked * ringLean(tick, 0.55) + quiver(tick, k);
      tree(k, f, r, t.scale, t.turn, D, 0, angle, grown, clamp01((tick - SPROUT[k]! - 9) / 14), gone);
    }
    for (let k = 0; k < FAR.length; k++) {
      const t = FAR[k]!;
      const far = Math.max(t.least, toRing(t.way, t.ring));
      const bow = 0.17 * easeInOutCubic(clamp01((tick - 302 - k * 4) / 40)) * (1 - clamp01((tick - 362) / 12));
      tree(STRUCK.length + k, Math.cos(t.way) * far, Math.sin(t.way) * far, t.scale, t.turn, D, 0, bow,
        clamp01((tick - 54 - k * 8) / 18), clamp01((tick - 62 - k * 8) / 16), easeInCubic(clamp01((tick - 388) / 20)));
    }
    for (let k = 0; k < POSTS.length; k++) {
      const bone = posts[k]!;
      const grown = clamp01((tick - 308 - k * 7) / 18);
      if (grown <= 0 || gone >= 1) {
        hidePart(bone);
        continue;
      }
      const a = (POSTS[k]! * Math.PI) / 180;
      const x = -Math.sin(a) * R;
      const z = D + Math.cos(a) * R;
      axis.set(Math.cos(a), 0, Math.sin(a));
      lean.setFromAxisAngle(axis, ringLean(tick, 1.5));
      bone.quaternion.setFromAxisAngle(UP, k * 2.3).premultiply(lean);
      bone.position.set(x, -gone * 4, z);
      bone.scale.set(1, easeOutBack(grown) * 1.15, 1);
    }
  }

  /** Writes a point given as forward, right and up into the scenery's own space. */
  const at = (out: Vector3, f: number, r: number, u: number): Vector3 => out.set(-r, u, f);
  const snake = new Vector3();

  /** Over the grass to the foe's legs and round them: `g` how far it has come, `w` how far it has wound. */
  function creeping(k: number, g: number, w: number, out: Vector3): void {
    if (k < STEM) {
      const s = (k / (STEM - 1)) * g;
      const f = lerp(0.7, D - 0.42, s);
      at(out, f, Math.sin(s * 9) * 0.32 * (1 - s), 0.05 + Math.abs(Math.sin(s * 7.5)) * 0.24 * (1 - s * 0.4));
      return;
    }
    const j = ((k - STEM + 1) / WRAP) * w;
    const a = Math.PI + j * Math.PI * 3;
    const f = lerp(0.7, D - 0.42, g);
    if (w <= 0) at(out, f, 0, 0.1);
    else at(out, D + Math.cos(a) * 0.34, Math.sin(a) * 0.34, 0.14 + j * 0.5);
  }

  /** From its hole, round and up from below to the foe's waist, and once and a quarter about it. */
  function carrying(k: number, out: Vector3): void {
    const f = who.f;
    const r = who.r;
    const u = who.u + 0.92;
    const baseF = 4.4;
    const baseR = 0.4;
    const d = Math.hypot(baseF - f, baseR - r) || 1;
    const tf = (baseF - f) / d;
    const tr = (baseR - r) / d;
    if (k < STEM) {
      const s = k / STEM;
      const a = (1 - s) ** 3;
      const m = 3 * s * (1 - s) ** 2;
      const n = 3 * s * s * (1 - s);
      const b = s ** 3;
      const low = Math.max(0.15, u - 1.1);
      at(out, a * baseF + m * baseF + n * (f + tf * 1.7) + b * (f + tf * 0.3),
        a * baseR + m * baseR + n * (r + tr * 1.7) + b * (r + tr * 0.3),
        a * -0.2 + m * Math.max(1.1, u * 0.8) + n * low + b * (u - 0.1));
      return;
    }
    const j = (k - STEM) / (WRAP - 1);
    const a = Math.atan2(tr, tf) + j * Math.PI * 2.5;
    at(out, f + Math.cos(a) * 0.3, r + Math.sin(a) * 0.3, u - 0.1 + j * 0.16);
  }

  function mainRoot(tick: number): void {
    if (tick < 110 || tick >= 346) {
      for (let k = 0; k < MAIN; k++) hidePart(main[k]!);
      return;
    }
    const g = easeOutCubic(clamp01((tick - 108) / 26));
    const w = clamp01((tick - 133) / 7);
    const lift = smoothstep(clamp01((tick - 141) / 9));
    const away = easeInCubic(clamp01((tick - 330) / 16));
    placeAt(HARVEST.victimPath, tick, who);
    for (let k = 0; k < MAIN; k++) {
      const p = points[k]!;
      creeping(k, g, w, p);
      if (lift > 0) {
        carrying(k, snake);
        p.lerp(snake, lift);
      }
      // Let go, it goes back into its hole.
      if (away > 0) p.lerp(at(snake, 4.4, 0.4, -0.5), away);
    }
    for (let k = 0; k < MAIN; k++) {
      along.subVectors(points[Math.min(MAIN - 1, k + 1)]!, points[Math.max(0, k - 1)]!);
      if (along.lengthSq() < 1e-8) along.copy(UP);
      along.normalize();
      const thick = k < STEM ? lerp(0.19, 0.09, (k / STEM) ** 0.7) : lerp(0.08, 0.035, (k - STEM) / (WRAP - 1));
      // Thin while it only creeps, as thick as a thigh once it lifts.
      setRing(main[k]!, points[k]!, along, thick * lerp(0.72, 1.1, lift) * (1 - 0.7 * away));
    }
  }

  /** Thin roots that run out from his fingers across the floor. */
  function fingers(tick: number): void {
    const g = easeOutCubic(clamp01((tick - 39) / 16));
    const sunk = clamp01((tick - 100) / 14);
    for (let n = 0; n < THIN; n++) {
      const side = n * 2 - 1;
      const bones = thin[n]!;
      for (let k = 0; k < THIN_RINGS; k++) {
        const s = k / (THIN_RINGS - 1);
        if (g <= 0 || sunk >= 1) {
          hidePart(bones[k]!);
          continue;
        }
        const reach = s * g * 2.8;
        const wiggle = Math.sin(s * 11 + n * 2) * 0.28 * Math.min(1, s * 2);
        at(points[k]!, 0.72 + reach * 0.8, side * 0.38 + side * reach * 0.55 + wiggle, 0.05 - sunk * 0.25);
      }
      if (g <= 0 || sunk >= 1) continue;
      for (let k = 0; k < THIN_RINGS; k++) {
        along.subVectors(points[Math.min(THIN_RINGS - 1, k + 1)]!, points[Math.max(0, k - 1)]!).normalize();
        setRing(bones[k]!, points[k]!, along, lerp(0.055, 0.012, k / (THIN_RINGS - 1)));
      }
    }
  }

  /** An apple let go of at `start` from (f, r, u): it falls, bounces twice and rolls a little on. */
  function drop(bone: (typeof apples)[number], i: number, tick: number, start: number, f: number, r: number, u: number): void {
    let t = (tick - start) / 60;
    if (t < 0) {
      hidePart(bone);
      return;
    }
    const g = 9.8;
    let y = u;
    let speed = 0;
    let fallen = Math.sqrt((2 * (u - APPLE)) / g);
    if (t < fallen) y = u - (g * t * t) / 2;
    else {
      speed = g * fallen * 0.42;
      let left = t - fallen;
      for (let hop = 0; hop < 2 && left > (2 * speed) / g; hop++) {
        left -= (2 * speed) / g;
        speed *= 0.42;
      }
      y = left < (2 * speed) / g ? APPLE + speed * left - (g * left * left) / 2 : APPLE;
    }
    fallen = Math.max(0, Math.min(t, 1.6) - fallen);
    const way = i * 2.39996;
    const sink = clamp01((tick - 382) / 12);
    setPart(bone, -(r + Math.sin(way) * fallen * 0.55), y - sink * 0.4, f + Math.cos(way) * fallen * 0.55, APPLE * (1 - sink), way, fallen * 5);
  }

  function windfalls(tick: number): void {
    for (let i = 0; i < HAIL; i++) {
      const a = i * 2.39996;
      if (tick >= 360) {
        // Down like hail all round the shut trunks.
        const out = 0.7 + ((i * 7) % HAIL) * 0.14;
        drop(apples[i]!, i, tick, 361 + (i % 7) * 2, D + Math.cos(a) * out, Math.sin(a) * out, 2 + (i % 5) * 0.32);
      } else if (i < 12) {
        // Three shaken out of each tree that is struck.
        const t = STRUCK[Math.floor(i / 3)]!;
        drop(apples[i]!, i, tick, 176 + Math.floor(i / 3) * 40 + (i % 3) * 5, t.f + Math.cos(a) * 1.2, t.r + Math.sin(a) * 1.2, 2.7 * t.scale);
      } else hidePart(apples[i]!);
    }
    // The last one: it has lain by him since the hail, and now rolls over to the foe's feet.
    if (tick < 370) {
      hidePart(rolling);
      return;
    }
    const s = easeOutCubic(clamp01((tick - 397) / 17));
    const f = lerp(1.7, 4.75, s);
    const r = lerp(1.5, 0.25, s) - Math.sin(Math.PI * s) * 0.2;
    // It goes with the orchard, small before the scenery is taken away.
    const size = APPLE * clamp01((tick - 370) / 10) * 1.1 * (1 - clamp01((tick - 411) / 8));
    if (size <= 0) hidePart(rolling);
    else setPart(rolling, -r, size * 0.92, f, size, 0.4, s * 21);
  }

  const update = (tick: number): void => {
    orchard(tick);
    mainRoot(tick);
    fingers(tick);
    windfalls(tick);
  };
  return {
    root,
    triangles: bark.triangles + green.triangles,
    draws: bark.draws + green.draws,
    bones: Math.max(bark.bones.length, green.bones.length),
    update,
    reset() {
      for (const bone of [...bark.bones, ...green.bones]) hidePart(bone);
    },
    dispose() {
      green.dispose();
      bark.dispose();
    },
  };
}
