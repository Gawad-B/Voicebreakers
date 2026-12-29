/**
 * The night of Akari: a round iron gallery high over the sea, the tower behind Marlo with its door ajar, a bell, a rope
 * and an oil can; the lamp that climbs it, its one turning beam, the fog the beam shows, and the dark between.
 */
import { BackSide, BufferAttribute, Group, Mesh, SphereGeometry, Color, Vector3, type Bone, type ShaderMaterial } from 'three';
import { MARLO_COLOURS as C } from '../../characters/marlo/colours';
import { rigid, type MeshBuilder } from '../../characters/meshBuilder';
import { ellipsoid, loft, rod, torus, v, type Ring } from '../../characters/shapes';
import { clamp01, easeInOutCubic, easeOutCubic, smoothstep } from '../../core/math';
import { beamYaw, DOWN, dimAt, HELD, LAMPLIGHT, LAMPLIGHT_SHOTS, LIFT, litAt, STAND, STOP, TOWER_F, TOWER_TOP, UP as RISEN } from '../director/marlo';
import { placeAt, shotAt, type Placement, type ShotSample } from '../director/sample';
import { VICTIM_AT as D } from '../director/build';
import type { Scenery } from '../director/types';
import { band, createLight, disc, halo, lightMaterial } from '../props/marlo';
import { createParts, hidePart, setPart, type Piece } from './kit';

const INK = 0x0b101c;
const PLATE = 0x3a3e49;
const PLATE_PALE = 0x4a4e57;
/** Of the floor: a shade beside the two above, which count as iron. Its hard highlight is as wide as a cart on something this flat. */
const MATT = [0x4b4f59, 0x3b3f4b] as const;
const SEA = 0x0a1626;
const STONE = 0xd8d0bc;
const BAND = 0x2a3a66;
const WOOD = 0x6d4a30;
const ROPE = 0xb89a66;
const SHADE = 0x05070e;
/** Warm light behind the door. */
const DOOR = 0xffc46a;
/** The gallery is round, about a point between the two of them. */
const CENTRE = 3;
const ROUND = 12;
const RAIL_HIGH = 1.05;
const TOWER_WIDE = 1.35;

const PALE = new Color(0xffe9a8);
const WHITE = new Color(0xfffdf0);
const FOG = new Color(0x7594bc);
const MOON = new Color(0xcfe2ff);

/** Iron plates with a gap between them, riveted at their corners, over a dark bed. */
const plates: Piece = {
  bones: 1,
  build(b) {
    const skin = rigid(0);
    const corner = (r: number, a: number, y: number, color: number): number => b.vertex(v(Math.sin(a) * r, y, Math.cos(a) * r), color, skin);
    const rings = [0, 2.2, 4.6, 7, 9.4, ROUND];
    const SECTORS = 18;
    for (let n = 0; n + 1 < rings.length; n++) {
      const inner = rings[n]!;
      const outer = rings[n + 1]!;
      for (let k = 0; k < SECTORS; k++) {
        const shift = (n % 2) * 0.5;
        const a0 = ((k + shift) / SECTORS) * Math.PI * 2;
        const a1 = ((k + 1 + shift) / SECTORS) * Math.PI * 2;
        const color = MATT[(n + k) % 2]!;
        const gap = 0.025;
        const g0 = gap / Math.max(0.5, inner);
        const g1 = gap / outer;
        const p = corner(inner + gap, a0 + g0, 0.014, color);
        const q = corner(outer - gap, a0 + g1, 0.014, color);
        const s = corner(outer - gap, a1 - g1, 0.014, color);
        const t = corner(inner + gap, a1 - g0, 0.014, color);
        b.quad(p, q, s, t);
        for (const [r, a] of [[outer - 0.14, a0 + 0.14 / outer], [outer - 0.14, a1 - 0.14 / outer]] as const) {
          ellipsoid(b, v(Math.sin(a) * r, 0.012, Math.cos(a) * r), 0.045, 0.022, 0.045, PLATE_PALE, skin, 5, 2);
        }
      }
    }
    const SIDES = 36;
    const middle = corner(0, 0, 0.007, SHADE);
    const edge = Array.from({ length: SIDES }, (_, i) => corner(ROUND, (i / SIDES) * Math.PI * 2, 0.007, SHADE));
    edge.forEach((p, i) => b.tri(middle, p, edge[(i + 1) % SIDES]!));
  },
};

