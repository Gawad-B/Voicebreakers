/**
 * The Gutter Wave and the wet band it leaves; the water on the closed umbrella that says the next wave is ready, two
 * trembling drops for the fast one; the ring at the point for a blow with the tip; the drops the canopy throws off; and
 * in an ultimate, the thrust brought down to where a body is.
 */
import { Color, Group, Quaternion, Vector3, type Bone, type Object3D, type ShaderMaterial } from 'three';
import { rigid, type MeshBuilder } from '../../characters/meshBuilder';
import { ellipsoid, v } from '../../characters/shapes';
import type { FighterModel } from '../../core/contracts';
import { clamp01, easeOutCubic, lerp } from '../../core/math';
import type { MatchState, PlayerIndex, ProjectileState } from '../../core/types';
import { FIGHTERS } from '../../sim/fighters';
import type { SimFighter, SimProjectile } from '../../sim/state';
import { TIP_FROM, WAVE_FAST, WAVE_RANGE } from '../../sim/traits/sable';
import type { Props } from '../roster/types';
import { createParts, hidePart, setPart, type Piece } from '../scenery/kit';
import { createLight, halo } from './marlo';

const INK = 0x1b2b45;
const CREST = 0xe4f0fc;
/** The waves' water from foot to top: the slow one's deep, the fast one's bright. None of it is white. */
const DEEP_WATER = [0x1f3c5a, 0x2b5276, 0x406e96, 0x709fc0] as const;
const BRIGHT_WATER = [0x2a6fb4, 0x3b90d4, 0x5cb2ee, 0xa2d6fa] as const;
const GLINT = 0xa9d6f8;
const PEARL = 0x8cc8f4;
const DROP = 0xd9ecff;
const BRIGHT = -0.9;

const PALE = new Color(0xa9bcff);
const WHITE = new Color(0xf0f8ff);
const UP = new Vector3(0, 1, 0);

/** The height of the thrust in an ultimate, where no scenery says otherwise. */
const THRUST_HIGH = 1.15;

/** How long a wet band takes to dry, a splash up a body, a ring off the canopy, the one flat ring and the ring at the tip. */
const DRY_TICKS = 40;
const CLIMB_TICKS = 18;
const RIM_TICKS = 16;
const ROUND_TICKS = 22;
const TIP_TICKS = 14;
/** The last of the way, over which a wave lies down. */
const LYING = 1;
const SLABS = 12;
const SLAB = WAVE_RANGE / SLABS;
/** The canopy of the open umbrella, along the shaft from the grip, and how wide it is. */
const RIM_AT = 0.68;
const RIM_WIDE = 0.6;

const turned = new Quaternion();
const parentTurn = new Quaternion();
const none = new Quaternion();

/** Applies a turn told in the world's axes to a bone. `by` is used up. */
export function turnBone(bone: Object3D, by: Quaternion): void {
  bone.getWorldQuaternion(turned);
  turned.premultiply(by);
  bone.parent!.getWorldQuaternion(parentTurn).invert();
  bone.quaternion.copy(parentTurn.multiply(turned));
  bone.updateWorldMatrix(false, true);
}

/** Half the width of a wave, and how far its ends trail back. */
const WAVE_HALF = 0.68;
const TRAIL = 0.2;
/** A wave's height and depth across it, from -1 to 1: rounded off at the sides, its crest uneven as water is. */
const heightAt = (across: number): number => Math.max(0, 1 - across ** 4) ** 0.8 * (1 + 0.11 * Math.sin(across * 8.5 + 0.6));
const depthAt = (across: number): number => 0.4 + 0.6 * Math.sqrt(Math.max(0, 1 - across * across));

/**
 * A roll of water across x, running toward +z: its section from the foot of the front back to where it lies flat, as
 * [z, y]. Its colour runs smoothly with its height and is its own light: every point is shaded as if it faced away
 * from the sun, so neither the dusk's gold nor its white rim lies on it and no fold shows.
 */
