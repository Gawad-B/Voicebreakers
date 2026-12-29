/**
 * The cardboard double and all it does, the cards turning as the two change places, how her two animals are held to
 * whoever watches, and in the ultimate the flame, the pale rims in the dark and the short
 * version's own cards.
 *
 * The puppets' bones are turned here, in `update` and in `cinematic`: both run after the pose and the springs of the
 * frame and before it is drawn. The springs take no notice of how a bone is turned, so nothing has to be undone.
 */
import { Color, Group, Matrix4, Quaternion, ShapeUtils, Vector2, Vector3, type Bone, type Mesh, type ShaderMaterial } from 'three';
import { fingerBone, RIG_BONES } from '../../characters/bones';
import { headPoint } from '../../characters/head';
import { rigid, type MeshBuilder } from '../../characters/meshBuilder';
import { rigOf } from '../../characters/model';
import { designOf } from '../../characters';
import { HEAD } from '../../characters/nell/build';
import { THIMBLE } from '../../characters/thimble';
import { place } from '../../characters/thimble/headShape';
import { RIM } from '../../characters/thimble/spectacles';
import { NELL_COLOURS as C } from '../../characters/nell/colours';
import { DOG, HERON, type Puppet } from '../../characters/nell/puppetShapes';
import { circleOutline, rod, v } from '../../characters/shapes';
import type { FighterModel } from '../../core/contracts';
import { clamp01, damp, lerp, smoothstep } from '../../core/math';
import type { FighterState, MatchState, PlayerIndex } from '../../core/types';
import { FIGHTERS } from '../../sim/fighters';
import type { SimFighter } from '../../sim/state';
import { DOUBLE_TICKS } from '../../sim/traits/nell';
import { WEAK_DOUBLE, WEAK_FOE } from '../director/nell';
import type { Props } from '../roster/types';
import { createParts, hidePart, partShown, setPart, type Piece } from '../scenery/kit';
import { band, createLight, disc } from './marlo';

const INK = 0x170c14;
const BOARD = 0x9a6b42;
const BOARD_PALE = 0xbd8f60;

/** From the fist to the animal's feet, as the puppets are built. */
const ROD = 0.23;
/** Where the card tears. */
const WAIST = 0.78;
/** How the double folds up and nods, how long before its end it begins to lean, and how long its fall takes, ticks. */
const RISE = 6;
const NOD = 14;
const LAST_SECOND = 60;
const FALL = 34;
/** Half a turn of a card as the two change places, and how long torn halves take to the floor. */
const TURN = 6;
const DROP = 22;
/** How far the animals turn toward whoever watches from her side. */
const SHOW = (40 * Math.PI) / 180;
/** How far the card double turns from the foe toward whoever watches: flat at them it would be a stick from the side. */
const TURNED = (62 * Math.PI) / 180;

type Points = readonly (readonly [number, number])[];

/* Painted card. */

/** A flat field of card facing +z, `back` behind it, with a pale rim where `rim` says how wide. */
function field(b: MeshBuilder, points: Points, color: number, z: number, back: number | null, rim = 0, holes: readonly Points[] = []): void {
  const skin = rigid(0);
  const loops = [points, ...holes].map((loop, i) => {
    const turned = loop.map(([x, y]) => new Vector2(x, y));
    return ShapeUtils.isClockWise(turned) === (i === 0) ? turned.reverse() : turned;
  });
  const all = loops.flat();
  const tris = ShapeUtils.triangulateShape(loops[0]!, loops.slice(1));
  const front = all.map((p) => b.vertex(v(p.x, p.y, z), color, skin));
  for (const [i, j, k] of tris) b.tri(front[i!]!, front[j!]!, front[k!]!);
  if (back !== null) {
    const behind = all.map((p) => b.vertex(v(p.x, p.y, -z - 0.004), back, skin));
    for (const [i, j, k] of tris) b.tri(behind[i!]!, behind[k!]!, behind[j!]!);
  }
  if (rim <= 0) return;
  for (const loop of loops) {
    loop.forEach((p, i) => {
      const q = loop[(i + 1) % loop.length]!;
      // Inward of a loop that turns as these do.
      const n = new Vector2(-(q.y - p.y), q.x - p.x).normalize().multiplyScalar(rim);
      const put = (s: Vector2): number => b.vertex(v(s.x, s.y, z + 0.002), C.rim, skin);
      b.quad(put(p), put(q), put(q.clone().add(n)), put(p.clone().add(n)));
    });
  }
}

const circle = (x: number, y: number, r: number, n = 16): [number, number][] => circleOutline(r, n).map((p) => [p.x + x, p.y + y]);

/** One of her animals as it is on her rods, `size` times as large, its feet at (x, y), looking `way` along x. */
function animal(b: MeshBuilder, what: Puppet, x: number, y: number, size: number, way: 1 | -1, z: number, back: number | null): void {
  const at = (points: Points): [number, number][] => points.map(([u, h]) => [x + way * u * size, y + h * size]);
  for (const piece of what.pieces) {
    field(b, at(piece.outline), C.card, z + piece.layer * 0.0015, back, 0.006, piece.holes?.map(at));
  }
  const [u, h, r] = what.eye;
  field(b, circle(x + way * u * size, y + h * size, r * size, 10), C.stageLight, z + 0.006, null);
}

