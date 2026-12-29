/**
 * The long root along the floor, the seeds that turn about the foe, the roots that hold their feet, the apple he wins
 * with, and the one root of the short ultimate.
 */
import { Quaternion, Vector3 } from 'three';
import { IBO_COLOURS as C } from '../../characters/ibo/colours';
import { rigid } from '../../characters/meshBuilder';
import { ellipsoid, loft, rod, v, type Ring } from '../../characters/shapes';
import type { FighterModel } from '../../core/contracts';
import { clamp01, easeInCubic, easeOutBack, easeOutCubic, lerp, smoothstep } from '../../core/math';
import type { FighterState, MatchState, PlayerIndex, ProjectileState } from '../../core/types';
import { ROOT_RANGE, SEED_ROOT_TICKS } from '../../sim/traits/ibo';
import { weakCarry, weakTick } from '../director/ibo';
import type { Props } from '../roster/types';
import { createParts, hidePart, partShown, setPart, setRing, tube, type Piece } from '../scenery/kit';

const INK = 0x1e1519;
/** The rings of the long root, and how many of them go round the legs of one it has caught. */
const LONG = 18;
const LOOP = 7;
const CLODS = 5;
const SNARES = 3;
const SNARE_RINGS = 7;
const SEEDS = 3;

/** Under his right fist, in his own space: to his left and forward. */
const FIST_X = -0.18;
const FIST_Z = 0.75;
/** Metres between two humps, and between two clods. */
const HUMP = 1.45;
const WRIST = 0.085;

const SEED_OUT = 0.6;
/** At the height of the shoulders. */
const SEED_UP = 1.4;
const SEED_SIZE = 0.3;
/** Where each seed stands on the circle: the first two opposite, so that one of them is always before the body. */
const SEED_PLACES = [0, Math.PI, Math.PI / 2] as const;
const SEED_FLIGHT = 14;
const SNARE_UP = 3;
const SNARE_AWAY = 6;
const HELD_BY_HAND = 16;

const BARKS = [C.barkDeep, C.bark, C.bark, C.barkLight, C.bark, C.barkDeep, C.bark];
/** The roots at the feet have two light edges, to be told from legs and floor. */
const SNARE_BARKS = [C.barkLight, C.bark, C.bark, C.barkDeep, C.barkLight, C.bark, C.bark, C.barkDeep];

/** Turned earth: a few knocked-about lumps about one metre across. */
const clod: Piece = {
  bones: 1,
  build(b) {
    const skin = rigid(0);
    for (const [x, z, r, color] of [[0, 0, 0.5, C.barkDeep], [0.55, 0.2, 0.3, C.bark], [-0.4, 0.45, 0.28, C.barkDeep], [-0.2, -0.55, 0.25, C.bark]] as const) {
      ellipsoid(b, v(x, r * 0.3, z), r, r * 0.65, r * 0.85, color, skin, 6, 4);
    }
  },
};

/** A dark pointed seed, one metre long, with one bright leaf standing out of it. */
const seed: Piece = {
  bones: 1,
  build(b) {
    const skin = rigid(0);
    const ring = (y: number, r: number): Ring => ({ p: v(0, y, 0), rx: r, rz: r * 0.75, color: C.barkDeep, skin });
    loft(b, [ring(-0.5, 0.04), ring(-0.28, 0.3), ring(0.05, 0.36), ring(0.34, 0.2), ring(0.52, 0.03)], { segments: 8, capStart: true, capEnd: true, spacing: 0.3 });
    rod(b, v(0, 0.45, 0), v(0.12, 0.78, 0), 0.05, 0.035, C.tuft, skin, 5);
    // The leaf has a light of its own, so that it is seen against a dark coat.
    ellipsoid(b, v(0.45, 0.9, 0), 0.4, 0.2, 0.07, C.leafLight, skin, 8, 5, -0.8);
  },
};

const apple: Piece = {
  bones: 1,
  build(b) {
    const skin = rigid(0);
    ellipsoid(b, v(0, 0, 0), 1, 0.92, 1, C.apple, skin, 12, 8);
    rod(b, v(0, 0.8, 0), v(0.18, 1.45, 0), 0.11, 0.08, C.stem, skin, 5);
    ellipsoid(b, v(0.55, 1.2, 0), 0.5, 0.08, 0.28, C.leafLight, skin, 7, 4);
  },
};

export interface IboProps extends Props {
  triangles: number;
  draws: number;
  bones: number;
}