/** The sea far under it: flat and dark, and nothing on it to be seen yet. */
const sea: Piece = {
  bones: 1,
  build(b) {
    const skin = rigid(0);
    const SIDES = 36;
    const ring = (r: number): number[] => Array.from({ length: SIDES }, (_, i) => {
      const a = (i / SIDES) * Math.PI * 2;
      return b.vertex(v(Math.sin(a) * r, 0.004, Math.cos(a) * r), SEA, skin);
    });
    const inner = ring(ROUND);
    const outer = ring(30);
    for (let i = 0; i < SIDES; i++) {
      const j = (i + 1) % SIDES;
      b.quad(inner[i]!, outer[i]!, outer[j]!, inner[j]!);
    }
  },
};

/** A railing all round, one of its bars bent out and down. */
const railing: Piece = {
  bones: 1,
  build(b) {
    const skin = rigid(0);
    const POSTS = 28;
    const at = (s: number, y: number, r = ROUND): Vector3 => {
      const a = (s / POSTS) * Math.PI * 2;
      return v(Math.sin(a) * r, y, Math.cos(a) * r);
    };
    for (let i = 0; i < POSTS; i++) {
      rod(b, at(i, 0), at(i, RAIL_HIGH), 0.05, 0.04, PLATE_PALE, skin, 5);
      ellipsoid(b, at(i, RAIL_HIGH + 0.03), 0.065, 0.065, 0.065, C.brassDeep, skin, 6, 4);
      // The bent one, out past the far side.
      if (i === 3) {
        const bend = at(i + 0.5, 0.72, ROUND + 0.35);
        rod(b, at(i, RAIL_HIGH), bend, 0.04, 0.04, PLATE_PALE, skin, 5);
        rod(b, bend, at(i + 1, RAIL_HIGH), 0.04, 0.04, PLATE_PALE, skin, 5);
      } else rod(b, at(i, RAIL_HIGH), at(i + 1, RAIL_HIGH), 0.04, 0.04, PLATE_PALE, skin, 5);
      rod(b, at(i, 0.55), at(i + 1, 0.55), 0.025, 0.025, PLATE, skin, 4);
    }
  },
};

/** A round post of rings about the upright through (x, z): [height, radius, colour]. */
function turned(b: MeshBuilder, x: number, z: number, profile: readonly (readonly [number, number, number])[], segments: number): void {
  const skin = rigid(0);
  const rings: Ring[] = profile.map(([y, r, color]) => ({ p: v(x, y, z), rx: r, rz: r, color, skin }));
  loft(b, rings, { segments, capStart: true, capEnd: true, spacing: 1 });
}