/** The line along which it tears, from her right to her left. */
const TEAR: Points = [[-0.3, 0.8], [-0.19, 0.74], [-0.09, 0.83], [0.02, 0.75], [0.1, 0.82], [0.2, 0.73], [0.3, 0.79]];

/** Her coat and legs below the tear, as they stand on the floor. */
const low: Piece = {
  bones: 1,
  build(b) {
    for (const [leg, foot] of [[[[-0.17, 0.62], [-0.03, 0.62], [-0.08, 0.34], [-0.13, 0.08], [-0.22, 0.08], [-0.18, 0.36]], -0.2],
      [[[0.02, 0.62], [0.16, 0.62], [0.21, 0.36], [0.24, 0.08], [0.15, 0.08], [0.11, 0.34]], 0.21]] as const) {
      field(b, leg, C.grey, 0.002, BOARD, 0.008);
      for (let k = 0; k < 5; k++) {
        const y = 0.14 + k * 0.09;
        const x = foot * (1 - y / 0.9) + (foot > 0 ? 0.075 : -0.075) * (y / 0.62);
        field(b, [[x - 0.042, y], [x + 0.042, y + 0.008], [x + 0.042, y + 0.032], [x - 0.042, y + 0.024]], C.greyDeep, 0.004, null);
      }
      field(b, [[foot - 0.07, 0], [foot + 0.09, 0], [foot + 0.08, 0.06], [foot, 0.095], [foot - 0.065, 0.075]], C.felt, 0.006, BOARD, 0.007);
    }
    field(b, [...TEAR, [0.33, 0.52], [0.3, 0.46], [0.12, 0.5], [0.02, 0.62], [-0.08, 0.5], [-0.28, 0.46], [-0.32, 0.52]], C.red, 0.008, BOARD, 0.012);
    field(b, [[-0.31, 0.53], [-0.09, 0.56], [-0.09, 0.515], [-0.29, 0.475]], C.gold, 0.01, null);
    field(b, [[0.12, 0.555], [0.31, 0.525], [0.3, 0.475], [0.12, 0.512]], C.gold, 0.01, null);
    for (const x of [-0.26, -0.17, 0.17, 0.26]) field(b, [[x - 0.008, 0.49], [x + 0.008, 0.49], [x + 0.022, 0.41], [x - 0.022, 0.41]], C.goldDeep, 0.012, BOARD);
  },
};

/** From the tear up: coat, arms, face, hair with the chalk streak, spectacles, and the two animals. About the waist. */
const high: Piece = {
  bones: 1,
  build(b) {
    const lift = (points: Points): [number, number][] => points.map(([x, y]) => [x, y - WAIST]);
    const paint = (points: Points, color: number, z: number, back: number | null = null, rim = 0, holes: readonly Points[] = []): void =>
      field(b, lift(points), color, z, back, rim, holes.map(lift));
    paint([...TEAR, [0.17, 0.92], [0.15, 1.12], [0.07, 1.2], [-0.07, 1.2], [-0.15, 1.12], [-0.17, 0.92]], C.red, 0.008, BOARD, 0.012);
    paint([[-0.025, 0.84], [0.025, 0.84], [0.05, 1.18], [-0.05, 1.18]], C.top, 0.011);
    paint([[-0.04, 0.86], [-0.024, 0.86], [-0.048, 1.18], [-0.066, 1.17]], C.gold, 0.013);
    paint([[0.024, 0.86], [0.04, 0.86], [0.066, 1.17], [0.048, 1.18]], C.gold, 0.013);
    // Her two arms, one down to the dog and one up to the heron.
    paint([[0.11, 1.14], [0.19, 1.06], [0.33, 0.84], [0.27, 0.8], [0.15, 0.97], [0.08, 1.05]], C.redDeep, 0.016, BOARD, 0.008);
    paint([[-0.11, 1.15], [-0.25, 1.09], [-0.34, 1.2], [-0.3, 1.26], [-0.22, 1.18], [-0.1, 1.05]], C.redDeep, 0.016, BOARD, 0.008);
    paint(circle(0.31, 0.81, 0.034), C.skin, 0.019, BOARD);
    paint(circle(-0.32, 1.23, 0.034), C.skin, 0.019, BOARD);
    // Hair behind, face, fringe.
    paint([[-0.17, 1.27], [-0.19, 1.43], [-0.11, 1.55], [0.04, 1.58], [0.15, 1.51], [0.19, 1.37], [0.17, 1.22], [0.09, 1.29], [-0.09, 1.3]], C.hair, 0.01, C.hair, 0.008);
    paint([[-0.105, 1.42], [0.105, 1.42], [0.105, 1.31], [0.055, 1.235], [0, 1.2], [-0.055, 1.235], [-0.105, 1.31]], C.skin, 0.022);
    paint([[-0.14, 1.41], [-0.1, 1.51], [0.05, 1.53], [0.14, 1.44], [0.12, 1.36], [0.06, 1.43], [0.02, 1.39], [-0.05, 1.44], [-0.11, 1.38]], C.hair, 0.025);
    paint([[0.03, 1.44], [0.07, 1.43], [0.13, 1.5], [0.1, 1.54]], C.chalk, 0.028);
    for (const s of [1, -1]) {
      paint(circle(s * 0.052, 1.345, 0.043), C.brass, 0.028, null, 0, [circle(s * 0.052, 1.345, 0.034)]);
      paint(circle(s * 0.052, 1.343, 0.011, 8), C.hair, 0.03);
    }
    paint([[-0.012, 1.355], [0.012, 1.355], [0.012, 1.364], [-0.012, 1.364]], C.brass, 0.03);
    paint([[-0.028, 1.268], [0, 1.258], [0.03, 1.272], [0, 1.264]], C.redDeep, 0.026);
    // The rods and the animals on them.
    paint([[0.305, 0.8], [0.317, 0.8], [0.34, 0.96], [0.328, 0.96]], C.pale, 0.02, BOARD);
    animal(b, DOG, 0.34, 0.94 - WAIST, 0.95, 1, 0.032, BOARD);
    paint([[-0.326, 1.23], [-0.314, 1.23], [-0.33, 1.4], [-0.342, 1.4]], C.pale, 0.02, BOARD);
    animal(b, HERON, -0.34, 1.37 - WAIST, 0.9, 1, -0.006, BOARD);
  },
};