const roll = (section: readonly (readonly [number, number])[], water: readonly number[], lip: number): Piece => ({
  bones: 1,
  build(b: MeshBuilder) {
    const skin = rigid(0);
    const COLUMNS = 24;
    const top = Math.max(...section.map(([, y]) => y));
    b.line = 0.35;
    b.shaped((_, out) => {
      out.set(0, -1, 0);
      return 1;
    }, () => {
      const rows = section.map(([z, y]) => {
        const color = water[Math.min(water.length - 1, Math.floor((y / top) * water.length))]!;
        return Array.from({ length: COLUMNS + 1 }, (_, i) => {
          const across = Math.sin((i / COLUMNS - 0.5) * Math.PI);
          return b.vertex(
            v(across * WAVE_HALF, y * heightAt(across), z * depthAt(across) - TRAIL * across * across), color, skin, -0.55,
          );
        });
      });
      for (let j = 0; j + 1 < rows.length; j++) {
        for (let i = 0; i < COLUMNS; i++) b.quad(rows[j]![i]!, rows[j]![i + 1]!, rows[j + 1]![i + 1]!, rows[j + 1]![i]!);
      }
      // Thin lines of light lying on the skin: one along the face under the lip, and two running back down from the
      // crest the way the water goes.
      b.line = 0;
      const last = section.length - 1;
      const on = (across: number, row: number): number => {
        const j = Math.min(last - 1, Math.floor(row));
        const [z0, y0] = section[j]!;
        const [z1, y1] = section[j + 1]!;
        return b.vertex(v(
          across * WAVE_HALF, lerp(y0, y1, row - j) * heightAt(across) + 0.008,
          lerp(z0, z1, row - j) * depthAt(across) - TRAIL * across * across,
        ), GLINT, skin, -0.8);
      };
      const PARTS = 6;
      // `place` gives the middle of a line and half its width, as [across, row], from one end to the other.
      const line = (place: (t: number, side: number) => readonly [number, number]): void => {
        const edges = [-1, 1].map((side) => Array.from({ length: PARTS + 1 }, (_, i) => on(...place(i / PARTS, side))));
        for (let i = 0; i < PARTS; i++) b.quad(edges[0]![i]!, edges[0]![i + 1]!, edges[1]![i + 1]!, edges[1]![i]!);
      };
      line((t, side) => [lerp(-0.6, 0.4, t), lip + side * 0.16 * Math.sin(Math.PI * t)]);
      for (const [across, from, to] of [[-0.38, lip + 3, lip + 7], [0.27, lip + 2.4, lip + 5.6]] as const) {
        line((t, side) => [across - side * 0.022 * Math.sin(Math.PI * t), lerp(from, Math.min(last, to), t)]);
      }
    });
    b.line = 1;
  },
});

/** Half a metre high, round in front with a small curl, and thinning away behind. */
const slow = roll([
  [0.1, 0], [0.02, 0.09], [0.04, 0.2], [0.17, 0.27], [0.33, 0.27], [0.38, 0.37], [0.31, 0.47], [0.16, 0.52], [-0.02, 0.5],
  [-0.18, 0.43], [-0.34, 0.32], [-0.52, 0.2], [-0.74, 0.1], [-0.98, 0.035], [-1.22, 0],
], DEEP_WATER, 5.5);
/** Flatter, longer, two crests one behind the other. */
const fast = roll([
  [0.56, 0], [0.45, 0.06], [0.47, 0.13], [0.56, 0.2], [0.55, 0.28], [0.44, 0.34], [0.3, 0.33], [0.13, 0.22], [-0.06, 0.09],
  [-0.24, 0.07], [-0.4, 0.17], [-0.52, 0.3], [-0.64, 0.34], [-0.78, 0.29], [-0.96, 0.17], [-1.2, 0.07], [-1.45, 0.025], [-1.7, 0],
], BRIGHT_WATER, 4.5);

/** Where the beads ride: across, forward, height of the crest there, and size. */
type Ride = readonly (readonly [number, number, number, number])[];
const SLOW_PEARLS: Ride = [
  [-0.62, 0.08, 0.5, 0.032], [-0.3, 0.02, 0.51, 0.04], [0.02, 0.14, 0.5, 0.03], [0.34, 0.05, 0.51, 0.042], [0.66, 0.1, 0.5, 0.03],
];
const FAST_PEARLS: Ride = [
  [-0.55, 0.36, 0.34, 0.044], [-0.12, 0.42, 0.34, 0.055], [0.3, 0.34, 0.34, 0.046], [0.66, 0.4, 0.34, 0.04],
  [-0.34, -0.66, 0.34, 0.05], [0.1, -0.6, 0.34, 0.056], [0.52, -0.68, 0.34, 0.044],
];
const PEARLS = FAST_PEARLS.length;

