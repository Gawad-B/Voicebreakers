/** Quill's two kites beside the shoulders, the lines from the reel on the glove, and the ring under a second jump. */
import { Matrix4, Vector2, Vector3, type Bone } from 'three';
import { QUILL_COLOURS as C } from '../../characters/quill/colours';
import { rigid } from '../../characters/meshBuilder';
import { extrude, rod, torus, v } from '../../characters/shapes';
import type { FighterModel } from '../../core/contracts';
import { clamp01, easeInCubic, easeOutCubic, lerp, smoothstep } from '../../core/math';
import type { FighterState, MatchState, PlayerIndex, ProjectileState } from '../../core/types';
import type { SimFighter } from '../../sim/state';
import { KITE_BACK_TICKS } from '../../sim/traits/quill';
import { DIVES, weakTick } from '../director/quill';
import type { Props } from '../roster/types';
import { createParts, hidePart, partShown, type Piece } from '../scenery/kit';
import { stretch, threadPiece } from '../scenery/quill';

/** The dark edge that makes a kite stand out before every arena. */
const INK = 0x120a22;
const LIT = -0.55;
/** A kite's own units: its middle, its top and its lower corner. */
const TOP = 0.25;
const BOTTOM = -0.31;
const HALF = 0.19;
const CROSS = 0.08;
const SIZE = 1.15;
const TAILS = 4;
/** Metres of one piece of tail, at size 1. */
const TAIL = 0.15;
const LINE = 8;
const THICK = 0.0045;
/** The clocks in this many ticks: the kite glides in from above. */
const GLIDE_IN = 20;
/** Ticks a spent kite takes to sail off. */
const SAIL = 30;
const UNDER_FOOT = 8;
/** In `memC` of the sim: the second jump has been used. */
const JUMPED = 1;
const FIRST = -1000;
/** A kite at the shoulder faces this far round from the way Quill faces, so that the side camera sees its paper. */
const OPEN = 1.05;
/**
 * Where the two hover beside one who stands for the menus, [to their left, height, forward]: inside what the plates of
 * the select screen leave free, one high on the bare hand's line and one low on the glove's.
 */
const HOVER = [[0.5, 1.72, -0.3], [-0.5, 1.36, -0.35]] as const;
const HOVER_SIZE = 1;

const kitePiece = (paper: number, shade: number): Piece => ({
  bones: 1,
  build(b) {
    const skin = rigid(0);
    const o = v(0, 0, 0);
    const x = v(1, 0, 0);
    const y = v(0, 1, 0);
    const flat = (points: readonly (readonly [number, number])[], color: number, depth: number, z = 0): void => {
      extrude(b, points.map(([px, py]) => new Vector2(px, py)), v(0, 0, z).add(o), x, y, depth, color, skin, LIT);
    };
    flat([[0, TOP], [-HALF, CROSS], [HALF, CROSS]], paper, 0.008);
    flat([[-HALF, CROSS], [0, BOTTOM], [HALF, CROSS]], shade, 0.008);
    // Three swallow-tail notches on each face, growing toward the top.
    for (const side of [-1, 1]) {
      for (const [low, wide, high] of [[-0.135, 0.058, 0.04], [-0.06, 0.09, 0.055], [0.03, 0.125, 0.07]] as const) {
        flat([[0, low], [wide, low + high], [wide, low + high + high * 0.45], [0, low + high * 0.7],
          [-wide, low + high + high * 0.45], [-wide, low + high]], C.white, 0.003, side * 0.0058);
      }
    }
    rod(b, v(0, TOP, 0), v(0, BOTTOM, 0), 0.007, 0.007, C.bamboo, skin, 5);
    rod(b, v(-HALF, CROSS, 0), v(HALF, CROSS, 0), 0.006, 0.006, C.bamboo, skin, 5);
  },
});