/** The wooden foot behind it and the strut up to its back, from the floor under it. */
const stand: Piece = {
  bones: 1,
  build(b) {
    const skin = rigid(0);
    rod(b, v(-0.28, 0.022, -0.02), v(0.28, 0.022, -0.02), 0.022, 0.022, C.wood, skin, 6);
    rod(b, v(0, 0.022, -0.02), v(0, 0.022, -0.34), 0.022, 0.022, C.woodDeep, skin, 6);
    rod(b, v(0, 0.022, -0.32), v(0, 0.72, -0.03), 0.018, 0.018, C.wood, skin, 6);
  },
};

/** A card with no picture on it, the shape of her. */
const plain: Piece = {
  bones: 1,
  build(b) {
    field(b, [[-0.14, 0], [0.14, 0], [0.3, 0.48], [0.17, 0.92], [0.13, 1.15], [0.18, 1.35], [0.13, 1.52], [0, 1.58], [-0.14, 1.5], [-0.18, 1.34],
      [-0.12, 1.15], [-0.17, 0.92], [-0.3, 0.48]], BOARD, 0.004, BOARD_PALE, 0.022);
  },
};

/** The short version's two, large, their feet at the bone. */
const bigDog: Piece = { bones: 1, build: (b) => animal(b, DOG, 0, 0, 2.3, 1, 0.006, C.card) };
const bigHeron: Piece = { bones: 1, build: (b) => animal(b, HERON, 0, 0, 2.0, 1, 0.006, C.card) };

const PALE = new Color(0xf4efdc);
const FLAME = new Color(0xffa838);
const HEART = new Color(0xfff2c0);

export interface NellProps extends Props {
  triangles: number;
  draws: number;
  bones: number;
}

/** Her two puppets are the added bones that hang on her hands: the heron on the left, the dog on the right. */
export function puppetBones(skinBones: readonly Bone[], handL: Bone['parent'], handR: Bone['parent']): [heron: Bone, dog: Bone] {
  const on = (hand: Bone['parent']): Bone => skinBones.find((bone, i) => i >= RIG_BONES && bone.parent === hand && bone.children.length === 0)!;
  return [on(handL), on(handR)];
}