/** The tower, its door a crack open with warm light in it, and beside it the bell under its roof, a rope and a can. */
const tower: Piece = {
  bones: 1,
  build(b) {
    const skin = rigid(0);
    const top = TOWER_TOP - 0.75;
    turned(b, 0, 0, [[0, TOWER_WIDE * 1.12, PLATE], [0.3, TOWER_WIDE * 1.04, STONE], [2.6, TOWER_WIDE * 0.94, STONE], [2.62, TOWER_WIDE * 0.95, BAND],
      [3.15, TOWER_WIDE * 0.92, BAND], [3.17, TOWER_WIDE * 0.91, STONE], [top, TOWER_WIDE * 0.82, STONE]], 24);
    // The little gallery the lamp turns on.
    turned(b, 0, 0, [[top, TOWER_WIDE * 0.9, PLATE], [top + 0.08, TOWER_WIDE * 1.12, PLATE], [top + 0.18, TOWER_WIDE * 1.12, PLATE_PALE]], 20);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      rod(b, v(Math.sin(a) * 1.4, top + 0.18, Math.cos(a) * 1.4), v(Math.sin(a) * 1.4, top + 0.62, Math.cos(a) * 1.4), 0.025, 0.025, PLATE_PALE, skin, 4);
    }
    torus(b, v(0, top + 0.62, 0), v(1, 0, 0), v(0, 0, 1), 1.4, 0.03, C.brassDeep, skin, 28);
    turned(b, 0, 0, [[top + 0.18, 0.28, C.brassDeep], [TOWER_TOP - 0.3, 0.16, C.brass]], 10);
    // The door: a dark frame, the warm crack, and the leaf that stands ajar.
    const front = TOWER_WIDE * 1.0;
    const slab = (x: number, y: number, z: number, wide: number, high: number, color: number, glow: number): void => {
      const rings: Ring[] = [0, high].map((h) => ({ p: v(x, y + h, z), rx: wide / 2, rz: 0.05, color, skin, glow, power: 6 }));
      loft(b, rings, { segments: 8, capStart: true, capEnd: true, spacing: 1 });
    };
    slab(0, 0.05, front - 0.02, 1.0, 2.2, PLATE, 0);
    slab(0.22, 0.12, front + 0.03, 0.26, 2.0, DOOR, -1.4);
    slab(-0.14, 0.12, front + 0.05, 0.5, 2.0, WOOD, 0);
    ellipsoid(b, v(0.04, 1.1, front + 0.12), 0.045, 0.045, 0.045, C.brass, skin, 6, 4);
    for (const [y, x] of [[3.6, -0.5], [4.0, 0.55]] as const) ellipsoid(b, v(x, y, TOWER_WIDE * 0.88), 0.12, 0.18, 0.05, DOOR, skin, 8, 5, -1.1);
    // The bell, under a small roof, on its post.
    const bx = 2.3;
    const bz = 0.7;
    for (const s of [-0.32, 0.32]) rod(b, v(bx + s, 0, bz), v(bx + s, 1.75, bz), 0.055, 0.055, WOOD, skin, 6);
    for (const s of [-1, 1]) rod(b, v(bx + s * 0.55, 1.68, bz), v(bx, 2.1, bz), 0.075, 0.075, BAND, skin, 6);
    rod(b, v(bx - 0.34, 1.7, bz), v(bx + 0.34, 1.7, bz), 0.04, 0.04, WOOD, skin, 6);
    turned(b, bx, bz, [[1.16, 0.25, C.brass], [1.22, 0.2, C.brass], [1.45, 0.15, C.brass], [1.62, 0.09, C.brassDeep], [1.68, 0.04, C.brassDeep]], 14);
    ellipsoid(b, v(bx, 1.14, bz), 0.05, 0.05, 0.05, PLATE, skin, 6, 4);
    // A rope, coiled.
    for (let i = 0; i < 4; i++) torus(b, v(-2.25, 0.07 + i * 0.075, 0.95), v(1, 0, 0), v(0, 0, 1), 0.42 - i * 0.035, 0.045, ROPE, skin, 20);
    // An oil can with its long spout.
    turned(b, 1.55, 1.55, [[0, 0.17, C.brassDeep], [0.04, 0.2, C.brass], [0.34, 0.2, C.brass], [0.44, 0.07, C.brassDeep], [0.5, 0.05, C.brass]], 14);
    rod(b, v(1.68, 0.36, 1.55), v(2.05, 0.66, 1.55), 0.028, 0.014, C.brass, skin, 6);
    torus(b, v(1.36, 0.32, 1.55), v(1, 0, 0), v(0, 1, 0), 0.11, 0.02, C.brassDeep, skin, 12);
  },
};