/** A round bead of water with one bright spot, as large as 1. */
const pearl: Piece = {
  bones: 1,
  build(b) {
    const skin = rigid(0);
    b.line = 0.5;
    ellipsoid(b, v(0, 0, 0), 1, 1.08, 1, PEARL, skin, 9, 6, -0.55);
    b.line = 0;
    ellipsoid(b, v(0.55, 0.65, 0.45), 0.26, 0.26, 0.26, CREST, skin, 5, 4, -1.1);
    b.line = 1;
  },
};

/** One drop, about its own middle: a round belly and a point upward. */
const drop: Piece = {
  bones: 1,
  build(b) {
    const skin = rigid(0);
    ellipsoid(b, v(0, 0, 0), 1, 1, 1, DROP, skin, 8, 6, BRIGHT);
    const tip = b.vertex(v(0, 2.3, 0), CREST, skin, BRIGHT);
    const ring = Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2;
      return b.vertex(v(Math.cos(a) * 0.86, 0.5, Math.sin(a) * 0.86), DROP, skin, BRIGHT);
    });
    for (let i = 0; i < 8; i++) b.tri(ring[i]!, tip, ring[(i + 1) % 8]!);
  },
};
/** Running down the ribs, and two at the point. */
const RUNNING = 5;

export interface Drain extends Props {
  triangles: number;
  draws: number;
  bones: number;
}