export function nellProps(model: FighterModel): NellProps {
  const { handL, handR, head, hips } = model.bones;
  const puppets = puppetBones(rigOf(model).rig.skinBones, handL, handR);
  const builtAt = puppets.map((bone) => bone.position.clone());
  /** +1 for the heron, which looks to her left as built; -1 for the dog. */
  const SIDE = [1, -1] as const;

  /** The bones of the first, second, third and little finger of her right hand, from the knuckle out. */
  const rigged = rigOf(model).rig.bones as Bone[] | undefined;
  const fingers = rigged ? [1, 2, 3, 4].map((f) => [0, 1, 2].map((s) => rigged[fingerBone('R', f, s)]!)) : null;

  /** The middle of each lens, in the head's own space. */
  model.root.updateWorldMatrix(true, true);
  const chin = v(0, HEAD.chinY, 0);
  const lensAt = (s: number): Vector3 => designOf('nell') === THIMBLE
    ? place(s * RIM.x, RIM.h, RIM.z + 0.02)
    : v(s * 0.162 * HEAD.height, HEAD.chinY + 0.378 * HEAD.height, headPoint(HEAD, 0.38, 0).z + 0.011).sub(chin).multiplyScalar(HEAD.scale).add(chin);
  const lenses = [1, -1].map((s) => head.worldToLocal(model.root.localToWorld(lensAt(s))));

  const kit = createParts([low, high, stand, plain, plain, bigDog, bigHeron], INK);
  const [legs, torso, foot, turningHere, turningThere, dogCard, heronCard] = kit.bones as [Bone, Bone, Bone, Bone, Bone, Bone, Bone];
  const light = createLight(700, 'add', 2);
  const root = new Group();
  root.add(kit.root, light.mesh);
  // Card on the floor: it throws a shadow as anything does, the light does not.
  light.mesh.castShadow = false;
  root.visible = false;

  /** Where the picture was last drawn from. */
  const watcher = new Vector3();
  let watched = false;
  kit.root.traverse((o) => {
    if ((o as Mesh).isMesh) {
      o.onBeforeRender = (_renderer, _scene, camera) => {
        watcher.setFromMatrixPosition(camera.matrixWorld);
        watched = true;
      };
    }
  });

  /** `yaw` turned from the foe toward the watcher, for a card that stands at (x, z). */
  function shownYaw(x: number, z: number, yaw: number): number {
    if (!watched) return yaw;
    const off = Math.atan2(watcher.x - x, watcher.z - z) - yaw;
    return yaw + Math.max(-TURNED, Math.min(TURNED, Math.atan2(Math.sin(off), Math.cos(off))));
  }

  const turn = new Quaternion();
  const goal = new Quaternion();
  const spare = new Quaternion();
  const rootTurn = new Quaternion();
  const basis = new Matrix4();
  const built = new Matrix4();
  const nose = new Vector3();
  const up = new Vector3();
  const side = new Vector3();
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const d = new Vector3();
  const UP = new Vector3(0, 1, 0);

  /* What the double was when last drawn: the state says only that it is there. */
  let was = 0;
  let wasX = 0;
  let wasZ = 0;
  let wasFacing = 0;
  let wasMeX = 0;
  let wasMeZ = 0;
  let fellAt = -1000;
  let tornAt = -1000;
  let letGoAt = -1000;
  let swapAt = -1000;
  /** From the torn double toward whoever struck it. */
  let hitX = 0;
  let hitZ = 1;

  /** How far the puppets have gone over to the way they are held now. */
  let held = 0;
  /** In an ultimate: what has been seen of it tells the two versions and the two ear signs apart. */
  let wound = false;
  let dark = false;
  let started = false;
  const home = new Vector3();
  let homeYaw = 0;

  /* The puppets. */

  /** Turns a puppet the share `k` of the way to where, in her own space, it looks along `nose` and stands along `up`. */
  function hold(i: 0 | 1, k: number): void {
    const bone = puppets[i];
    const parent = bone.parent!;
    model.root.getWorldQuaternion(rootTurn);
    parent.getWorldQuaternion(spare);
    basis.makeBasis(nose, up, side.crossVectors(nose, up));
    built.makeBasis(a.set(SIDE[i], 0, 0), b.set(0, 0, 1), c.crossVectors(a, b)).transpose();
    goal.setFromRotationMatrix(basis.multiply(built));
    goal.premultiply(rootTurn).premultiply(spare.invert());
    bone.quaternion.slerp(goal, k);
  }

  /** Reads how a puppet hangs now into `nose` and `up`, in her own space. */
  function read(i: 0 | 1): void {
    const bone = puppets[i];
    bone.updateWorldMatrix(true, false);
    bone.getWorldQuaternion(turn);
    model.root.getWorldQuaternion(rootTurn);
    turn.premultiply(rootTurn.invert());
    nose.set(SIDE[i], 0, 0).applyQuaternion(turn);
    up.set(0, 0, 1).applyQuaternion(turn);
  }

  /** Flat toward whoever stands before her, upright. */
  function faceFront(i: 0 | 1, k: number): void {
    read(i);
    nose.set(nose.x * SIDE[i] >= -0.2 ? SIDE[i] : -SIDE[i], 0, 0);
    up.copy(UP);
    hold(i, k);
  }

  /** Turned about the upright toward the line of the fight, as far as `SHOW`: a card on edge is a stick. */
  function showSide(i: 0 | 1, k: number): void {
    read(i);
    const off = Math.atan2(nose.x, nose.z);
    const to = Math.abs(off) <= Math.PI / 2 ? 0 : Math.PI * Math.sign(off);
    const by = Math.max(-SHOW, Math.min(SHOW, to - off)) * k;
    goal.setFromAxisAngle(UP, by);
    nose.applyQuaternion(goal);
    up.applyQuaternion(goal);
    hold(i, 1);
  }

  /** The one that strikes dips its nose the way the blow goes. */
  function nod(i: 0 | 1, k: number): void {
    read(i);
    side.crossVectors(nose, up).normalize();
    goal.setFromAxisAngle(side, -0.65 * k);
    nose.applyQuaternion(goal);
    up.applyQuaternion(goal);
    hold(i, 1);
  }

  /** Lays a puppet flat at a place of her own space, its nose along (x, z). */
  function lay(i: 0 | 1, at: Vector3, x: number, z: number, k: number): void {
    const bone = puppets[i];
    model.root.localToWorld(d.copy(at));
    bone.parent!.worldToLocal(d);
    bone.position.lerp(d, k);
    read(i);
    nose.set(x, 0, z).normalize();
    // Laid back on what carries it, not quite flat: wholly flat it is a line to whoever looks from the side.
    up.set(-nose.z * SIDE[i] * 0.66, 0.75, nose.x * SIDE[i] * 0.66);
    hold(i, k);
  }

  function restorePuppets(): void {
    for (let i = 0; i < 2; i++) puppets[i]!.position.copy(builtAt[i]!);
  }

  function strikes(me: FighterState, tick: number): void {
    const def = me.move && me.action === 'attack' ? FIGHTERS.nell.moves[me.move] : undefined;
    if (!def || me.move === 'special') return;
    const since = tick - def.startup;
    if (since < 0 || since >= 9) return;
    const k = 1 - since / 9;
    model.root.worldToLocal(puppets[0].getWorldPosition(a));
    const heron = a.z;
    model.root.worldToLocal(puppets[1].getWorldPosition(a));
    if (heron > a.z - 0.2) nod(0, k);
    if (a.z > heron - 0.2) nod(1, k);
  }

  function animals(me: FighterState, tick: number, dt: number): void {
    restorePuppets();
    const lost = me.action === 'lose';
    const flat = me.action === 'down' || (me.fallen ?? 0) > 0;
    const shown = me.action === 'guard' || me.action === 'guardHit' || me.action === 'perfectGuard' || me.action === 'slip'
      || (me.action === 'attack' && (me.move === 'special' || me.move === 'slam'));
    held = damp(held, lost || flat || shown ? 1 : 0, 20, dt);
    if (held > 0.01) {
      for (let k = 0; k < 2; k++) {
        const i = k as 0 | 1;
        if (flat) {
          model.root.worldToLocal(hips.getWorldPosition(c));
          c.set(c.x + SIDE[i] * 0.55, 0.04, c.z + SIDE[i] * 0.15);
          lay(i, c, SIDE[i], 0.25, held);
        } else if (lost) {
          model.root.worldToLocal(hips.getWorldPosition(c));
          c.set(c.x + SIDE[i] * 0.1, c.y + 0.02, c.z + 0.2);
          lay(i, c, SIDE[i], 0.5, held);
        } else if (shown) showSide(i, held);
      }
    }
    strikes(me, tick);
  }

  /* The double. */

  /**
   * Stands the two parts of the card at (x, z), turned by `yaw`, leaning `lean` back from upright, at `size`. The wooden
   * foot stays on the floor under it.
   */
  function card(x: number, z: number, yaw: number, lean: number, size: number, narrow = 1): void {
    const back = -Math.sin(lean) * WAIST;
    setPart(legs, x, 0.03, z, size, yaw, -lean);
    setPart(torso, x + Math.sin(yaw) * back * size, 0.03 + Math.cos(lean) * WAIST * size, z + Math.cos(yaw) * back * size, size, yaw, -lean);
    setPart(foot, x, 0, z, lean < 0.5 ? size : 0, yaw);
    if (size > 0) legs.scale.x = torso.scale.x = size * narrow;
  }

  function noCard(): void {
    hidePart(legs);
    hidePart(torso);
    hidePart(foot);
  }

  /** The two halves hanging round what struck them, `drop` of the way to the floor. */
  function halves(x: number, z: number, since: number, drop: number): void {
    const yaw = shownYaw(x, z, Math.atan2(hitX, hitZ));
    const bent = smoothstep(clamp01(since / 3));
    const fall = drop * drop;
    const size = 1 - smoothstep(clamp01((drop - 0.75) / 0.25));
    // Drawn toward the one who struck, and folded over what is in them.
    const near = 0.28 * bent;
    const tx = x + hitX * near;
    const tz = z + hitZ * near;
    const height = 1.02;
    // Torn apart: the upper half flops over the arm head down, the lower one hangs under it. Both keep their picture
    // toward the watcher, so they droop in the plane of the card.
    const way = Math.cos(yaw) * hitX - Math.sin(yaw) * hitZ >= 0 ? 1 : -1;
    setPart(torso, tx - hitX * 0.16 * bent, lerp(lerp(WAIST, 1.2, bent), 0.05, fall), tz - hitZ * 0.16 * bent, size, yaw,
      -Math.PI / 2 * fall, way * (2.25 * bent + drop));
    setPart(legs, tx - hitX * 0.04, lerp(lerp(0, height - WAIST - 0.06, bent), 0.03, fall), tz - hitZ * 0.04, size, yaw - 0.3 * drop,
      lerp(-0.25 * bent, -Math.PI / 2, drop), -way * (0.35 * bent + drop * 0.6));
    hidePart(foot);
  }

  function double(now: MatchState, i: PlayerIndex, ticks: number): void {
    const me = now.fighters[i];
    const foe = now.fighters[i === 0 ? 1 : 0];
    const count = me.doubleTicks;
    const playing = now.phase === 'fight' || now.phase === 'ultWindow';
    const out = (me.fallen ?? 0) > 0;
    hidePart(turningHere);
    hidePart(turningThere);

    if (count > 0) {
      if (was > 0 && count <= was && Math.hypot(me.doubleX - wasX, me.doubleZ - wasZ) > 0.05) swapAt = ticks;
      else if (count > was && me.action === 'perfectGuard') swapAt = ticks;
      if (count > was) fellAt = tornAt = -1000;
    } else if (was > 0 && playing && !out) {
      // Its time was up, or something met it.
      if (was <= 3) fellAt = ticks;
      else {
        tornAt = ticks;
        letGoAt = -1000;
        const dx = foe.x - wasX;
        const dz = foe.z - wasZ;
        const far = Math.hypot(dx, dz) || 1;
        hitX = dx / far;
        hitZ = dz / far;
      }
    }
    if (count > 0) {
      wasX = me.doubleX;
      wasZ = me.doubleZ;
      wasFacing = me.doubleFacing;
    }
    was = count;
    if (!playing) fellAt = tornAt = swapAt = -1000;

    const swapped = ticks - swapAt;
    if (count > 0) {
      // From the state, so that it folds up the same whenever it is drawn.
      const age = DOUBLE_TICKS - count;
      let lean = 0;
      if (age < RISE) lean = (1 - smoothstep(clamp01(age / RISE))) * (Math.PI / 2);
      else if (age < NOD) lean = -0.17 * Math.sin(((age - RISE) / (NOD - RISE)) * Math.PI);
      if (count <= LAST_SECOND) {
        const worn = 1 - count / LAST_SECOND;
        lean += 0.24 * worn + 0.035 * worn * Math.sin(ticks * 0.9);
      }
      let yaw = shownYaw(me.doubleX, me.doubleZ, me.doubleFacing);
      if (swapped >= 0 && swapped < TURN) {
        // It comes round from its plain back to her face.
        yaw += Math.PI * (1 - swapped / TURN);
        lean = 0;
      }
      card(me.doubleX, me.doubleZ, yaw, lean, 1);
    } else if (ticks - fellAt < FALL && !out) {
      const since = ticks - fellAt;
      // Over on its back, one bounce, and folded away.
      const lean = since < 14 ? 0.24 + (Math.PI / 2 - 0.24) * (since / 14) ** 2
        : Math.PI / 2 - 0.3 * Math.sin(clamp01((since - 14) / 10) * Math.PI);
      card(wasX, wasZ, shownYaw(wasX, wasZ, wasFacing), lean, 1 - smoothstep(clamp01((since - 24) / (FALL - 24))));
    } else if (tornAt >= 0 && !out) {
      if (letGoAt < 0 && (foe as SimFighter).caught === 0 && ticks - tornAt >= 2) letGoAt = ticks;
      const drop = letGoAt < 0 ? 0 : (ticks - letGoAt) / DROP;
      if (drop >= 1) {
        tornAt = -1000;
        noCard();
      } else halves(wasX, wasZ, ticks - tornAt, drop);
    } else noCard();

    // Where she now stands, the card that stood there turns on its edge and is gone.
    if (playing && swapped >= 0 && swapped < TURN) {
      const k = swapped / TURN;
      setPart(turningHere, me.x, me.y, me.z, 1, me.facing + Math.PI / 2 + Math.PI * k);
      turningHere.scale.x = 1 - smoothstep(clamp01((k - 0.6) / 0.4));
      // And where she stood, the plain back of what comes round.
      setPart(turningThere, wasMeX, 0, wasMeZ, k < 0.5 ? 1 : 0, me.facing + Math.PI * k);
    }
    if (swapped >= TURN || swapped < 0) {
      wasMeX = me.x;
      wasMeZ = me.z;
    }
  }

  function finishFrame(): void {
    light.end();
    let any = light.mesh.visible;
    for (let k = 0; k < kit.bones.length; k++) if (partShown(kit.bones[k]!)) any = true;
    root.visible = any;
  }

  function update(prev: MatchState, now: MatchState, i: PlayerIndex, alpha: number, dt: number): void {
    const me = now.fighters[i];
    const before = prev.fighters[i];
    const ticks = prev.tick + alpha * (now.tick - prev.tick);
    const tick = me.action === before.action && me.move === before.move ? lerp(before.actionTick, me.actionTick, alpha) : me.actionTick;
    light.begin();
    hidePart(dogCard);
    hidePart(heronCard);
    model.root.updateWorldMatrix(true, true);
    animals(me, tick, dt);
    double(now, i, ticks);
    finishFrame();
  }

  /* The ultimate. */

  /** A pale line round a puppet's card, as if a little light caught its edge. */
  function rim(i: 0 | 1, strength: number): void {
    const bone = puppets[i];
    bone.updateWorldMatrix(true, false);
    d.set(0, 1, 0).transformDirection(bone.matrixWorld);
    for (const piece of (i === 0 ? HERON : DOG).pieces) {
      const points = piece.outline;
      for (let k = 0; k < points.length; k++) {
        const [u, h] = points[k]!;
        const [u2, h2] = points[(k + 1) % points.length]!;
        bone.localToWorld(a.set(SIDE[i] * u, 0, ROD + h));
        bone.localToWorld(b.set(SIDE[i] * u2, 0, ROD + h2));
        side.subVectors(b, a).cross(d).normalize();
        band(light, a, b, side, 0.022, 0.022, PALE, strength, strength);
      }
    }
  }

  function gleam(strength: number): void {
    head.updateWorldMatrix(true, false);
    model.root.getWorldQuaternion(rootTurn);
    nose.set(1, 0, 0).applyQuaternion(rootTurn);
    for (let s = 0; s < 2; s++) {
      head.localToWorld(c.copy(lenses[s]!));
      for (let k = 0; k < 14; k++) {
        const p = (k / 14) * Math.PI * 2;
        const q = ((k + 1) / 14) * Math.PI * 2;
        a.copy(c).addScaledVector(nose, Math.cos(p) * 0.036).addScaledVector(UP, Math.sin(p) * 0.036);
        b.copy(c).addScaledVector(nose, Math.cos(q) * 0.036).addScaledVector(UP, Math.sin(q) * 0.036);
        side.subVectors(a, c).normalize();
        band(light, a, b, side, 0.008, 0.008, PALE, strength, strength);
      }
    }
  }

  /** In front of the shut curtain: a thin line of light over her hair, on the side away from it, and her spectacles. */
  function edge(k: number): void {
    head.getWorldPosition(c);
    c.y += 0.105;
    model.root.getWorldQuaternion(rootTurn);
    // Across the view of whoever stands before her and a little to her right.
    side.set(0.9, 0, 0.44).applyQuaternion(rootTurn);
    for (let n = 0; n < 14; n++) {
      const p = 0.9 + (n / 14) * 2.6;
      const q = 0.9 + ((n + 1) / 14) * 2.6;
      a.copy(c).addScaledVector(side, Math.cos(p) * 0.152).addScaledVector(UP, Math.sin(p) * 0.152);
      b.copy(c).addScaledVector(side, Math.cos(q) * 0.152).addScaledVector(UP, Math.sin(q) * 0.152);
      nose.subVectors(a, c).normalize();
      const at = (m: number): number => k * Math.sin((m / 14) * Math.PI);
      band(light, a, b, nose, 0.007, 0.007, PALE, at(n), at(n + 1));
    }
    gleam(1.7 * k);
    // A breath of warm light on her face, for the little smile.
    nose.set(-0.44, 0, 0.9).applyQuaternion(rootTurn);
    c.addScaledVector(nose, 0.2);
    disc(light, c, side, UP, 0.22, FLAME, 0.08 * k);
  }

  /**
   * Her first two fingers, `open` of the way apart: they cut. The pose holds up the first and the little one, so the
   * middle one is put out as the first is, and the little one curled as the third.
   */
  function scissor(open: number): void {
    if (!fingers) return;
    const [index, middle, ring, little] = fingers;
    for (let k = 0; k < 3; k++) {
      middle![k]!.quaternion.copy(index![k]!.quaternion);
      little![k]!.quaternion.copy(ring![k]!.quaternion);
    }
    index![0]!.updateWorldMatrix(true, true);
    middle![0]!.updateWorldMatrix(true, true);
    index![0]!.getWorldPosition(a);
    index![1]!.getWorldPosition(b).sub(a);
    side.copy(a).sub(middle![0]!.getWorldPosition(c));
    // Turning about this moves the first finger away from the middle one.
    nose.crossVectors(b, side).normalize();
    const angle = 0.34 * open - 0.05;
    for (let k = 0; k < 2; k++) {
      const bone = (k === 0 ? index! : middle!)[0]!;
      bone.parent!.getWorldQuaternion(spare);
      goal.setFromAxisAngle(nose, k === 0 ? angle : -angle).multiply(spare);
      bone.quaternion.premultiply(spare.invert().multiply(goal));
    }
  }

  /** Lets a puppet hang from her fist, behind her, out of the way of her face. */
  function hang(i: 0 | 1): void {
    read(i);
    nose.set(SIDE[i], 0, 0);
    up.set(0, -0.8, -0.6);
    hold(i, 1);
  }

  /** The little flame in the hollow of her hand, a finger high, and its light on her face. */
  function flame(t: number): void {
    const size = smoothstep(clamp01((t - 0.22) / 0.1)) * (t < 0.72 ? 1 : 0);
    if (size <= 0) return;
    // Blown, it lies over before it goes.
    const blown = clamp01((t - 0.66) / 0.06);
    handR.getWorldPosition(a);
    a.y += 0.05;
    model.root.getWorldQuaternion(rootTurn);
    nose.set(0, 0, 1).applyQuaternion(rootTurn);
    side.set(1, 0, 0).applyQuaternion(rootTurn);
    b.copy(a).addScaledVector(nose, 0.09 * blown);
    b.y += (0.12 + 0.012 * Math.sin(t * 160)) * size * (1 - 0.6 * blown);
    band(light, a, b, nose, 0.028 * size, 0.003, FLAME, 1.7, 0.3);
    band(light, a, b, side, 0.028 * size, 0.003, FLAME, 1.7, 0.3);
    c.copy(a).lerp(b, 0.45);
    band(light, a, c, nose, 0.014 * size, 0.003, HEART, 1.6, 0.4);
    disc(light, a, nose, UP, 0.16 * size, FLAME, 0.35);
    disc(light, a, side, UP, 0.16 * size, FLAME, 0.35);
    head.getWorldPosition(c);
    c.addScaledVector(nose, 0.16);
    disc(light, c, side, UP, 0.24, FLAME, 0.16 * size);
    disc(light, c, nose, UP, 0.24, FLAME, 0.16 * size);
  }

  /** A place `f` along and `r` right of where she began the short one. */
  const onStage = (f: number, r: number, out: Vector3): Vector3 => out.set(
    home.x + Math.sin(homeYaw) * f - Math.cos(homeYaw) * r, 0, home.z + Math.cos(homeYaw) * f + Math.sin(homeYaw) * r,
  );

  /** The short version: her double shut like a lid, the card dog and heron, the double flat at last. */
  function short(name: string, t: number): void {
    if (name === 'sign' || (name === 'release' && t < 0.5)) return;
    onStage(WEAK_DOUBLE, 0, c);
    // It faces the foe, a little opened to whoever watches.
    const yaw = homeYaw - 0.45;
    if (name === 'release') {
      const k = t >= 1 ? 1 : clamp01((t - 0.5) / 0.18);
      const risen = smoothstep(clamp01(k / 0.45));
      // Up from the floor on its foot, and on past upright as she pushes it to, like a lid.
      const lid = -0.3 * Math.sin(clamp01((k - 0.45) / 0.55) * Math.PI);
      card(c.x, c.z, yaw, (1 - risen) * (Math.PI / 2) + lid, 1);
    } else if (name === 'strike') {
      // Struck, it is only card: it gives and comes back.
      const hit = t < 0.16 ? Math.sin(clamp01(t / 0.16) * Math.PI) : 0;
      card(c.x, c.z, yaw + 0.25 * hit, 0.42 * hit, 1);
    } else {
      const k = clamp01((t - 0.3) / 0.12);
      card(c.x, c.z, yaw, k * k * (Math.PI / 2), 1 - smoothstep(clamp01((t - 0.75) / 0.2)));
    }
    if (name !== 'strike') return;
    // The dog at the heels, from her side.
    if (t < 0.34) {
      const k = clamp01(t / 0.16);
      onStage(lerp(0.1, WEAK_FOE - 0.34, k * k), 0.12, c);
      setPart(dogCard, c.x, 0.04 + 0.14 * Math.sin(k * Math.PI), c.z, 1 - smoothstep(clamp01((t - 0.24) / 0.1)), homeYaw - Math.PI / 2, 0,
        -0.3 * Math.sin(k * Math.PI));
    }
    // The heron from the other, down on the head.
    if (t >= 0.2 && t < 0.62) {
      const k = clamp01((t - 0.2) / 0.28);
      onStage(lerp(WEAK_FOE + 2.6, WEAK_FOE + 0.42, k * k), 0.1, c);
      setPart(heronCard, c.x, lerp(1.5, 0.62, k * k), c.z, 1 - smoothstep(clamp01((t - 0.52) / 0.1)), homeYaw + Math.PI / 2, 0,
        -0.35 * k);
    }
  }

  function cinematic(name: string, t: number): void {
    if (!started) {
      started = true;
      home.copy(model.root.position);
      homeYaw = model.root.rotation.y;
    }
    if (name === 'charge') wound = true;
    if (name === 'release' && wound) dark = true;
    light.begin();
    for (let k = 0; k < kit.bones.length; k++) hidePart(kit.bones[k]!);
    restorePuppets();
    model.root.updateWorldMatrix(true, true);
    if (dark && name === 'sign') {
      hang(0);
      hang(1);
    } else if (name === 'sign' || name === 'aftermath') {
      const k = name === 'sign' ? smoothstep(clamp01(t / 0.3)) : smoothstep(clamp01(t / 0.2));
      faceFront(0, k);
      faceFront(1, k);
    }
    if (name === 'charge') flame(t);
    if (wound) {
      // In the dark, before the lamp is lit: only the edges of the cards and of her spectacles.
      if (name === 'release' && t < 0.84) {
        const k = smoothstep(clamp01(t / 0.12)) * (1 - smoothstep(clamp01((t - 0.66) / 0.18)));
        rim(0, 1.3 * k);
        rim(1, 1.3 * k);
        gleam(1.3 * k);
      } else if (dark && name === 'sign') {
        // Apart, and shut.
        scissor(smoothstep(clamp01((t - 0.55) / 0.08)) * (1 - smoothstep(clamp01((t - 0.76) / 0.05))));
        edge(smoothstep(clamp01(t / 0.4)));
      }
    } else short(name, t);
    finishFrame();
  }

  function reset(): void {
    restorePuppets();
    for (let k = 0; k < kit.bones.length; k++) hidePart(kit.bones[k]!);
    light.begin();
    light.end();
    root.visible = false;
    was = 0;
    held = 0;
    fellAt = tornAt = letGoAt = swapAt = -1000;
    wound = dark = started = false;
  }

  return {
    objects: [root],
    triangles: kit.triangles + light.triangles,
    draws: kit.draws + 1,
    bones: kit.bones.length,
    update,
    cinematic,
    reset,
    dispose() {
      kit.dispose();
      light.mesh.geometry.dispose();
      (light.mesh.material as ShaderMaterial).dispose();
      root.removeFromParent();
    },
  };
}