/** The lamp as it is away from his back, its middle at its bone, looking along +Z. */
const lampCopy: Piece = {
  bones: 1,
  build(b) {
    const skin = rigid(0);
    const round = (profile: readonly (readonly [number, number, number])[], glow = 0): void => {
      const rings: Ring[] = profile.map(([z, r, color]) => ({ p: v(0, 0, z), rx: r, rz: r, color, skin, glow }));
      loft(b, rings, { segments: 20, side: v(1, 0, 0), capStart: true, capEnd: true, spacing: 1 });
    };
    round([[-0.26, 0.05, C.brassDeep], [-0.22, 0.17, C.brass], [-0.16, 0.21, C.brassDeep], [-0.08, 0.215, C.brass], [-0.06, 0.18, C.brassDeep]]);
    const glass: [number, number, number][] = [];
    for (let i = 0; i < 6; i++) {
      const z = -0.065 + i * 0.043;
      glass.push([z, 0.19, C.glass], [z + 0.015, 0.205, C.glassRib], [z + 0.03, 0.19, C.glass]);
    }
    glass.push([0.21, 0.17, C.glass], [0.25, 0.09, C.glassRib], [0.28, 0.02, C.glass]);
    round(glass);
    for (const z of [-0.07, 0.19]) torus(b, v(0, 0, z), v(1, 0, 0), v(0, 1, 0), 0.215, 0.016, C.brass, skin, 24);
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 6 + (i * Math.PI) / 3;
      rod(b, v(Math.cos(a) * 0.215, Math.sin(a) * 0.215, -0.07), v(Math.cos(a) * 0.215, Math.sin(a) * 0.215, 0.19), 0.01, 0.01, C.brass, skin, 6);
    }
    rod(b, v(0, 0.19, -0.12), v(0, 0.3, -0.12), 0.055, 0.03, C.brass, skin, 8);
    rod(b, v(0, 0.29, -0.05), v(0, 0.29, 0.15), 0.02, 0.02, C.strap, skin, 6);
    for (const z of [-0.05, 0.15]) rod(b, v(0, 0.2, z), v(0, 0.29, z), 0.015, 0.015, C.brass, skin, 6);
  },
};

/** One long and one thick: the iron arm it climbs on. */
const armBar: Piece = {
  bones: 1,
  build(b) {
    rod(b, v(0, 0, 0), v(0, 1, 0), 1, 1, C.iron, rigid(0), 6);
    ellipsoid(b, v(0, 1, 0), 1.7, 0.06, 1.7, C.brassDeep, rigid(0), 8, 4);
  },
};

/** A strip of shadow one wide and one long, from its bone toward +Z. */
const shadowStrip: Piece = {
  bones: 1,
  build(b) {
    const skin = rigid(0);
    const at = (x: number, z: number): number => b.vertex(v(x, 0, z), SHADE, skin);
    b.quad(at(-0.3, 0), at(-0.6, 1), at(0.6, 1), at(0.3, 0));
  },
};

const YUP = new Vector3(0, 1, 0);
/** Where the lamp sits on his back and where the raised hand holds it, in the scenery's own space (x his left). */
const BACK = new Vector3(-0.54, 1.68, -0.54);
const HAND = new Vector3(-0.38, 1.76, STAND - 0.1);
const TOP = new Vector3(0, TOWER_TOP, TOWER_F);
const MOUNT = new Vector3(0, TOWER_TOP - 0.5, TOWER_F);
const SHOULDER = new Vector3(-0.42, 1.25, -0.47);