/** A piece of tail hanging from its bone's origin, a bow of paper at its end. */
const tailPiece = (bow: number): Piece => ({
  bones: 1,
  build(b) {
    const skin = rigid(0);
    rod(b, v(0, 0, 0), v(0, -TAIL, 0), 0.004, 0.004, C.bamboo, skin, 4, LIT);
    for (const s of [1, -1]) {
      extrude(b, [new Vector2(0, 0), new Vector2(0.055 * s, 0.03), new Vector2(0.044 * s, 0), new Vector2(0.055 * s, -0.03)],
        v(0, -TAIL, 0), v(1, 0, 0), v(0, 1, 0), 0.005, bow, skin, LIT);
    }
  },
});

const ringPiece: Piece = {
  bones: 1,
  build(b) {
    torus(b, v(0, 0, 0), v(1, 0, 0), v(0, 0, 1), 1, 0.05, C.saffron, rigid(0), 24, -1);
  },
};

interface Kite {
  body: Bone;
  tail: readonly Bone[];
  line: readonly Bone[];
  /** Where it is drawn, and how large. */
  at: Vector3;
  size: number;
  /** The joints of its tail, from the kite down. */
  chain: readonly Vector3[];
  /** Where it was last flying, or last was before it came home at a stroke. */
  last: Vector3;
  /** The tick its flight was last seen, and the tick it began to whip home. */
  flewAt: number;
  whippedAt: number;
  clock: number;
}

/** How far the ticks a shot has flown are from those a clock has run, for a clock that runs. */
const apart = (clock: number, flown: number): number => (clock > 0 ? Math.abs(KITE_BACK_TICKS - clock - flown) : Infinity);

export interface QuillProps extends Props {
  triangles: number;
  draws: number;
  bones: number;
  /** Both kites up beside one who stands there alone, outside a fight; `reset` takes them down. */
  hover(tick: number): void;
}