export function sableProps(model: FighterModel): Drain {
  const parts = createParts([
    slow, fast, ...Array.from({ length: RUNNING + 2 }, () => drop), ...Array.from({ length: PEARLS }, () => pearl),
  ], INK);
  const light = createLight(900, 'add', 2);
  const root = new Group();
  root.add(parts.root, light.mesh);
  root.userData['still'] = true;
  root.visible = false;

  const bones = parts.bones as Bone[];
  const [waveSlow, waveFast] = bones as [Bone, Bone];
  const running = bones.slice(2, 2 + RUNNING);
  const [hung, second] = bones.slice(2 + RUNNING, 4 + RUNNING) as [Bone, Bone];
  const pearls = bones.slice(4 + RUNNING);

  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const u = new Vector3();
  const w = new Vector3();
  const q = new Quaternion();

  /* The wet band: where its wave set out, and the tick on which each length of it was passed. */
  let fromX = 0;
  let fromZ = 0;
  let wayX = 0;
  let wayZ = 1;
  const passed = new Float64Array(SLABS).fill(-1);
  let out = false;
  let waveX = 0;
  let waveZ = 0;

  /* What began when, in the fight's own ticks: below zero for nothing. */
  let climbAt = -1;
  let climbX = 0;
  let climbZ = 0;
  let tipAt = -1;
  const tipPlace = new Vector3();
  const tipWay = new Vector3();
  let farX = 0;
  let farZ = 0;
  let rimAt = -1;
  let roundAt = -1;
  let last = 0;

  function reset(): void {
    out = false;
    climbAt = tipAt = rimAt = roundAt = -1;
    passed.fill(-1);
    for (const bone of bones) hidePart(bone);
    light.begin();
    light.end();
    root.visible = false;
  }

  function waveOf(s: MatchState, i: PlayerIndex): ProjectileState | null {
    for (let k = 0; k < s.projectiles.length; k++) {
      const p = s.projectiles[k]!;
      if (p.owner === i && p.kind === 'wave' && !(p as SimProjectile).gone) return p;
    }
    return null;
  }

  /** A small round drop of light, a little longer than wide, seen from any side. */
  function spark(x: number, y: number, z: number, r: number, strength: number): void {
    for (let axis = 0; axis < 2; axis++) {
      for (let k = 0; k < 6; k++) {
        const from = (k / 6) * Math.PI * 2;
        const to = ((k + 1) / 6) * Math.PI * 2;
        light.corner(x, y, z, WHITE, strength);
        light.corner(x + (axis ? 0 : Math.sin(from) * r), y + Math.cos(from) * r * 1.3, z + (axis ? Math.sin(from) * r : 0), PALE, strength);
        light.corner(x + (axis ? 0 : Math.sin(to) * r), y + Math.cos(to) * r * 1.3, z + (axis ? Math.sin(to) * r : 0), PALE, strength);
      }
    }
  }

  function wave(prev: MatchState, now: MatchState, i: PlayerIndex, alpha: number, tick: number): void {
    hidePart(waveSlow);
    hidePart(waveFast);
    for (let k = 0; k < PEARLS; k++) hidePart(pearls[k]!);
    const p = waveOf(now, i);
    const was = p && waveOf(prev, i);
    if (p) {
      const x = lerp(was ? was.x : p.x, p.x, alpha);
      const z = lerp(was ? was.z : p.z, p.z, alpha);
      const reach = (p as SimProjectile).reach;
      if (!out) {
        out = true;
        passed.fill(-1);
        wayX = p.dirX;
        wayZ = p.dirZ;
        fromX = p.x - p.dirX * reach;
        fromZ = p.z - p.dirZ * reach;
      }
      waveX = x;
      waveZ = z;
      const gone = Math.hypot(x - fromX, z - fromZ);
      for (let k = 0; k < SLABS; k++) if (passed[k]! < 0 && gone > (k + 1) * SLAB) passed[k] = tick;
      // It lies down at the end of its way, and rises out of the floor at the start.
      const stand = clamp01((WAVE_RANGE - gone) / LYING) * clamp01(0.35 + gone / 0.8);
      const quick = (p as SimProjectile).speed >= WAVE_FAST;
      const bone = quick ? waveFast : waveSlow;
      const yaw = Math.atan2(p.dirX, p.dirZ);
      const swell = Math.max(0.06, stand * (1 + 0.08 * Math.sin(tick * 0.7)));
      setPart(bone, x, 0.012, z, 1, yaw);
      bone.scale.y = swell;
      // The beads ride the crests and hop, each in its own time.
      const ride = quick ? FAST_PEARLS : SLOW_PEARLS;
      for (let k = 0; k < ride.length; k++) {
        const [across, forward, high, size] = ride[k]!;
        const lx = across * WAVE_HALF;
        const lz = forward * depthAt(across) - TRAIL * across * across;
        const hop = Math.abs(Math.sin(tick * 0.22 + k * 1.9));
        setPart(
          pearls[k]!, x + Math.cos(yaw) * lx + Math.sin(yaw) * lz, 0.012 + swell * (high * heightAt(across) + hop * 0.05) + size * 0.3,
          z - Math.sin(yaw) * lx + Math.cos(yaw) * lz, size * stand,
        );
      }
    } else if (out) {
      out = false;
      // Gone, and whoever it was sent at has been struck where it stood: it climbs them.
      const on = i === 0 ? 1 : 0;
      const foe = now.fighters[on]!;
      if (foe.hp < prev.fighters[on]!.hp && Math.hypot(foe.x - waveX, foe.z - waveZ) < 1.4) {
        climbAt = tick;
        climbX = foe.x;
        climbZ = foe.z;
      }
    }
  }

  /** A flat piece of the band, from `x0` to `x1` across it and from `z0` to `z1` along it. */
  function sheen(x0: number, x1: number, z0: number, z1: number, color: Color, strength: number): void {
    const at = (x: number, z: number): void => light.corner(fromX + wayZ * x + wayX * z, 0.01, fromZ - wayX * x + wayZ * z, color, strength);
    at(x0, z0);
    at(x0, z1);
    at(x1, z1);
    at(x0, z0);
    at(x1, z1);
    at(x1, z0);
  }

  /** The floor the wave has passed shines, with a thread of light down each edge. A shine, not paint: the floor shows through. */
  function wet(tick: number): void {
    for (let k = 0; k < SLABS; k++) {
      const since = passed[k]! < 0 ? DRY_TICKS : tick - passed[k]!;
      if (since >= DRY_TICKS) continue;
      // It dries from both sides.
      const left = 1 - clamp01((since - 12) / (DRY_TICKS - 12));
      const wide = 0.5 * left;
      const z0 = k * SLAB;
      const z1 = z0 + SLAB;
      sheen(-wide, wide, z0, z1, PALE, 0.13 * left);
      sheen(-wide - 0.035, -wide, z0, z1, WHITE, 0.45 * left);
      sheen(wide, wide + 0.035, z0, z1, WHITE, 0.45 * left);
    }
  }

  /** The water that says the next wave is there: what runs down the ribs as it comes, and what hangs at the point. */
  function ready(now: MatchState, i: PlayerIndex, tick: number): void {
    for (let k = 0; k < RUNNING; k++) hidePart(running[k]!);
    hidePart(hung);
    hidePart(second);
    const f = now.fighters[i] as SimFighter;
    if (f.own <= 0) return;
    const holder = model.weaponTip.parent!;
    holder.updateWorldMatrix(true, false);
    const full = f.own >= 100;
    const count = full ? RUNNING : Math.ceil((f.own / 100) * RUNNING);
    for (let k = 0; k < count; k++) {
      const t = (tick / 34 + k / RUNNING) % 1;
      const angle = k * 2.51;
      const wide = lerp(0.085, 0.03, t);
      holder.localToWorld(a.set(Math.cos(angle) * wide, Math.sin(angle) * wide, lerp(0.22, 0.95, t)));
      setPart(running[k]!, a.x, a.y, a.z, 0.014 * clamp01(t * 6) * clamp01((1 - t) * 6));
    }
    if (!full) return;
    model.weaponTip.getWorldPosition(a);
    // Under the point, and never under the floor.
    const low = Math.max(0.05, a.y - 0.08);
    if ((f.memC & 1) === 0) {
      setPart(hung, a.x, low, a.z, 0.042 * (1 + 0.08 * Math.sin(tick * 0.15)));
      return;
    }
    // Two, side by side as the camera of a fight sees them, and they tremble.
    const sideX = Math.cos(f.facing);
    const sideZ = -Math.sin(f.facing);
    const shake = Math.sin(tick * 2.6) * 0.016;
    setPart(hung, a.x + wayOf(f.facing, 0) * 0.07 + sideX * shake, low, a.z + wayOf(f.facing, 1) * 0.07 + sideZ * shake, 0.03);
    setPart(second, a.x - wayOf(f.facing, 0) * 0.09 - sideX * shake, low - 0.03, a.z - wayOf(f.facing, 1) * 0.09 - sideZ * shake, 0.03);
  }

  /** The x or the z of the way a fighter faces. */
  const wayOf = (facing: number, axis: 0 | 1): number => (axis ? Math.cos(facing) : Math.sin(facing));

  /** What the state says has just happened to the canopy, or with the tip. */
  function events(prev: MatchState, now: MatchState, i: PlayerIndex, tick: number): void {
    const me = now.fighters[i]!;
    const was = prev.fighters[i]!;
    const on = i === 0 ? 1 : 0;
    const foe = now.fighters[on]!;
    const began = (action: string): boolean => me.action === action && (was.action !== action || me.actionTick < was.actionTick);
    if (began('guardHit')) rimAt = tick;
    if (began('perfectGuard')) roundAt = tick;
    // A blow that took health from a foe who did not guard it, from where only the tip reaches.
    if (me.action !== 'attack' || me.move === null || me.move === 'special' || foe.hp >= prev.fighters[on]!.hp) return;
    if (foe.action === 'guardHit') return;
    const reach = FIGHTERS.sable.moves[me.move]?.reach;
    if (reach === undefined || Math.hypot(foe.x - me.x, foe.z - me.z) < TIP_FROM * reach - 1e-6) return;
    tipAt = tick;
    model.weaponTip.getWorldPosition(tipPlace);
    tipWay.set(foe.x - me.x, 0, foe.z - me.z).normalize();
    farX = foe.x;
    farZ = foe.z;
  }

  function draw(now: MatchState, i: PlayerIndex, tick: number): void {
    const climbed = tick - climbAt;
    if (climbAt >= 0 && climbed >= 0 && climbed < CLIMB_TICKS) {
      const t = climbed / CLIMB_TICKS;
      for (let k = 0; k < 14; k++) {
        const angle = k * 2.39;
        const wide = 0.34 - 0.12 * t + (k % 3) * 0.05;
        const high = easeOutCubic(clamp01(t * 1.7 - (k % 4) * 0.08)) * (0.7 + (k % 3) * 0.2);
        spark(climbX + Math.cos(angle) * wide, high, climbZ + Math.sin(angle) * wide, 0.045, 1 - t * t);
      }
    }
    const tipped = tick - tipAt;
    if (tipAt >= 0 && tipped >= 0 && tipped < TIP_TICKS) {
      const t = tipped / TIP_TICKS;
      // A ring round the point, turned a little off the line of the blow: the camera of a fight sees it from the side.
      u.crossVectors(tipWay, UP).multiplyScalar(0.45).addScaledVector(tipWay, 0.9).normalize();
      const r = 0.07 + easeOutCubic(t) * 0.34;
      halo(light, tipPlace, u, UP, r, r + 0.07, WHITE, 1.4 * (1 - t));
      halo(light, tipPlace, u, UP, r, r - 0.05, WHITE, 1.4 * (1 - t));
      // And a thin line of drops out of the far side.
      for (let k = 0; k < 8; k++) {
        const along = 0.3 + (k / 7) * 1.3 * easeOutCubic(clamp01(t * 2.2));
        spark(farX + tipWay.x * along, tipPlace.y - t * t * k * 0.05, farZ + tipWay.z * along, 0.055 - k * 0.0035, 1.3 * (1 - t));
      }
    }
    const rung = tick - rimAt;
    if (rimAt >= 0 && rung >= 0 && rung < RIM_TICKS) {
      const t = rung / RIM_TICKS;
      const holder = model.weaponTip.parent!;
      holder.updateWorldMatrix(true, false);
      const r = RIM_WIDE + easeOutCubic(t) * 0.45;
      for (let k = 0; k < 18; k++) {
        const angle = (k / 18) * Math.PI * 2;
        holder.localToWorld(a.set(Math.cos(angle) * r, Math.sin(angle) * r, RIM_AT));
        spark(a.x, a.y - t * t * 0.3, a.z, 0.03, 1 - t);
      }
    }
    const spun = tick - roundAt;
    if (roundAt >= 0 && spun >= 0 && spun < ROUND_TICKS) {
      const t = spun / ROUND_TICKS;
      const me = now.fighters[i]!;
      a.set(me.x, me.y + 1.1, me.z);
      u.set(1, 0, 0);
      w.set(0, 0, 1);
      const r = RIM_WIDE + easeOutCubic(t) * 1.7;
      halo(light, a, u, w, r, r + 0.1, PALE, 1.3 * (1 - t), 40);
      halo(light, a, u, w, r, r - 0.22, PALE, 0.9 * (1 - t), 40);
      for (let k = 0; k < 24; k++) {
        const angle = (k / 24) * Math.PI * 2 + t * 2.5;
        spark(a.x + Math.cos(angle) * r * 1.06, a.y, a.z + Math.sin(angle) * r * 1.06, 0.035, 1 - t);
      }
    }
  }

  return {
    objects: [root],
    triangles: parts.triangles + light.triangles,
    draws: parts.draws + 1,
    bones: parts.bones.length,
    update(prev, now, i, alpha) {
      const tick = now.tick + alpha;
      // The fight's ticks began anew, or a body was taken in hand: nothing of before is left lying.
      if (now.tick < last || now.fighters[0]!.action === 'held' || now.fighters[1]!.action === 'held') {
        passed.fill(-1);
        climbAt = tipAt = rimAt = roundAt = -1;
        out = false;
      }
      last = now.tick;
      root.visible = true;
      // Once a step of the rules, however many frames are drawn of it.
      if (now.tick !== prev.tick) events(prev, now, i, now.tick);
      wave(prev, now, i, alpha, tick);
      ready(now, i, tick);
      light.begin();
      wet(tick);
      draw(now, i, tick);
      light.end();
    },
    cinematic(pose, t) {
      root.visible = false;
      const k = pose === 'finish' ? clamp01((t - 0.53) / 0.03) : 0;
      if (k <= 0) return;
      const arm = model.bones.upperArmR;
      arm.getWorldPosition(a);
      model.weaponTip.getWorldPosition(b);
      c.set(b.x, model.root.position.y + THRUST_HIGH, b.z).sub(a).normalize();
      b.sub(a).normalize();
      q.setFromUnitVectors(b, c).slerp(none, 1 - k);
      turnBone(arm, q);
    },
    reset,
    dispose() {
      parts.dispose();
      light.mesh.geometry.dispose();
      (light.mesh.material as ShaderMaterial).dispose();
      root.removeFromParent();
    },
  };
}
