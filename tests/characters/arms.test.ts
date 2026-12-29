/**
 * Arms that bend and turn as a fighter's own do, and go through nothing: elbow, forearm and wrist of both, in every state
 * and move, moved by the library's real clips and drawn with all that hangs on the body. A fighter joins by a line in `HELD`.
 */
import { Box3, Line3, Quaternion, Ray, Triangle, Vector3 } from 'three';
import type { AnimationClip, BufferAttribute } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import motion from '../../public/vendor/motion/AnimationLibrary_Godot_Standard.bin?url&inline';
import gltf from '../../public/vendor/motion/AnimationLibrary_Godot_Standard.gltf?raw';
import { B, BONE_NAMES, fingerBone, RIG_BONES, SIDES, sideSign, SOURCE_NAMES } from '../../src/characters/bones';
import type { Side } from '../../src/characters/bones';
import { MeshBuilder } from '../../src/characters/meshBuilder';
import { LAYOUT } from '../../src/characters/poseParams';
import { Solver } from '../../src/characters/solver';
import { PROPORTIONS } from '../../src/characters/voss/build';
import type { CinematicPose } from '../../src/core/contracts';
import type { FighterAction, FighterId, MoveSlot } from '../../src/core/types';
import { GRAVITY } from '../../src/sim/constants';
import { FIGHTERS } from '../../src/sim/fighters';
import { FIGHTING } from './fighterBody';
import type { WholeBody } from './wholeBody';
import { wholeBody } from './wholeBody';

vi.mock('../../src/characters/model', () => ({ rigOf: (model: { parts: unknown }) => model.parts }));

/** The clips they really move by, and the turn of what those hang from. */
const steps = vi.hoisted((): { clips: Map<string, AnimationClip>; rootQuat?: Quaternion } => ({ clips: new Map() }));
vi.mock('./fighterBody', async (original) => {
  const own = await original<typeof import('./fighterBody')>();
  return {
    ...own,
    fighterBody: (...of: Parameters<typeof own.fighterBody>) => {
      const body = own.fighterBody(...of);
      return { ...body, lib: { ...body.lib, rootQuat: steps.rootQuat ?? body.lib.rootQuat, clips: new Map([...body.lib.clips, ...steps.clips]) } };
    },
  };
});