/** When the blows of the beam land, which tear the fog. */
const TEARS = [142, 182, 222, 248, 253, 258, 360] as const;
/** Slow layers of fog about the gallery: where, how wide, and how fast each drifts. */
const BANKS: readonly (readonly [number, number, number, number, number])[] = [
  [-6, 1.2, 4, 3.4, 0.006], [5.5, 0.6, 9, 3, -0.008], [-4, 2.4, 11, 4.2, 0.005], [7, 2.8, 1, 3.8, -0.004], [-8, 3.4, -1, 4.5, 0.007],
  [2, 4.6, 12, 4, -0.005], [8, 1.4, -4, 3.2, 0.006], [-2, 0.5, -1.5, 2.2, 0.009],
];

/** The moon's line on the sea, in pieces: how high in the picture, how long to each side, how bright, and how far along. */
const MOONLIGHT: readonly (readonly [number, number, number, number])[] = [
  [2.15, 6.5, 0.85, 0], [1.75, 3.2, 0.5, 1.2], [1.42, 4.2, 0.3, -1.6], [1.12, 1.8, 0.22, 0.6],
];

export interface Gallery extends Scenery {
  triangles: number;
  draws: number;
  bones: number;
}

export function marloScenery(): Gallery {
  const parts = createParts([plates, sea, railing, tower, lampCopy, armBar, armBar, shadowStrip], INK);
  const [floor, water, rail, house, lamp, armLow, armHigh, shadow] = parts.bones as [Bone, Bone, Bone, Bone, Bone, Bone, Bone, Bone];

  const sphere = new SphereGeometry(40, 16, 10);
  sphere.setAttribute('color', new BufferAttribute(new Float32Array(sphere.getAttribute('position').count * 3).fill(1), 3));
  const veilPaint = lightMaterial('multiply', BackSide);
  // Over the whole picture, whatever is in it.
  veilPaint.depthTest = false;
  const veil = new Mesh(sphere, veilPaint);
  veil.position.set(0, 0, CENTRE);
  veil.frustumCulled = false;
  veil.renderOrder = 1;
  veil.visible = false;
  const tint = veilPaint.uniforms['uTint']!.value as Color;

  const light = createLight(2600, 'add', 2);
  const root = new Group();
  root.add(parts.root, veil, light.mesh);

  const shot: ShotSample = { eye: [0, 0, 0], look: [0, 0, 0], fov: 0, roll: 0 };
  const who: Placement = { f: 0, r: 0, u: 0, yaw: 0 };
  const eye = new Vector3();
  const lampAt = new Vector3();
  const foe = new Vector3();
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const d = new Vector3();
  const u = new Vector3();
  const w = new Vector3();
  const elbow = new Vector3();

  /** A soft round that always looks at the camera. */
  function puff(at: Vector3, r: number, colour: Color, strength: number): void {
    if (strength <= 0.003) return;
    d.subVectors(eye, at).normalize();
    u.crossVectors(YUP, d).normalize();
    w.crossVectors(d, u);
    disc(light, at, u, w, r, colour, strength, strength * 0.45, 18);
    // A second, wider and fainter, so that it has no edge.
    halo(light, at, u, w, r, r * 1.6, colour, strength * 0.45, 18);
  }

  /** A strip of light from `from` to `to` that shows its whole width to the camera. */
  function ray(from: Vector3, to: Vector3, wFrom: number, wTo: number, colour: Color, iFrom: number, iTo: number): void {
    c.addVectors(from, to).multiplyScalar(0.5);
    d.subVectors(eye, c);
    u.subVectors(to, from).cross(d).normalize();
    band(light, from, to, u, wFrom, wTo, colour, iFrom, iTo);
  }

  function stretch(bone: Bone, from: Vector3, to: Vector3, thick: number): void {
    d.subVectors(to, from);
    const long = d.length();
    bone.position.copy(from);
    bone.quaternion.setFromUnitVectors(YUP, d.divideScalar(long || 1));
    bone.scale.set(thick, long, thick);
  }

  /** A part that rises out of the floor from `from` over `ticks`, and sinks back as the night closes. */
  function rise(bone: Bone, tick: number, from: number, ticks: number, z: number, deep: number): void {
    const up = easeOutCubic(clamp01((tick - from) / ticks)) * (1 - smoothstep(clamp01((tick - 398) / 13)));
    if (up <= 0.001) hidePart(bone);
    else setPart(bone, 0, -deep * (1 - up), z, 1);
  }

  function gallery(tick: number): void {
    const open = easeOutCubic(clamp01((tick - 50) / 30)) * (1 - smoothstep(clamp01((tick - 399) / 12)));
    if (open <= 0.001) {
      hidePart(floor);
      hidePart(water);
    } else {
      setPart(floor, 0, 0, CENTRE, open);
      // The plates grow out from the middle; the sea is there only where they are not.
      setPart(water, 0, 0, CENTRE, open);
    }
    rise(rail, tick, 58, 30, CENTRE, RAIL_HIGH + 0.2);
    rise(house, tick, 52, 30, TOWER_F, TOWER_TOP + 1);
  }

  /** The lamp off his back: up the tower, round and round on it, and down into his hand. */
  function travels(tick: number): boolean {
    if (tick < LIFT || tick >= HELD) {
      hidePart(lamp);
      hidePart(armLow);
      hidePart(armHigh);
      return false;
    }
    const up = easeInOutCubic(clamp01((tick - LIFT) / (RISEN - LIFT)));
    const down = easeInOutCubic(clamp01((tick - DOWN) / (HELD - DOWN)));
    if (down > 0) {
      a.set(-0.6, TOWER_TOP + 1, 0);
      lampAt.copy(TOP).multiplyScalar((1 - down) ** 2).addScaledVector(a, 2 * down * (1 - down)).addScaledVector(HAND, down * down);
    } else {
      a.set(-2.2, TOWER_TOP + 0.6, -1.4);
      lampAt.copy(BACK).multiplyScalar((1 - up) ** 2).addScaledVector(a, 2 * up * (1 - up)).addScaledVector(TOP, up * up);
    }
    const yaw = down > 0 ? 0 : beamYaw(tick) * up;
    // It looks down at what it lights.
    const nod = down > 0 ? 0.35 * (1 - down) : 0.35 * up;
    setPart(lamp, lampAt.x, lampAt.y, lampAt.z, 1 + 0.7 * up * (1 - down), -yaw, nod);
    // A jointed arm from where it is hung, bowed out to one side.
    b.copy(SHOULDER).lerp(MOUNT, up);
    elbow.addVectors(b, lampAt).multiplyScalar(0.5);
    elbow.x -= 0.5 + 0.4 * Math.sin(Math.PI * up);
    elbow.y += 0.4;
    stretch(armLow, b, elbow, 0.035);
    stretch(armHigh, elbow, lampAt, 0.03);
    return true;
  }

  function beam(tick: number, there: boolean): void {
    if (!there) return;
    const yaw = beamYaw(tick);
    const on = clamp01((tick - 70) / 14) * (1 - clamp01((tick - DOWN) / 14));
    // The glass itself.
    d.set(-Math.sin(yaw), 0, Math.cos(yaw));
    a.copy(lampAt).addScaledVector(d, 0.45);
    b.subVectors(eye, a).normalize();
    const facing = Math.max(0, b.x * d.x + b.z * d.z);
    const bright = clamp01((tick - LIFT) / 30) * (tick >= DOWN ? 1 - 0.4 * clamp01((tick - DOWN) / 18) : 1);
    puff(a, 0.34 + 0.25 * facing, WHITE, (0.6 + 0.9 * facing * facing) * bright);
    puff(a, 1.1 + facing, PALE, 0.14 * bright);
    if (on <= 0) return;
    const far = D - TOWER_F;
    b.set(-Math.sin(yaw) * far, 0.9, TOWER_F + Math.cos(yaw) * far);
    c.copy(b);
    const tx = c.x;
    const tz = c.z;
    const past = tick >= STOP ? 1.12 : 1.5;
    // Coming from behind the camera it would lie over both of them like milk: then it is thinner too.
    elbow.set(-shot.look[1], 0, shot.look[0]).sub(a.set(eye.x, 0, eye.z)).normalize();
    const along = Math.max(0, elbow.x * -Math.sin(yaw) + elbow.z * Math.cos(yaw));
    // Nor is it seen from inside: the nearer its middle comes to the lens, the thinner.
    const aside = Math.abs(eye.x * Math.cos(yaw) + (eye.z - TOWER_F) * Math.sin(yaw));
    const ahead = (eye.z - TOWER_F) * Math.cos(yaw) - eye.x * Math.sin(yaw);
    const clear = ahead > 0 ? 0.25 + 0.75 * smoothstep(clamp01((aside - 0.8) / 2.4)) : 1;
    const soft = (tick >= STOP ? 0.6 : 1) * (1 - 0.65 * along * along) * clear;
    a.copy(lampAt).addScaledVector(d.set(-Math.sin(yaw), 0, Math.cos(yaw)), 0.3);
    const landing = foe.set(tx, 0.9, tz);
    // Stopped, it is thinner, so that he is not washed out as he walks under it.
    ray(a, landing, 0.22, 1.7, PALE, 0.36 * on * soft, 0.16 * on * soft);
    ray(a, landing, 0.08, 0.6, WHITE, 0.45 * on * soft, 0.12 * on * soft);
    b.set(lampAt.x + (tx - lampAt.x) * past, Math.max(0.2, lampAt.y + (0.9 - lampAt.y) * past), lampAt.z + (tz - lampAt.z) * past);
    ray(landing, b, 1.7, 2.3, PALE, 0.16 * on * clear, 0);
    // Where it falls on the iron.
    a.set(tx, 0.03, tz);
    u.set(1, 0, 0);
    w.set(0, 0, 1);
    const stopped = clamp01((tick - STOP + 4) / 8) * (1 - clamp01((tick - DOWN) / 14));
    disc(light, a, u, w, 1.9, PALE, (0.2 + 0.3 * stopped) * on, (0.12 + 0.3 * stopped) * on, 28);
    if (stopped > 0) halo(light, a, u, w, 1.9, 2.15, PALE, 0.42 * stopped, 28);
  }

  /** The fog behind the foe, so that their outline reads however dark it is; and the slow banks round about. */
  function fog(tick: number): void {
    const there = smoothstep(clamp01((tick - 56) / 36)) * (1 - smoothstep(clamp01((tick - 396) / 12)));
    if (there <= 0) return;
    placeAt(LAMPLIGHT.victimPath, tick, who);
    const x = -who.r;
    const z = who.f;
    d.set(x - eye.x, 0, z - eye.z).normalize();
    a.set(x + d.x * 3.4, who.u + 1.05, z + d.z * 3.4);
    const lit = litAt(tick);
    if (tick >= 360 && tick < 363) {
      // The blow: two black shapes on lit fog.
      puff(a, 3.6, FOG, 1.5);
      puff(a, 1.7, WHITE, 0.75);
    } else if (tick >= STOP && tick < DOWN) puff(a, 2.6, FOG, 0.05 * there);
    else if (tick < 363) puff(a, 2.7, FOG, (0.33 + 0.08 * lit) * there);

    // Before he is seen, he is a black shape against lit fog.
    if (tick >= STOP + 6 && tick < DOWN + 14) {
      const up = clamp01((tick - STOP - 6) / 12) * (1 - clamp01((tick - DOWN) / 14));
      placeAt(LAMPLIGHT.attackerPath, tick, who);
      d.set(-who.r - eye.x, 0, who.f - eye.z).normalize();
      a.set(-who.r + d.x * 0.9, 1.15, who.f + d.z * 0.9);
      puff(a, 1.05, PALE, 0.55 * up);
      puff(a, 1.9, FOG, 0.25 * up);
    }

    for (let i = 0; i < BANKS.length; i++) {
      const [bx, by, bz, r, drift] = BANKS[i]!;
      a.set(bx + Math.sin(tick * drift + i) * 1.6, by, bz + Math.cos(tick * drift * 0.7 + i * 2) * 0.8);
      // Blows tear it apart for a moment.
      for (let k = 0; k < TEARS.length; k++) {
        const since = tick - TEARS[k]!;
        if (since < 0 || since > 30) continue;
        const push = 2.2 * Math.sin((since / 30) * Math.PI) * (TEARS[k] === 360 ? 2.2 : 1);
        d.set(a.x, 0, a.z - D).normalize();
        a.addScaledVector(d, push);
      }
      // Nothing of it close before the camera.
      const near = clamp01((a.distanceTo(eye) - 4) / 3);
      puff(a, r, FOG, (0.025 + 0.012 * lit) * there * near);
    }
  }

  /** The last blow: the fog torn open to both sides, and far out the sea with a line of moon on it. */
  function torn(tick: number): void {
    if (tick < 360 || tick >= 398) return;
    const gone = 1 - smoothstep(clamp01((tick - 386) / 12));
    const open = easeOutCubic(clamp01((tick - 360) / 12));
    // The edges of the hole, up and down, pushed away from the blow.
    for (let s = -1; s <= 1; s += 2) {
      for (let k = 0; k < 3; k++) {
        a.set(-2.4 - k * 1.5, 0.9 + k * 1.1, D + 1 + s * (0.8 + open * (2.6 + k * 0.9)));
        puff(a, 1.3 + k * 0.45, FOG, (0.2 - k * 0.04) * gone);
      }
    }
    if (tick < 363) return;
    const shown = smoothstep(clamp01((tick - 363) / 8)) * gone;
    for (let k = 0; k < MOONLIGHT.length; k++) {
      const [y, half, strength, shift] = MOONLIGHT[k]!;
      const z = D + 2 + shift;
      b.set(-12, y, z);
      u.set(0, 1, 0);
      for (let s = -1; s <= 1; s += 2) {
        a.set(-12, y, z + s * half);
        band(light, b, a, u, 0.07, 0.015, MOON, strength * shown, 0);
      }
    }
  }

  return {
    root,
    triangles: parts.triangles + light.triangles + sphere.index!.count / 3,
    draws: parts.draws + 2,
    bones: parts.bones.length,
    update(tick) {
      shotAt(LAMPLIGHT_SHOTS, tick, shot);
      eye.set(-shot.eye[1], shot.eye[2], shot.eye[0]);
      light.begin();
      gallery(tick);
      const there = travels(tick);
      beam(tick, there);
      fog(tick);
      torn(tick);

      // The shadow the foe throws away from the lamp while its light is on them.
      const lit = tick >= 90 && tick < STOP + 10 ? Math.max(litAt(tick), tick >= STOP ? 1 : 0) : 0;
      if (lit > 0.05) {
        placeAt(LAMPLIGHT.victimPath, tick, who);
        setPart(shadow, -who.r, 0.024, who.f, 1);
        shadow.scale.set(lit, 1, 4 * lit);
      } else hidePart(shadow);
      light.end();

      const dim = dimAt(tick);
      veil.visible = dim < 0.995;
      // The picture mixes its light straight, the eye does not.
      tint.setScalar(dim * dim);
    },
    reset() {
      for (const bone of parts.bones) hidePart(bone);
      light.begin();
      light.end();
      veil.visible = false;
    },
    dispose() {
      parts.dispose();
      sphere.dispose();
      veilPaint.dispose();
      light.mesh.geometry.dispose();
      (light.mesh.material as ShaderMaterial).dispose();
      root.removeFromParent();
    },
  };
}