export function iboProps(model: FighterModel): IboProps {
  const parts = createParts([
    tube(LONG, 8, BARKS, 0.6), ...Array.from({ length: CLODS }, () => clod), ...Array.from({ length: SNARES }, () => tube(SNARE_RINGS, 8, SNARE_BARKS, 0.5)),
    ...Array.from({ length: SEEDS }, () => seed), apple,
  ], INK);
  // It lies on the floor or floats: the floor under him needs no dark patch for it.
  parts.root.userData['still'] = true;
  parts.root.visible = false;

  let next = 0;
  const take = (n: number) => parts.bones.slice(next, (next += n));
  const long = take(LONG);
  const clods = take(CLODS);
  const snares = Array.from({ length: SNARES }, () => take(SNARE_RINGS));
  const seeds = take(SEEDS);
  const inHand = take(1)[0]!;

  const points = Array.from({ length: LONG }, () => new Vector3());
  const along = new Vector3();
  const hand = new Vector3();
  const facing = new Quaternion();
  const carried = { f: 0, u: 0 };

  /** The foe's side as last seen, to tell what has just begun. */
  let seen = 0;
  const planted = [-1000, -1000, -1000];
  const plantedFrom = new Vector3();
  let heldSince = -1000;
  let heldUntil = -1000;
  let wasHeld = false;
  /** Of an ultimate: whether it is the full one, and where he stood and faced when it began. */
  let full = false;
  let begun = false;
  const stood = new Vector3();
  let turned = 0;

  const shown = (): void => {
    let any = false;
    for (let k = 0; k < parts.bones.length; k++) if (partShown(parts.bones[k]!)) any = true;
    parts.root.visible = any;
  };

  /** Lays the rings of a tube along `points`, `count` of them from the first, `thick` at its start and `tip` at its end. */
  function lay(bones: typeof long, count: number, thick: number, tip: number): void {
    for (let k = 0; k < count; k++) {
      along.subVectors(points[Math.min(count - 1, k + 1)]!, points[Math.max(0, k - 1)]!);
      if (along.lengthSq() < 1e-8) along.set(0, 1, 0);
      along.normalize();
      // Thinner all the way to a blunt end.
      setRing(bones[k]!, points[k]!, along, lerp(thick, tip, (k / (count - 1)) ** 1.5));
    }
  }

  function hideLong(): void {
    for (let k = 0; k < LONG; k++) hidePart(long[k]!);
    for (let k = 0; k < CLODS; k++) hidePart(clods[k]!);
  }

  /**
   * The root from his fist to the shot's place. `wound` is the foe when it has hold of them: the end goes round their
   * legs, and the root is no longer than the way to them.
   */
  function longRoot(x: number, z: number, yaw: number, shot: ProjectileState, reach: number, wound: FighterState | null): void {
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    const fromX = x + FIST_X * cos + FIST_Z * sin;
    const fromZ = z - FIST_X * sin + FIST_Z * cos;
    let toX = x + shot.dirX * reach;
    let toZ = z + shot.dirZ * reach;
    let loop = 0;
    if (wound) {
      const away = (wound.x - x) * shot.dirX + (wound.z - z) * shot.dirZ;
      // Knocked back a little, it still has them.
      if (away < reach + 1.3) {
        toX = wound.x - shot.dirX * 0.32;
        toZ = wound.z - shot.dirZ * 0.32;
        loop = LOOP;
      }
    }
    // Nothing shows until it is out past the fist.
    const short = (toX - fromX) * shot.dirX + (toZ - fromZ) * shot.dirZ < 0.12;
    if (short) {
      toX = fromX + shot.dirX * 0.12;
      toZ = fromZ + shot.dirZ * 0.12;
      loop = 0;
    }
    const length = Math.hypot(toX - fromX, toZ - fromZ);
    const stem = LONG - loop;
    const round = Math.atan2(-shot.dirZ, -shot.dirX);
    for (let k = 0; k < stem; k++) {
      const s = k / (stem - 1);
      const d = s * length;
      // In and out of the floor, the humps fixed where they broke through. The tip comes up a little.
      let y = -0.045 + Math.max(0, Math.sin((d / HUMP) * Math.PI * 2 + 0.5)) * 0.26;
      y = lerp(y, 0.24, smoothstep(clamp01((d - length + 0.6) / 0.6)));
      const side = Math.sin(d * 3.1) * 0.1 * Math.sin(Math.PI * s);
      points[k]!.set(lerp(fromX, toX, s) - shot.dirZ * side, y, lerp(fromZ, toZ, s) + shot.dirX * side);
    }
    for (let k = stem; k < LONG; k++) {
      const j = (k - stem + 1) / loop;
      const a = round + j * Math.PI * 2.6;
      points[k]!.set(wound!.x + Math.cos(a) * 0.32, wound!.y + 0.14 + j * 0.3, wound!.z + Math.sin(a) * 0.32);
    }
    lay(long, LONG, WRIST, loop ? 0.035 : 0.05);
    for (let k = 0; k < CLODS; k++) {
      // Where each hump goes into the ground and comes out of it.
      const d = k * (HUMP / 2) - 0.11;
      const at = Math.max(0, d);
      if (short || at > length - 0.25) {
        hidePart(clods[k]!);
        continue;
      }
      const s = at / length;
      const grown = clamp01((length - at) / 0.5);
      setPart(clods[k]!, lerp(fromX, toX, s), 0, lerp(fromZ, toZ, s), (k === 0 ? 0.34 : 0.21) * easeOutBack(grown), k * 2.1 + yaw);
    }
  }

  function fight(prev: MatchState, now: MatchState, i: PlayerIndex, alpha: number): void {
    const me = now.fighters[i];
    const was = prev.fighters[i];
    const foe = now.fighters[i === 0 ? 1 : 0];
    const then = prev.fighters[i === 0 ? 1 : 0];
    const tick = prev.tick + alpha * (now.tick - prev.tick);

    let shot: ProjectileState | null = null;
    for (let k = 0; k < now.projectiles.length; k++) {
      const p = now.projectiles[k]!;
      if (p.owner === i && p.kind === 'root') shot = p;
    }
    if (shot) {
      let reach = shot.reach;
      for (let k = 0; k < prev.projectiles.length; k++) {
        if (prev.projectiles[k]!.id === shot.id) reach = lerp(prev.projectiles[k]!.reach, shot.reach, alpha);
      }
      const caught = shot.returning && shot.reach < ROOT_RANGE && (foe.action === 'hit' || foe.action === 'launched');
      longRoot(lerp(was.x, me.x, alpha), lerp(was.z, me.z, alpha), me.facing, shot, reach, caught ? foe : null);
    } else hideLong();

    const foeX = lerp(then.x, foe.x, alpha);
    const foeY = lerp(then.y, foe.y, alpha);
    const foeZ = lerp(then.z, foe.z, alpha);

    // One more than before has just been planted: it comes from his hand.
    if (foe.seeds > seen) {
      for (let k = seen; k < foe.seeds; k++) planted[k] = now.tick;
      model.weaponBase.getWorldPosition(plantedFrom);
    }
    seen = foe.seeds;
    for (let k = 0; k < SEEDS; k++) {
      if (k >= foe.seeds) {
        hidePart(seeds[k]!);
        continue;
      }
      const flown = easeOutCubic(clamp01((tick - planted[k]!) / SEED_FLIGHT));
      const a = tick * 0.022 + SEED_PLACES[k]!;
      const x = lerp(plantedFrom.x, foeX + Math.cos(a) * SEED_OUT, flown);
      const z = lerp(plantedFrom.z, foeZ + Math.sin(a) * SEED_OUT, flown);
      const y = lerp(plantedFrom.y, foeY + SEED_UP + Math.sin(tick * 0.06 + k * 2) * 0.04, flown) + Math.sin(Math.PI * flown) * 0.5;
      setPart(seeds[k]!, x, y, z, SEED_SIZE, -a, (1 - flown) * 6, 0.2);
    }

    const rooted = foe.rooted > 0;
    if (rooted && !wasHeld) heldSince = now.tick - (SEED_ROOT_TICKS - foe.rooted) - 1;
    if (!rooted && wasHeld) heldUntil = now.tick;
    wasHeld = rooted;
    const up = rooted ? clamp01((tick - heldSince) / SNARE_UP) : 1 - clamp01((tick - heldUntil) / SNARE_AWAY);
    for (let n = 0; n < SNARES; n++) {
      const bones = snares[n]!;
      if (up <= 0) {
        for (let k = 0; k < SNARE_RINGS; k++) hidePart(bones[k]!);
        continue;
      }
      const from = (n / SNARES) * Math.PI * 2 + 0.6;
      for (let k = 0; k < SNARE_RINGS; k++) {
        // Out of the ground beside the feet, and round them and up the shins to the knees.
        const s = (k / (SNARE_RINGS - 1)) * up;
        const a = from + s * 5.4;
        const out = lerp(0.55, 0.21, smoothstep(clamp01(s * 2.2)));
        points[k]!.set(foeX + Math.cos(a) * out, -0.05 + s * 0.74, foeZ + Math.sin(a) * out);
      }
      lay(bones, SNARE_RINGS, 0.085 * clamp01(up * 1.5), 0.04);
    }

    if (me.action === 'win' && me.actionTick >= HELD_BY_HAND) {
      model.weaponBase.getWorldPosition(hand);
      setPart(inHand, hand.x, hand.y + 0.03, hand.z, 0.095, me.facing);
    } else hidePart(inHand);
  }

  /** The one root of the short ultimate, from the floor where the foe stood to wherever it has them. */
  function cinematic(pose: string, t: number): void {
    if (pose === 'sign') full = true;
    hidePart(inHand);
    for (let k = 0; k < SEEDS; k++) hidePart(seeds[k]!);
    for (let n = 0; n < SNARES; n++) for (let k = 0; k < SNARE_RINGS; k++) hidePart(snares[n]![k]!);
    if (!begun) {
      begun = true;
      stood.copy(model.root.position);
      turned = model.root.rotation.y;
    }
    const tick = weakTick(pose, t);
    const up = easeOutCubic(clamp01((tick - 26) / 14));
    const gone = easeInCubic(clamp01((tick - 92) / 14));
    if (full || up <= 0 || gone >= 1) {
      hideLong();
      shown();
      return;
    }
    weakCarry(tick, carried);
    facing.setFromAxisAngle(along.set(0, 1, 0), turned);
    // Round the foe's middle once it has them; before that it stands up under them.
    const hold = clamp01((tick - 34) / 10);
    const stem = LONG - LOOP;
    const middle = carried.u + 0.85;
    for (let k = 0; k < stem; k++) {
      const s = (k / stem) * up;
      const a = (1 - s) ** 2;
      const m = 2 * s * (1 - s);
      const b = s * s;
      const end = carried.f + 0.4 * (1 - hold);
      // It leaves the floor near the foe, behind them as he sees it, and as they come to him it bows over after them.
      const hole = lerp(6.3, 3.6, clamp01((tick - 62) / 22));
      points[k]!.set(Math.sin(s * 8) * 0.12 * (1 - s), a * -0.2 + m * (middle + 1.1) + b * lerp(0.6, middle - 0.1, hold),
        a * hole + m * lerp(hole, end, 0.35) + b * end).applyQuaternion(facing).add(stood);
    }
    for (let k = stem; k < LONG; k++) {
      const j = (k - stem) / (LOOP - 1);
      const a = j * Math.PI * 2.5;
      const round = 0.36 * hold;
      points[k]!.set(Math.sin(a) * round, lerp(0.6 * up, middle - 0.1 + j * 0.3, hold), carried.f + Math.cos(a) * round + 0.1 * (1 - hold))
        .applyQuaternion(facing).add(stood);
    }
    lay(long, LONG, 0.19 * (1 - 0.8 * gone), 0.05 * (1 - gone));
    for (let k = 0; k < CLODS; k++) {
      const a = k * 1.1;
      points[0]!.set(Math.sin(a) * 0.5, 0, lerp(6.2, 3.5, clamp01((tick - 62) / 22)) + Math.cos(a) * 0.5).applyQuaternion(facing).add(stood);
      setPart(clods[k]!, points[0]!.x, 0, points[0]!.z, 0.28 * easeOutBack(clamp01((tick - 26 - k) / 8)) * (1 - gone), a);
    }
    shown();
  }

  function reset(): void {
    for (let k = 0; k < parts.bones.length; k++) hidePart(parts.bones[k]!);
    parts.root.visible = false;
    seen = 0;
    planted.fill(-1000);
    heldSince = heldUntil = -1000;
    wasHeld = full = begun = false;
  }

  return {
    objects: [parts.root],
    triangles: parts.triangles,
    draws: parts.draws,
    bones: parts.bones.length,
    update(prev, now, i, alpha) {
      fight(prev, now, i, alpha);
      shown();
    },
    cinematic,
    reset,
    dispose: parts.dispose,
  };
}