export function quillProps(model: FighterModel): QuillProps {
  const cloth = createParts([
    kitePiece(C.teal, C.tealDeep), kitePiece(C.coral, C.coralDeep),
    ...Array.from({ length: TAILS * 2 }, (_, i) => tailPiece((i < TAILS) === (i % 2 === 0) ? C.coral : C.teal)),
  ], INK);
  const string = createParts([...Array.from({ length: LINE * 2 }, () => threadPiece), ringPiece], null);
  const root = cloth.root;
  root.add(string.root);
  // What hangs in the air needs no dark patch on the floor.
  root.userData['still'] = true;
  root.visible = false;

  const kites: readonly Kite[] = [0, 1].map((k) => ({
    body: cloth.bones[k]!,
    tail: cloth.bones.slice(2 + k * TAILS, 2 + (k + 1) * TAILS),
    line: string.bones.slice(k * LINE, (k + 1) * LINE),
    at: new Vector3(),
    size: 0,
    chain: Array.from({ length: TAILS + 1 }, () => new Vector3()),
    last: new Vector3(),
    flewAt: FIRST,
    whippedAt: FIRST,
    clock: 0,
  }));
  const ring = string.bones[LINE * 2]!;

  /** Nothing to follow from: everything is set where it belongs at once. */
  let fresh = true;
  let lastTick = FIRST;
  /** Of an ultimate: whether it is the full one, and where Quill stood and faced when it began. */
  let full = false;
  let begun = false;
  const stood = new Vector3();
  const clocks: [number, number] = [0, 0];
  let turned = 0;

  const glove = new Vector3();
  const head = new Vector3();
  const home = new Vector3();
  const goal = new Vector3();
  const move = new Vector3();
  const nose = new Vector3();
  const face = new Vector3();
  const sideways = new Vector3();
  const p = new Vector3();
  const q = new Vector3();
  const mid = new Vector3();
  const was = new Vector3();
  const end = new Vector3();
  const basis = new Matrix4();

  /** Sets a kite's bone: its top along `up`, its paper as near `front` as that lets it. */
  function place(kite: Kite, up: Vector3, front: Vector3): void {
    if (kite.size <= 0.02) {
      hidePart(kite.body);
      return;
    }
    nose.copy(up).normalize();
    face.copy(front).addScaledVector(nose, -front.dot(nose));
    if (face.lengthSq() < 1e-4) face.set(1, 0, 0).addScaledVector(nose, -nose.x);
    face.normalize();
    sideways.crossVectors(nose, face);
    kite.body.position.copy(kite.at);
    kite.body.quaternion.setFromRotationMatrix(basis.makeBasis(sideways, nose, face));
    kite.body.scale.setScalar(kite.size);
  }

  /** Each joint of the tail follows the one above it, a little behind; `hang` is the way it falls. */
  function trail(kite: Kite, up: Vector3, hang: Vector3, tick: number, dt: number): void {
    if (kite.size <= 0.02) {
      for (let j = 0; j < TAILS; j++) hidePart(kite.tail[j]!);
      return;
    }
    const long = TAIL * kite.size;
    kite.chain[0]!.copy(kite.at).addScaledVector(up, BOTTOM * kite.size);
    const k = fresh || dt <= 0 ? 1 : 1 - Math.exp(-14 * dt);
    for (let j = 1; j <= TAILS; j++) {
      const joint = kite.chain[j]!;
      const above = kite.chain[j - 1]!;
      q.copy(hang);
      q.x += Math.sin(tick * 0.13 - j * 1.3 + kite.at.y * 3) * 0.3;
      q.z += Math.cos(tick * 0.11 - j * 1.1) * 0.15;
      q.normalize().multiplyScalar(long).add(above);
      joint.lerp(q, k);
      // Never longer nor shorter than it is.
      q.subVectors(joint, above);
      if (q.lengthSq() < 1e-8) q.copy(hang);
      joint.copy(above).addScaledVector(q.normalize(), long);
      const bone = kite.tail[j - 1]!;
      bone.position.copy(above);
      bone.quaternion.setFromUnitVectors(mid.set(0, -1, 0), q);
      bone.scale.setScalar(kite.size);
    }
  }

  /** The line from the glove to the kite: slack in peace, taut when it pulls, and never through the head. */
  function lay(kite: Kite, tied: Vector3, sag: number, fx: number, fz: number, thick: number): void {
    if (thick <= 0) {
      for (let s = 0; s < LINE; s++) hidePart(kite.line[s]!);
      return;
    }
    // A copy: what is handed in may be the very point walked along the line below.
    end.copy(tied);
    // Behind and below the straight way, so that a slack one runs round the back.
    mid.addVectors(glove, end).multiplyScalar(0.5);
    mid.y -= sag * 0.9;
    mid.x -= fx * sag * 0.7;
    mid.z -= fz * sag * 0.7;
    was.copy(glove);
    for (let s = 1; s <= LINE; s++) {
      const t = s / LINE;
      p.copy(glove).multiplyScalar((1 - t) ** 2).addScaledVector(mid, 2 * t * (1 - t)).addScaledVector(end, t * t);
      // Eased out behind the head, more the nearer it would pass, so that the line keeps a smooth bend.
      const near = q.subVectors(p, head).length();
      const push = clamp01((0.6 - near) / 0.45) * 0.35;
      p.x -= fx * push;
      p.z -= fz * push;
      p.y = Math.max(0.03, p.y);
      stretch(kite.line[s - 1]!, was, p, thick);
      was.copy(p);
    }
  }

  const shown = (): void => {
    let any = false;
    for (let k = 0; k < cloth.bones.length; k++) if (partShown(cloth.bones[k]!)) any = true;
    for (let k = 0; k < string.bones.length; k++) if (partShown(string.bones[k]!)) any = true;
    root.visible = any;
  };

  const hideAll = (): void => {
    for (let k = 0; k < cloth.bones.length; k++) hidePart(cloth.bones[k]!);
    for (let k = 0; k < string.bones.length; k++) hidePart(string.bones[k]!);
    root.visible = false;
  };

  /**
   * The flying shot that is kite `k`, told from the other by how long each has been out and how long each clock has
   * run.
   */
  function flightOf(now: MatchState, i: PlayerIndex, k: number, clocks: readonly number[]): ProjectileState | null {
    let found: ProjectileState | null = null;
    for (let n = 0; n < now.projectiles.length; n++) {
      const shot = now.projectiles[n]!;
      if (shot.owner !== i || shot.kind !== 'kite') continue;
      const own = apart(clocks[k]!, shot.tick);
      if (own < Infinity && own <= apart(clocks[1 - k]!, shot.tick)) found = shot;
    }
    return found;
  }

  function fight(prev: MatchState, now: MatchState, i: PlayerIndex, alpha: number, dt: number): void {
    const me = now.fighters[i] as SimFighter;
    const then = prev.fighters[i]!;
    const tick = prev.tick + alpha * (now.tick - prev.tick);
    // A new round or match is a cut.
    if (now.tick < lastTick || (now.phase === 'intro' && now.phaseTick < 2) || Math.hypot(me.x - then.x, me.z - then.z) > 2) fresh = true;
    if (fresh) for (const kite of kites) {
      kite.flewAt = kite.whippedAt = FIRST;
      kite.clock = 0;
    }
    lastTick = now.tick;

    const x = lerp(then.x, me.x, alpha);
    const y = lerp(then.y, me.y, alpha);
    const z = lerp(then.z, me.z, alpha);
    const fx = Math.sin(me.facing);
    const fz = Math.cos(me.facing);
    model.bones.handR.getWorldPosition(glove);
    model.bones.head.getWorldPosition(head);

    const action: FighterState['action'] = me.action;
    const t = me.actionTick + alpha;
    const air = me.y > 0.05;
    const folded = action === 'held' || action === 'down' || action === 'getup' || action === 'lose' || action === 'splat'
      || (action === 'launched' && now.phase !== 'fight');
    const glides = action === 'glide';
    const runs = action === 'run' || (action === 'dash' && !air);
    const leaps = action === 'jump' || action === 'fall';
    const hurt = action === 'hit' || action === 'launched' || action === 'guardHit' || action === 'stagger';
    const wins = action === 'win';
    clocks[0] = me.memA ?? 0;
    clocks[1] = me.memB ?? 0;
    // One under the foot at the second jump, one out in front at the dash in the air: the first that is at hand.
    const hand = clocks[0] === 0 ? 0 : clocks[1] === 0 ? 1 : -1;
    const kicked = action === 'jump' && (me.memC & JUMPED) !== 0 && t < UNDER_FOOT + 10;
    const pulled = action === 'dash' && air;

    for (let k = 0; k < 2; k++) {
      const kite = kites[k]!;
      const s = k === 0 ? 1 : -1;
      // Their left is (cos, -sin) of the way they face.
      const lx = fz;
      const lz = -fx;
      const out = glides ? 0.27 : leaps ? 1.02 : runs ? 0.62 : 0.72;
      // One rides higher and nearer, so that a camera at their side still counts two.
      const back = glides ? 0 : (runs ? 0.45 : 0.1) + k * 0.6;
      const high = glides ? 2.55 : (leaps ? 2 : 1.86) - k * 0.3;
      const bob = Math.sin(tick * 0.07 + k * 2.4) * (glides ? 0.015 : 0.05);
      home.set(x + lx * out * s - fx * back, y + high + bob, z + lz * out * s - fz * back);
      if (hurt) {
        home.x += Math.sin(tick * 2.1 + k) * 0.06;
        home.y += Math.cos(tick * 2.7 + k * 2) * 0.05;
      }
      let size = folded ? 0 : SIZE;
      if (wins) {
        const come = smoothstep(clamp01((t - 10) / 30));
        home.lerp(p.set(glove.x + lx * s * 0.2 + fx * 0.05, glove.y + 0.22, glove.z + lz * s * 0.2 + fz * 0.05), come);
        size = lerp(SIZE, 0.65, come);
      }

      const clock = clocks[k]!;
      const shot = flightOf(now, i, k, clocks);
      // Back at a stroke, from wherever it was.
      if (!fresh && clock === 0 && kite.clock > GLIDE_IN) {
        kite.whippedAt = tick;
        if (kite.size <= 0.02) kite.last.copy(kite.at);
      }
      kite.clock = clock;
      const front = face.set(Math.sin(me.facing + s * OPEN), 0.12, Math.cos(me.facing + s * OPEN));
      nose.set(-fx * (runs ? 0.55 : 0.12) + lx * s * (leaps ? 0.45 : 0.14), 1, -fz * (runs ? 0.55 : 0.12) + lz * s * (leaps ? 0.45 : 0.14));
      if (glides) nose.set(lx * s * 0.12, 1, lz * s * 0.12);
      const up = move.copy(nose).normalize();
      // Which way the tail falls.
      goal.set(-fx * (runs ? 1.4 : 0.15), glides ? 1 : leaps && me.vy > 0 ? -1.4 : -1, -fz * (runs ? 1.4 : 0.15));
      let sag = glides || kicked ? 0 : 0.75;
      let thick = folded ? 0 : THICK;

      if (shot) {
        let from = shot;
        for (let n = 0; n < prev.projectiles.length; n++) if (prev.projectiles[n]!.id === shot.id) from = prev.projectiles[n]!;
        kite.at.set(lerp(from.x, shot.x, alpha), lerp(from.y, shot.y, alpha), lerp(from.z, shot.z, alpha));
        kite.last.copy(kite.at);
        kite.flewAt = tick;
        kite.size = SIZE;
        up.set(shot.dirX, shot.dirY, shot.dirZ);
        front.set(-shot.dirZ, 0.9, shot.dirX);
        goal.copy(up).negate();
        sag = 0;
        thick = THICK;
      } else if (clock > GLIDE_IN) {
        // Spent: it sails off up and out of sight.
        const gone = (tick - kite.flewAt) / SAIL;
        if (gone < 1) {
          kite.at.copy(kite.last);
          kite.at.y += easeInCubic(gone) * 7 + gone;
          kite.size = SIZE * (1 - clamp01((gone - 0.6) / 0.4));
        } else kite.size = 0;
        thick = 0;
      } else if (clock > 0) {
        const left = clock / GLIDE_IN;
        kite.at.copy(home);
        kite.at.y += left * left * 5.5;
        kite.size = size * (1 - left * 0.75);
        thick = 0;
      } else if (tick - kite.whippedAt < 7) {
        const s2 = easeOutCubic(clamp01((tick - kite.whippedAt) / 7));
        kite.at.copy(kite.last).lerp(home, s2);
        kite.size = size;
        sag = 0;
      } else {
        if (kicked && k === hand) {
          // Under the foot, then kicked away down and behind.
          const off = clamp01((t - UNDER_FOOT) / 10);
          kite.at.set(x - fx * off * 1.1, y - 0.08 - off * 0.9, z - fz * off * 1.1);
          up.set(fx, 0.1, fz);
          // Tipped to one side, so that a camera beside them sees paper and not an edge.
          front.set(fz * 0.9, 1, -fx * 0.9);
        } else if (pulled && k === hand) {
          p.set(x + fx * 1.7, y + 1.45, z + fz * 1.7);
          if (fresh) kite.at.copy(p);
          else kite.at.lerp(p, 1 - Math.exp(-28 * dt));
          up.set(fx, 0.25, fz);
          goal.set(-fx, -0.1, -fz);
          sag = 0;
        } else if (fresh) kite.at.copy(home);
        // Always a little behind the movement.
        else kite.at.lerp(home, 1 - Math.exp(-(wins || glides ? 20 : 13) * dt));
        kite.size = fresh ? size : lerp(kite.size, size, 1 - Math.exp(-22 * dt));
        if (size === 0 && kite.size < 0.15) kite.size = 0;
      }

      up.normalize();
      place(kite, up, front);
      trail(kite, up, goal.normalize(), tick, dt);
      lay(kite, p.copy(kite.at), sag, fx, fz, kite.size > 0.02 ? thick : 0);
    }

    // The ring the second jump springs from.
    const sprung = action === 'jump' && (me.memC & JUMPED) !== 0 && t < 14;
    if (sprung) {
      // It stays where it was left.
      if (!partShown(ring)) ring.position.set(x, y, z);
      ring.rotation.set(0, 0, 0);
      ring.scale.setScalar(lerp(0.2, 0.62, easeOutCubic(t / 14)));
      ring.scale.y = 1 - t / 14;
    } else hidePart(ring);
    // Down the last half metre on a line from out of the picture.
    if (action === 'intro' && t < 40 && me.y >= 0) {
      p.set(glove.x, glove.y + 7, glove.z);
      stretch(kites[0]!.line[0]!, glove, p, THICK * (1 - clamp01((t - 32) / 8)));
      for (let s = 1; s < LINE; s++) hidePart(kites[0]!.line[s]!);
    }
    fresh = false;
  }

  /** A kite of an ultimate at forward, right, up of the place Quill began it. */
  function local(out: Vector3, f: number, r: number, u: number): Vector3 {
    const fx = Math.sin(turned);
    const fz = Math.cos(turned);
    return out.set(stood.x + fx * f - fz * r, stood.y + u, stood.z + fz * f + fx * r);
  }

  /** Where kite `k` is at `tick` of the short ultimate, and its size. */
  function weakKite(k: number, tick: number, out: Vector3): number {
    const s = k === 0 ? -1 : 1;
    const dive = DIVES[k]!;
    local(out, 0, s * 0.72, 1.72);
    if (tick < 30) return SIZE;
    local(q, 1.6, s * 1.4, 5.2 + k);
    out.lerp(q, easeInCubic(clamp01((tick - 30) / 14)));
    // Down past the foe on the far side from the camera, and on beyond.
    const down = easeInCubic(clamp01((tick - dive + 13) / 13));
    out.lerp(local(q, 6, -0.45, 1.5 - k * 0.4), down);
    out.lerp(local(q, 8.4, -1.2 - k * 0.8, 3 + k * 0.6), easeOutCubic(clamp01((tick - dive) / 12)));
    out.lerp(local(q, 7.9, s * 1.3, 3.6), smoothstep(clamp01((tick - 84) / 14)));
    if (tick < 100) return SIZE * 1.25;
    if (tick < 114) return SIZE * 1.25 * (1 - clamp01((tick - 100) / 12));
    // Gliding in at the shoulders again, where Quill is.
    const back = clamp01((tick - 120) / 20);
    out.copy(model.root.position);
    const fx = Math.sin(model.root.rotation.y);
    const fz = Math.cos(model.root.rotation.y);
    out.x += -fz * s * 0.72 - fx * 0.3;
    out.z += fx * s * 0.72 - fz * 0.3;
    out.y += 1.72 + (1 - easeOutCubic(back)) * 3;
    return SIZE * back;
  }

  function cinematic(pose: string, t: number, dt: number): void {
    // As the one it is done to, they are folded away.
    if (pose === 'victim' || pose === 'victimAir' || pose === 'fall' || pose === 'down') {
      hideAll();
      fresh = true;
      return;
    }
    if (!begun) {
      begun = true;
      stood.copy(model.root.position);
      turned = model.root.rotation.y;
    }
    if (pose === 'charge') full = true;
    hidePart(ring);
    model.bones.handR.getWorldPosition(glove);
    model.bones.head.getWorldPosition(head);
    const fx = Math.sin(model.root.rotation.y);
    const fz = Math.cos(model.root.rotation.y);
    const short = full ? 0 : weakTick(pose, t);
    for (let k = 0; k < 2; k++) {
      const kite = kites[k]!;
      const s = k === 0 ? 1 : -1;
      const yaw = model.root.rotation.y + s * OPEN;
      const up = move.set(0, 1, 0);
      goal.set(0, -1, 0);
      let line = THICK;
      let sag = 0.75;
      home.copy(model.root.position);
      home.x += fz * s * 0.72 - fx * 0.3;
      home.z += -fx * s * 0.72 - fz * 0.3;
      home.y += 1.72;
      if (!full) {
        kite.size = weakKite(k, short, kite.at);
        weakKite(k, short - 2, q);
        if (short > 32 && short < 98) {
          up.subVectors(kite.at, q);
          if (up.lengthSq() < 1e-4) up.set(0, 1, 0);
          goal.copy(up).normalize().negate();
          sag = 0;
        }
        if (short >= 100) line = 0;
      } else if (pose === 'sign' || pose === 'charge') {
        // Up out of the picture, the lines after them.
        const rise = pose === 'charge' ? easeInCubic(clamp01(t * 1.3)) : 0;
        kite.at.copy(home);
        kite.at.y += rise * 9;
        kite.at.x += rise * fx * 1.5;
        kite.at.z += rise * fz * 1.5;
        kite.size = SIZE;
        sag = pose === 'charge' ? 0 : sag;
      } else if (pose === 'aftermath' && t > 0.55) {
        const back = easeOutCubic(clamp01((t - 0.55) / 0.4));
        kite.at.copy(home);
        kite.at.y += (1 - back) * 4;
        kite.size = SIZE * back;
        line = THICK * back;
        sag = 0.25;
      } else {
        kite.size = 0;
        line = 0;
      }
      // The two lines stay in the glove's hand while everything is pulled down.
      if (full && pose === 'release') {
        for (let n = 0; n < TAILS; n++) hidePart(kite.tail[n]!);
        hidePart(kite.body);
        p.set(glove.x + fx * 7 + fz * s * 2.2, glove.y + 7, glove.z + fz * 7 - fx * s * 2.2);
        lay(kite, p, 0, fx, fz, THICK);
        continue;
      }
      up.normalize();
      place(kite, up, face.set(Math.sin(yaw), 0.12, Math.cos(yaw)));
      trail(kite, up, goal, short || t * 30, dt);
      if (pose === 'charge') {
        // From the glove alone, and they hum.
        p.copy(kite.at);
        p.x += Math.sin(t * 90 + k * 2) * 0.03;
        lay(kite, p, 0, fx, fz, THICK * clamp01(t * 6));
      } else lay(kite, p.copy(kite.at), sag, fx, fz, kite.size > 0.02 ? line : 0);
    }
    shown();
    fresh = true;
  }

  function hover(tick: number): void {
    const { position, rotation } = model.root;
    const fx = Math.sin(rotation.y);
    const fz = Math.cos(rotation.y);
    hidePart(ring);
    for (let k = 0; k < 2; k++) {
      const kite = kites[k]!;
      const [out, high, ahead] = HOVER[k]!;
      const s = k === 0 ? 1 : -1;
      const aside = out + Math.sin(tick * 0.023 + k * 1.7) * 0.025;
      const bob = Math.sin(tick * 0.045 + k * 2.4) * 0.045;
      kite.at.set(position.x + fz * aside + fx * ahead, position.y + high + bob, position.z - fx * aside + fz * ahead);
      kite.size = HOVER_SIZE;
      // Leaning out from their flyer and rocking a little.
      const lean = s * (0.22 + Math.sin(tick * 0.031 + k * 3.1) * 0.08);
      nose.set(fz * lean, 1, -fx * lean);
      const up = move.copy(nose).normalize();
      place(kite, up, face.set(fx - fz * s * 0.3, 0.12, fz + fx * s * 0.3));
      trail(kite, up, goal.set(fz * s * 0.25, -1, -fx * s * 0.25).normalize(), tick, 0);
      // A line of its own to each hand, bellying outward and down, clear of the body.
      model.bones[k === 0 ? 'handL' : 'handR'].getWorldPosition(glove);
      mid.addVectors(glove, kite.at).multiplyScalar(0.5);
      mid.x += fz * s * 0.14;
      mid.z -= fx * s * 0.14;
      mid.y -= 0.14;
      was.copy(glove);
      for (let n = 1; n <= LINE; n++) {
        const t = n / LINE;
        p.copy(glove).multiplyScalar((1 - t) ** 2).addScaledVector(mid, 2 * t * (1 - t)).addScaledVector(kite.at, t * t);
        stretch(kite.line[n - 1]!, was, p, THICK);
        was.copy(p);
      }
    }
    shown();
    // A fight that follows sets everything where it belongs at once.
    fresh = true;
  }

  function reset(): void {
    hideAll();
    fresh = true;
    full = begun = false;
    lastTick = FIRST;
    for (const kite of kites) {
      kite.flewAt = kite.whippedAt = FIRST;
      kite.clock = 0;
      kite.size = 0;
    }
    hidePart(ring);
  }

  return {
    objects: [root],
    triangles: cloth.triangles + string.triangles,
    draws: cloth.draws + string.draws,
    bones: Math.max(cloth.bones.length, string.bones.length),
    update(prev, now, i, alpha, dt) {
      fight(prev, now, i, alpha, dt);
      shown();
    },
    cinematic,
    hover,
    reset,
    dispose() {
      string.dispose();
      cloth.dispose();
    },
  };
}