/** Reads the library's two files as one, which needs no page. */
async function loadSteps(): Promise<void> {
  const names = new Set(['Roll', ...FIGHTING.flatMap(([, style]) => Object.values(style.clips).map(([name]) => name))]);
  const json = JSON.parse(gltf) as { animations: { name: string }[]; buffers: { uri?: string }[] };
  json.animations = json.animations.filter(({ name }) => names.has(name));
  delete json.buffers[0]!.uri;
  const text = new TextEncoder().encode(JSON.stringify(json));
  const data = Uint8Array.from(atob(motion.slice(motion.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  const [head, body] = [Math.ceil(text.length / 4) * 4, Math.ceil(data.length / 4) * 4];
  const file = new Uint8Array(28 + head + body).fill(32, 20, 20 + head);
  const words = new DataView(file.buffer);
  [0x46546c67, 2, file.length, head, 0x4e4f534a].forEach((word, i) => words.setUint32(i * 4, word, true));
  file.set(text, 20);
  words.setUint32(20 + head, body, true);
  words.setUint32(24 + head, 0x004e4942, true);
  file.set(data, 28 + head);
  const { animations, scene } = await new GLTFLoader().parseAsync(file.buffer, '');
  for (const clip of animations) steps.clips.set(clip.name, clip);
  scene.updateMatrixWorld(true);
  steps.rootQuat = scene.getObjectByName(SOURCE_NAMES[0]!)!.parent!.getWorldQuaternion(new Quaternion());
}

const DEGREES = 180 / Math.PI;
const ARMS = { L: [B.upperArmL, B.foreArmL, B.handL], R: [B.upperArmR, B.foreArmR, B.handR] } as const;

/** How an arm is bent now, in degrees. */
export interface Arm {
  /** Between upper arm and forearm: 0 straight. Below 0 it is bent backward. */
  elbow: number;
  /** The hand against the forearm: toward palm or back, toward thumb or little finger, and both together. */
  bend: number; aside: number; wrist: number;
  /** The hand about the forearm, against how the upper arm holds it: 0 with the thumb on the side the elbow bends to. */
  turn: number;
  /** Metres the elbow is above the shoulder and the hand is not. */
  raised: number;
}

/** Reads the arms from the bones as they are drawn. */
function joints(body: WholeBody): (side: Side) => Arm {
  const { bones, restQuat } = body.rig;
  const back = restQuat.map((q) => q.clone().invert());
  const [upper, lower, hand, turned] = [new Quaternion(), new Quaternion(), new Quaternion(), new Quaternion()];
  const way = new Vector3();
  const now = (i: number, out: Quaternion): Quaternion => bones[i]!.getWorldQuaternion(out).multiply(back[i]!);
  return (side) => {
    const [a, f, h] = ARMS[side];
    const s = sideSign(side);
    now(a, upper);
    now(f, lower);
    now(h, hand);
    // The forearm as the upper arm sees it, which at rest runs out to the side and bends forward, where the thumb is.
    way.set(s, 0, 0).applyQuaternion(lower).applyQuaternion(turned.copy(upper).invert());
    const elbow = Math.atan2(way.z, way.x * s);
    const [shoulder, mid, wrist] = [body.bone(a), body.bone(f), body.bone(h)];
    // The forearm as the hand sees it.
    way.set(s, 0, 0).applyQuaternion(lower).applyQuaternion(turned.copy(hand).invert());
    const bend = Math.atan2(way.y, way.x * s);
    const aside = Math.asin(Math.max(-1, Math.min(1, way.z)));
    // All of the turn about the arm between the upper arm and the hand, whichever of the two joints makes it.
    const about = (from: Quaternion, to: Quaternion): number => {
      turned.copy(from).invert().multiply(to);
      const angle = 2 * Math.atan2(turned.x * s, turned.w);
      return Math.atan2(Math.sin(angle), Math.cos(angle));
    };
    const turn = about(upper, lower) + about(lower, hand);
    return {
      elbow: elbow * DEGREES, bend: bend * DEGREES, aside: aside * DEGREES, wrist: Math.acos(Math.max(-1, Math.min(1, way.x * s))) * DEGREES,
      turn: Math.atan2(Math.sin(turn), Math.cos(turn)) * DEGREES, raised: Math.max(0, mid.y - Math.max(shoulder.y, wrist.y)),
    };
  };
}

interface Depth { deep: number; where: string }

/**
 * How deep the forearms and hands, and the weapon, lie in body, hair and clothes: of each line from the middle of the arm out
 * to its skin, what is left beyond the first surface it meets. A middle that is itself on the other side counts as a metre.
 */
function depths(body: WholeBody, id: FighterId): { arm(side: Side): Depth; weapon(): Depth & { low: number }; follow(): void } {
  const attribute = (name: string): BufferAttribute => body.geometry.getAttribute(name) as BufferAttribute;
  const [index, joint, weight] = [body.geometry.getIndex()!, attribute('skinIndex'), attribute('skinWeight')];
  const boneOf = (v: number): number => (weight.getX(v) >= 0.5 ? joint.getX(v) : joint.getY(v));
  const fingers = (side: Side): number[] => Array.from({ length: 15 }, (_, k) => fingerBone(side, 0, 0) + k);
  const own = new Set(SIDES.flatMap((side) => [...ARMS[side], ...fingers(side), side === 'L' ? B.shoulderL : B.shoulderR]));
  const others: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (corners.every((v) => !own.has(joint.getX(v)) && !own.has(joint.getY(v)))) others.push(...corners);
  }
  const othersNow = body.points(others);
  const faces = Array.from({ length: others.length / 3 }, (_, i) => ({ t: new Triangle(), box: new Box3(), bone: boneOf(others[i * 3]!) }));
  const skins = Object.fromEntries(SIDES.map((side) => {
    const bones: number[] = [ARMS[side][1], ARMS[side][2], ...fingers(side)];
    const on = Array.from({ length: joint.count }, (_, v) => v).filter((v) => bones.includes(boneOf(v)) && v % 5 === 0);
    return [side, { now: body.points(on), of: on.map(boneOf) }];
  })) as Record<Side, { now: () => Vector3[]; of: number[] }>;
  const design = FIGHTING.find((f) => f[0] === id)![2];
  // Where in her hand the model hangs a weapon.
  const grip = new Vector3(-0.075 * design.proportions.handScale, -0.02, 0.012);
  const blade: Vector3[] = [];
  if (design.weapon) {
    const made = new MeshBuilder();
    design.weapon(made);
    const at = made.build().getAttribute('position');
    for (let i = 0; i < at.count; i += 7) blade.push(new Vector3().fromBufferAttribute(at, i));
  }
  const [ray, way, hit, box, line, middle] = [new Ray(), new Vector3(), new Vector3(), new Box3(), new Line3(), new Vector3()];
  let near = faces;
  const named = (bone: number): string => BONE_NAMES[bone] ?? (bone >= RIG_BONES + 12 || id !== 'tamsin' ? 'hanging' : 'coat');
  const beyond = (a: Vector3, b: Vector3, worst: Depth, whole: boolean): void => {
    box.setFromPoints([a, b]);
    const long = way.subVectors(b, a).length();
    ray.set(a, way.normalize());
    for (const { t, box: around, bone } of near) {
      if (!box.intersectsBox(around) || !ray.intersectTriangle(t.a, t.b, t.c, false, hit)) continue;
      const left = long - hit.distanceTo(a);
      if (left > 0 && (whole ? 1 : left) > worst.deep) {
        worst.deep = whole ? 1 : left;
        worst.where = named(bone);
      }
    }
  };
  const around = (points: Vector3[]): void => {
    box.setFromPoints(points);
    near = faces.filter((face) => face.box.intersectsBox(box));
  };
  return {
    follow() {
      const over = othersNow();
      faces.forEach(({ t, box: b }, i) => {
        t.set(over[i * 3]!, over[i * 3 + 1]!, over[i * 3 + 2]!);
        b.setFromPoints([t.a, t.b, t.c]);
      });
    },
    arm(side) {
      const worst: Depth = { deep: 0, where: '' };
      const skin = skins[side].now();
      const [, f, h] = ARMS[side];
      const at = new Map([f, h, ...fingers(side)].map((bone) => [bone, body.bone(bone)]));
      around([...skin, ...at.values()]);
      beyond(at.get(f)!, at.get(h)!, worst, true);
      const ends = new Map<number, Vector3>([[f, at.get(h)!], [h, at.get(fingerBone(side, 2, 0))!]]);
      for (let k = 0; k < 5; k++) {
        const [a, b, c] = [0, 1, 2].map((n) => at.get(fingerBone(side, k, n))!) as [Vector3, Vector3, Vector3];
        const tip = c.clone().multiplyScalar(1.8).addScaledVector(b, -0.8);
        [a, b, c, tip].forEach((p, n, all) => {
          if (n < 3) ends.set(fingerBone(side, k, n), all[n + 1]!);
          beyond(n ? all[n - 1]! : at.get(h)!, p, worst, true);
        });
      }
      skin.forEach((p, i) => {
        const bone = skins[side].of[i]!;
        line.set(at.get(bone)!, ends.get(bone)!).closestPointToPoint(p, true, middle);
        beyond(middle, p, worst, false);
      });
      return worst;
    },
    weapon() {
      const worst = { deep: 0, where: '', low: Infinity };
      if (!blade.length) return worst;
      const wrist = body.bone(B.handR);
      const turn = body.rig.bones[B.handR]!.getWorldQuaternion(new Quaternion()).multiply(body.rig.restQuat[B.handR]!.clone().invert());
      const held = (p: Vector3): Vector3 => p.add(grip).applyQuaternion(turn).add(wrist);
      const points = blade.map((p) => held(p.clone()));
      const on = (z: number): Vector3 => held(new Vector3(0, 0, z));
      const [least, most] = [Math.min(...blade.map((p) => p.z)), Math.max(...blade.map((p) => p.z))];
      around(points);
      beyond(on(least), on(most * 0.77), worst, true);
      points.forEach((p, i) => {
        beyond(on(Math.min(blade[i]!.z, most * 0.77)), p, worst, false);
        worst.low = Math.min(worst.low, p.y);
      });
      return worst;
    },
  };
}

/** What an arm or the weapon does on one tick of something. */
interface Seen { name: string; tick: number; L: Arm; R: Arm; armL: Depth; armR: Depth; weapon: Depth & { low: number } }

const STATES: readonly (readonly [FighterAction, number])[] = [['idle', 60], ['run', 44], ['dash', 20], ['jump', 21], ['fall', 40], ['land', 16], ['guard', 30],
  ['guardHit', 20], ['stagger', 75], ['perfectGuard', 40], ['sidestep', 20], ['roll', 30], ['grab', 36], ['throwing', 42], ['hit', 26], ['launched', 40], ['splat', 40],
  ['down', 30], ['getup', 24], ['slip', 14], ['intro', 90], ['win', 60], ['lose', 60]];
/** Blows by the push they give, m/s: to her left, forward and up. She faces forward, so a push to her left comes from her right. */
const BLOWS: readonly (readonly [string, FighterAction, number, readonly [number, number, number]])[] = [
  ['hit hard', 'hit', 26, [0, -3.5, 0]], ['hit from her right', 'hit', 26, [1.4, 0, 0]], ['hit hard from her right', 'hit', 26, [3.5, 0, 0]],
  ['hit from her left', 'hit', 26, [-1.4, 0, 0]], ['hit hard from her left', 'hit', 26, [-3.5, 0, 0]], ['hit from behind', 'hit', 26, [0, 1.4, 0]],
  ['launched high', 'launched', 38, [0, -5, 8]], ['launched from her left', 'launched', 38, [-5, 0, 8]],
];
const POSES: readonly CinematicPose[] = ['sign', 'charge', 'release', 'strike', 'finish', 'victim', 'victimAir', 'aftermath'];
const slotsOf = (id: FighterId): MoveSlot[] => Object.keys(FIGHTERS[id].moves) as MoveSlot[];

/** Every tick of what `id` does under `name`, a state, a move or a pose of an ultimate, begun from standing. */
function watch(id: FighterId, name: string, move: boolean, every = 2): Seen[] {
  const body = wholeBody(id);
  const read = joints(body);
  const look = depths(body, id);
  const seen: Seen[] = [];
  const note = (tick: number): void => {
    body.swing();
    if (tick % every) return;
    look.follow();
    seen.push({ name, tick, L: read('L'), R: read('R'), armL: look.arm('L'), armR: look.arm('R'), weapon: look.weapon() });
  };
  const state = move ? undefined : STATES.find(([action]) => action === name);
  body.play('idle', 40, () => body.swing());
  // Standing is come to from something, with the clothes already in motion.
  if (name === 'idle') body.play('run', 20, () => body.swing());
  const blow = BLOWS.find(([of]) => of === name);
  if (blow) {
    const [, action, ticks, [vx, vz, up]] = blow;
    for (let tick = 0; tick <= ticks; tick++) {
      const t = tick / 60;
      body.tick(action, tick, null, up ? { vx, vz, vy: up - GRAVITY * t, y: Math.max(0, up * t - (GRAVITY * t * t) / 2) } : { vx, vz });
      note(tick);
    }
  } else if (state) body.play(state[0], state[1], note);
  else if (!move) {
    for (let tick = 0; tick <= 60; tick++) {
      body.animator.setCinematicPose(name as CinematicPose, tick / 60);
      body.tick('idle', 40);
      note(tick);
    }
  } else {
    const def = FIGHTERS[id].moves[name as MoveSlot]!;
    body.play('attack', def.startup + def.active + def.recovery, note, name as MoveSlot);
  }
  return seen;
}

/** The ticks in which one action goes over into the next are not looked at, as nothing is posed in them. */
const FROM = 6;
/** A blow is on her at once, and its first ticks are the ones that are seen: the fight stands still in them. */
const STRUCK_FROM = 2;
/** By this tick of standing she has come to her own pose. */
const STOOD = 26;
/** Degrees; metres an elbow may be above shoulder and hand; and looked-at ticks (every second) something lies deeper in her than `DEEP`. */
const LIMITS = { straight: 15, line: 15, elbow: 150, back: 15, bend: 60, aside: 30, turn: 85, raised: 0.05, in: 0 };
const AT_THE_HIT = 40;
const DEEP = 0.01;

interface Held {
  id: FighterId;
  /** The states in which the weapon arm hangs as one line. */
  straight: readonly string[];
  /**
   * What is known to go over a limit, and how far: by state or move, then by side and measure. For what lies in her: in how
   * many looked-at ticks, and how deep in metres, 1 when the middle of the arm or shaft does. `coming to a stand` is the first part of `idle`.
   */
  known: Record<string, Record<string, number | readonly [number, number]>>;
}

const HELD: readonly Held[] = [
  {
    id: 'tamsin', straight: ['idle', 'run', 'dash', 'land'],
    known: {
      // Posed by the clips and the reactions all fighters share, not by her own poses.
      roll: { 'L elbow': 179, 'L back': 146, 'L bend': 89, 'L raised': 0.17, 'R turn': 167, 'R raised': 0.15, 'armR in': [9, 1], 'weapon in': [4, 1], 'armL in': [2, 1] },
      launched: { 'R aside': 52, 'R turn': 117, 'weapon low': 0.04 },
      'launched high': { 'R aside': 52, 'R turn': 117 },
      'launched from her left': { 'R aside': 52, 'R turn': 117 },
      down: { 'L back': 95, 'L turn': 137, 'R turn': 123 },
      getup: { 'L back': 95, 'L turn': 144, 'R bend': 174, 'R aside': 80, 'R turn': 151, 'weapon in': [1, 1], 'armL in': [2, 1] },
      // The free arm is thrown about in a blow; the weapon arm goes over its line only on the way back from one.
      hit: { 'L aside': 43, 'R aside': 31 },
      'hit hard': { 'L bend': 72, 'R aside': 34 },
      'hit from her right': { 'L aside': 69 },
      'hit hard from her right': { 'L bend': 95, 'L aside': 45 },
      'hit from her left': { 'L aside': 44, 'R aside': 53, 'armR in': [2, 1] },
      'hit hard from her left': { 'L bend': 79, 'R aside': 35 },
      'hit from behind': { 'L bend': 85, 'L aside': 43, 'R aside': 52 },
      // Going over from one pose to the next: a hand or the weapon brushes her clothes or a leg for a few ticks.
      'coming to a stand': { 'R line': 21, 'R turn': 87, 'weapon in': [2, 1] },
      idle: { 'R turn': 87 },
      guardHit: { 'weapon in': [2, 1] },
      perfectGuard: { 'R turn': 86 },
      sidestep: { 'armR in': [3, 1] },
      grab: { 'R aside': 42 },
      splat: { 'R aside': 31 },
      slip: { 'R turn': 91, 'weapon in': [1, 1] },
      win: { 'R aside': 33, 'weapon in': [1, 1] },
      lose: { 'R turn': 127, 'weapon in': [3, 1] },
      charge: { 'weapon in': [1, 1] },
      'move light3': { 'armL in': [1, 1] },
      'move heavy1': { 'armL in': [1, 0.02], 'armR in': [1, 1] },
      'move heavy2': { 'armL in': [2, 0.03] },
      'move smash': { 'L turn': 130, 'armL in': [2, 0.04], 'armR in': [2, 1], 'weapon in': [1, 1] },
      'move hammer': { 'L aside': 34 },
      'move air1': { 'armL in': [2, 1] },
      'move air2': { 'armL in': [1, 1] },
      'move air3': { 'weapon in': [1, 1], 'armL in': [1, 1] },
      'move slam': { 'armL in': [1, 1] },
      'move dashHeavy': { 'weapon in': [1, 1], 'armL in': [1, 0.02] },
      'move special': { 'weapon in': [1, 1] },
      'move ultOpener': { 'L aside': 34, 'L turn': 86 },
    },
  },
];

/** All that goes over its limit, or over what is known of it. */
function over({ id, straight, known }: Held, name: string, move: boolean): string[] {
  const struck = name.startsWith('hit') || name.startsWith('launched');
  const seen = watch(id, name, move).filter(({ tick }) => tick >= (struck ? STRUCK_FROM : FROM));
  if (move || name !== 'idle') return beyondLimits(id, seen, known[move ? `move ${name}` : name], !move && straight.includes(name), move ? name as MoveSlot : null);
  return [seen.filter(({ tick }) => tick < STOOD), seen.filter(({ tick }) => tick >= STOOD)]
    .flatMap((part, i) => beyondLimits(id, part, known[i ? name : 'coming to a stand'], straight.includes(name), null));
}

function beyondLimits(id: FighterId, seen: readonly Seen[], allowed: Held['known'][string] = {}, straight: boolean, move: MoveSlot | null): string[] {
  const def = move ? FIGHTERS[id].moves[move]! : undefined;
  const worst = new Map<string, { value: number; limit: number; tick: number; where: string }>();
  const note = (what: string, value: number, limit: number, tick: number, where = ''): void => {
    const last = worst.get(what);
    if (!last || value - limit > last.value - last.limit) worst.set(what, { value, limit, tick, where });
  };
  const inside = { armL: 0, armR: 0, weapon: 0 };
  for (const now of seen) {
    const { tick } = now;
    for (const side of SIDES) {
      const arm = now[side];
      if (side === 'R' && straight) {
        note('R straight', Math.abs(arm.elbow), LIMITS.straight, tick);
        note('R line', arm.wrist, LIMITS.line, tick);
      }
      const hit = def && tick >= def.startup - 2 && tick <= def.startup + def.active;
      note(`${side} elbow`, arm.elbow, LIMITS.elbow, tick);
      note(`${side} back`, -arm.elbow, LIMITS.back, tick);
      note(`${side} bend`, Math.abs(arm.bend), LIMITS.bend, tick);
      note(`${side} aside`, Math.abs(arm.aside), hit ? AT_THE_HIT : LIMITS.aside, tick);
      note(`${side} turn`, Math.abs(arm.turn), LIMITS.turn, tick);
      note(`${side} raised`, arm.raised, LIMITS.raised, tick);
    }
    for (const part of ['armL', 'armR', 'weapon'] as const) {
      const { deep, where } = now[part];
      if (deep <= DEEP) continue;
      note(`${part} in`, ++inside[part], LIMITS.in, tick, where);
      note(`${part} deep`, deep, DEEP, tick, where);
    }
    note('weapon low', -now.weapon.low, 0.02, tick);
  }
  const most = (what: string): number | undefined => {
    const [part, measure] = [what.slice(0, what.lastIndexOf(' ')), what.slice(what.lastIndexOf(' ') + 1)];
    const it = allowed[measure === 'deep' ? `${part} in` : what];
    return typeof it === 'object' ? it[measure === 'deep' ? 1 : 0] : it;
  };
  return [...worst].filter(([what, { value, limit }]) => value > Math.max(limit, most(what) ?? limit))
    .map(([what, { value, limit, tick, where }]) => `${what} ${value.toFixed(3)} over ${limit} at ${tick} ${where}`);
}

beforeAll(loadSteps, 60_000);

describe.each(HELD)('the arms of $id', (held) => {
  const all: [string, string, boolean][] = [...STATES.map(([a]): [string, string, boolean] => [a, a, false]),
    ...BLOWS.map(([name]): [string, string, boolean] => [name, name, false]),
    ...POSES.map((p): [string, string, boolean] => [`the pose ${p}`, p, false]), ...slotsOf(held.id).map((m): [string, string, boolean] => [`the move ${m}`, m, true])];
  it.each(all)('bend as arms do and go through nothing in %s', (_label, name, move) => {
    expect(over(held, name, move)).toEqual([]);
  }, 20_000);
});

/** Metres from the middle of the shaft to where the closed left hand has it, and how far the shaft may lean from the hand's own way across. */
const HOLDS = 0.03;
/** Farther off in single ticks, metres: just before she lets go of it after the smash, on the way home. */
const FARTHER: Readonly<Record<string, number>> = { 'the move smash at 31': 0.045 };
const ASKEW = 35;

describe('both hands on the shaft', () => {
  const spy = vi.spyOn(Solver.prototype, 'solve');
  /** The states and moves of Tamsin in which her left hand takes the shaft. */
  const taken: [string, number, FighterAction, MoveSlot | null][] = [
    ...(['guard', 'guardHit', 'perfectGuard', 'stagger'] as const).map((a): [string, number, FighterAction, null] => [a, 40, a, null]),
    ...slotsOf('tamsin').map((slot): [string, number, FighterAction, MoveSlot] => {
      const { startup, active, recovery } = FIGHTERS.tamsin.moves[slot]!;
      return [`the move ${slot}`, startup + active + recovery, 'attack', slot];
    }),
  ];
  it('are there in every tick she is posed with both', () => {
    const wrong: string[] = [];
    let looked = 0;
    for (const [name, ticks, action, move] of taken) {
      const body = wholeBody('tamsin');
      const [grip, along, across, hand, end] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
      const turn = (bone: number, out: Quaternion): Quaternion => body.rig.bones[bone]!.getWorldQuaternion(out).multiply(body.rig.restQuat[bone]!.clone().invert());
      const [right, left] = [new Quaternion(), new Quaternion()];
      body.play(action === 'guardHit' ? 'guard' : 'idle', 40);
      body.play(action, ticks, (tick) => {
        const p = spy.mock.lastCall![0];
        if (tick < FROM || p[LAYOUT.twoHand[0]]! < 0.999) return;
        looked++;
        turn(B.handR, right);
        turn(B.handL, left);
        // The shaft as the model hangs it in her right hand, and the hollow of the left one, where its fingers close.
        grip.set(-0.075 * PROPORTIONS.handScale, -0.02, 0.012).applyQuaternion(right).add(body.bone(B.handR));
        along.set(0, 0, 1).applyQuaternion(right);
        hand.set(0.075 * PROPORTIONS.handScale, -0.02, 0.012).applyQuaternion(left).add(body.bone(B.handL)).sub(grip);
        const at = hand.dot(along);
        const off = hand.addScaledVector(along, -at).length();
        const lean = Math.acos(Math.min(1, Math.abs(across.set(0, 0, 1).applyQuaternion(left).dot(along)))) * DEGREES;
        // The last joint of each thumb is close round the shaft.
        const thumbs = SIDES.map((side) => {
          end.copy(body.bone(fingerBone(side, 0, 2))).sub(grip);
          return end.addScaledVector(along, -end.dot(along)).length();
        });
        if (off > (FARTHER[`${name} at ${tick}`] ?? HOLDS) || lean > ASKEW || at < -0.2 || at > 0.6 || Math.max(...thumbs) > 0.06) {
          wrong.push(`${name} at ${tick}: ${off.toFixed(3)} m off, ${lean.toFixed(0)} degrees askew, ${at.toFixed(2)} along, thumbs ${thumbs.map((t) => t.toFixed(3)).join(' ')}`);
        }
      }, move);
    }
    expect(wrong).toEqual([]);
    expect(looked).toBeGreaterThan(100);
  }, 30_000);
});
