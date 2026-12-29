// Every pose and move of Sable Orrin on their own body: no hand, arm or umbrella in them, no leg through the coat, arms that bend as arms do, both feet where they belong.
import { Box3, Color, Line3, Matrix4, Quaternion, Ray, Triangle, Vector3 } from 'three';
import type { AnimationClip, BufferAttribute, Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import gltf from '../../public/vendor/motion/AnimationLibrary_Godot_Standard.gltf?raw';
import motion from '../../public/vendor/motion/AnimationLibrary_Godot_Standard.bin?url&inline';
import { B, fingerBone, RIG_BONES, SIDES, sideSign, SOURCE_NAMES } from '../../src/characters/bones';
import { MeshBuilder } from '../../src/characters/meshBuilder';
import { umbrella } from '../../src/characters/orrin/umbrella';
import { SABLE_STYLE } from '../../src/characters/sable/style';
import { ORRIN } from '../../src/characters/orrin';
import { C, HEAD, PROPORTIONS } from '../../src/characters/orrin/build';
import { CHEST, leg, trunk, trunkSkin } from '../../src/characters/orrin/figureForm';
import type { CinematicPose } from '../../src/core/contracts';
import type { FighterAction, MoveSlot } from '../../src/core/types';
import { BOUNCE_SPEED, DT, GRAVITY } from '../../src/sim/constants';
import { FIGHTERS } from '../../src/sim/fighters';
import type { Side } from '../../src/characters/bones';
import { FIGHTING } from './fighterBody';
import type { WholeBody } from './wholeBody';
import { FEET, wholeBody } from './wholeBody';

vi.mock('../../src/characters/model', async (original) => ({
  ...(await original<typeof import('../../src/characters/model')>()), rigOf: (model: { parts: unknown }) => model.parts,
}));

/** The clips they really move by, which other tests leave empty, and the turn of what they hang from. */
const steps = vi.hoisted((): { clips: Map<string, AnimationClip>; rootQuat?: Quaternion } => ({ clips: new Map() }));
vi.mock('./fighterBody', async (original) => {
  const own = await original<typeof import('./fighterBody')>();
  return {
    ...own,
    fighterBody: (...of: Parameters<typeof own.fighterBody>) => {
      const body = own.fighterBody(...of);
      const rootQuat = steps.rootQuat ?? body.lib.rootQuat;
      return { ...body, lib: { ...body.lib, rootQuat, clips: new Map([...body.lib.clips, ...steps.clips]) } };
    },
  };
});

/** Reads the library's two files as one, which needs no page. */
async function loadSteps(): Promise<void> {
  const names = [...Object.values(SABLE_STYLE.clips).map(([name]) => name), 'Roll'];
  const json = JSON.parse(gltf) as { animations: { name: string }[]; buffers: { uri?: string }[] };
  json.animations = json.animations.filter(({ name }) => names.includes(name));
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

const key = (r: number, g: number, b: number): string => [r, g, b].map((x) => x.toFixed(3)).join();
const keyOf = (hex: number): string => key(...(new Color(hex).toArray() as [number, number, number]));

/** The joints of a leg in a line and the bone that ends in the toes. */
const LEGS = { L: [B.thighL, B.shinL, B.footL, B.toeL], R: [B.thighR, B.shinR, B.footR, B.toeR] } as const;
/** What a leg wears. */
const WORN = [C.trousers, C.boot].map(keyOf);
/** Bones of the skirt of the coat, the first that are added to the skeleton. */
const TAIL = 8;

/**
 * How deep the coat lies in their legs now, metres: of every line from the middle of a leg out to its surface, what is left
 * beyond the cloth. A leg that is through the cloth, so that its middle line crosses it, counts as a whole metre.
 */
function depth(body: WholeBody, every: number): () => { worst: number; where: string } {
  const attribute = (name: string): BufferAttribute => body.geometry.getAttribute(name) as BufferAttribute;
  const [index, joint, weight, colour] = [body.geometry.getIndex()!, attribute('skinIndex'), attribute('skinWeight'), attribute('color')];
  const boneOf = (v: number): number => (weight.getX(v) >= 0.5 ? joint.getX(v) : joint.getY(v));
  const wornAt = (v: number): boolean => WORN.includes(key(colour.getX(v), colour.getY(v), colour.getZ(v)));
  const cloth: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (corners.every((v) => boneOf(v) >= RIG_BONES && boneOf(v) < RIG_BONES + TAIL)) cloth.push(...corners);
  }
  const legs = SIDES.map((side) => {
    const bones: readonly number[] = LEGS[side];
    const skin = Array.from({ length: joint.count }, (_, v) => v).filter((v) => v % every === 0 && bones.includes(boneOf(v)) && wornAt(v));
    return { side, bones, now: body.points(skin), of: skin.map((v) => bones.indexOf(boneOf(v))) };
  });
  const clothNow = body.points(cloth);
  const faces = Array.from({ length: cloth.length / 3 }, () => ({ t: new Triangle(), box: new Box3() }));
  const [ray, way, hit, box, line, middle] = [new Ray(), new Vector3(), new Vector3(), new Box3(), new Line3(), new Vector3()];
  let near = faces;
  /** What of the way from `a` to `b` lies beyond the cloth. */
  const beyond = (a: Vector3, b: Vector3): number => {
    box.setFromPoints([a, b]);
    const long = way.subVectors(b, a).length();
    ray.set(a, way.normalize());
    let least = long;
    for (const { t, box: around } of near) {
      if (box.intersectsBox(around) && ray.intersectTriangle(t.a, t.b, t.c, false, hit)) least = Math.min(least, hit.distanceTo(a));
    }
    return long - least;
  };
  return () => {
    const over = clothNow();
    faces.forEach(({ t, box: around }, i) => {
      t.set(over[i * 3]!, over[i * 3 + 1]!, over[i * 3 + 2]!);
      around.setFromPoints([t.a, t.b, t.c]);
    });
    let [worst, where] = [0, ''];
    for (const { side, bones, now, of } of legs) {
      const joints = bones.map((bone) => body.bone(bone));
      joints.push(joints[3]!.clone().multiplyScalar(1.5).addScaledVector(joints[2]!, -0.5));
      const skin = now();
      box.setFromPoints([...skin, ...joints]);
      near = faces.filter((face) => face.box.intersectsBox(box));
      const part = (k: number): string => `${['thigh', 'shin', 'foot', 'toe'][k]}${side}`;
      for (let k = 0; k < 4; k++) {
        // The head of the thigh lies inside the hip, under the coat.
        const from = k === 0 ? joints[0]!.clone().lerp(joints[1]!, 0.3) : joints[k]!;
        if (beyond(from, joints[k + 1]!) > 0) [worst, where] = [1, `right through, ${part(k)}`];
      }
      skin.forEach((p, i) => {
        const k = of[i]!;
        line.set(joints[k]!, joints[k + 1]!).closestPointToPoint(p, true, middle);
        const d = beyond(middle, p);
        if (d > worst) [worst, where] = [d, part(k)];
      });
    }
    return { worst, where };
  };
}

const TURN = Math.PI * 2;
const DEGREES = 360 / TURN;
const BINS = 72;
type Bind = readonly [number, number, number];
/** The surface between two heights by direction from its middle, and the bones it hangs on there. */
interface Solid { name: string; y0: number; y1: number; bind: (y: number) => Bind; depth: (p: Vector3) => number }
const bin = (a: number): number => Math.floor((((a / TURN) % 1) + 1) % 1 * BINS) % BINS;

/** How far under a surface a point of the body at rest lies, metres, negative outside. */
function solid(name: string, y0: number, y1: number, x0: number, ring: (y: number, a: number) => Vector3, bind: (y: number) => Bind): Solid {
  const rows = Math.round((y1 - y0) / 0.01);
  const table = Array.from({ length: rows + 1 }, (_, j) => {
    const out = new Float32Array(BINS);
    for (let i = 0; i < BINS * 4; i++) {
      const p = ring(y0 + ((y1 - y0) * j) / rows, (i * TURN) / (BINS * 4));
      const k = bin(Math.atan2(p.x - x0, p.z));
      out[k] = Math.max(out[k]!, Math.hypot(p.x - x0, p.z));
    }
    return out;
  });
  return { name, y0, y1, bind, depth: (p) => (p.y <= y0 || p.y >= y1 ? -1 : table[Math.round(((p.y - y0) / (y1 - y0)) * rows)]![bin(Math.atan2(p.x - x0, p.z))]! - Math.hypot(p.x - x0, p.z)) };
}

const SOLIDS: readonly Solid[] = [
  solid('trunk', 0.9, CHEST, 0, (y, a) => trunk(y, a, 0.008), (y) => trunkSkin(y) as Bind),
  // The skull and the cheeks, without the hair that stands off them.
  solid('head', HEAD.chinY + 0.02, HEAD.chinY + 0.2, 0, (_, a) => new Vector3(Math.sin(a) * 0.07, 0, Math.cos(a) * 0.085), () => [B.head, B.head, 0]),
  ...SIDES.map((side) => {
    const [s, thigh, shin] = side === 'L' ? [1, B.thighL, B.shinL] as const : [-1, B.thighR, B.shinR] as const;
    return solid(`leg ${side}`, 0.14, 0.78, s * 0.085, (y, a) => { const p = leg(y, a, 0.006); return p.setX(p.x * s); }, (y) => (y > 0.535 ? [thigh, thigh, 0] : [shin, shin, 0]));
  }),
];

const SPARE = { a: new Matrix4(), b: new Matrix4(), p: new Vector3() };
/** The deepest these points lie in one of them, wherever along it they are: its bend is spread, so the height is found step by step. */
function inside(at: Vector3, { y0, y1, bind, depth }: Solid, now: readonly Matrix4[]): number {
  let most = -1;
  for (const from of [0.15, 0.5, 0.85]) {
    let y = y0 + (y1 - y0) * from;
    for (let i = 0; i < 6; i++) {
      const [a, b, share] = bind(y);
      const m = SPARE.a.copy(now[a]!);
      if (share > 0) m.elements.forEach((e, k) => { m.elements[k] = e * (1 - share) + now[b]!.elements[k]! * share; });
      SPARE.p.copy(at).applyMatrix4(m.invert());
      if (Math.abs(SPARE.p.y - y) < 0.004) { most = Math.max(most, depth(SPARE.p)); break; }
      y = Math.max(y0, Math.min(y1, SPARE.p.y));
    }
  }
  return most;
}

const STATES: readonly (readonly [FighterAction, number])[] = [
  ['idle', 60], ['run', 60], ['jump', 21], ['fall', 24], ['land', 14], ['dash', 16], ['guard', 14], ['guardHit', 16], ['stagger', 84], ['perfectGuard', 36],
  ['hit', 20], ['sidestep', 16], ['roll', 28], ['grab', 34], ['throwing', 40], ['splat', 40], ['slip', 14], ['down', 20], ['getup', 24], ['intro', 94], ['win', 90], ['lose', 96],
];
const CINE: readonly CinematicPose[] = ['sign', 'charge', 'release', 'strike', 'finish', 'aftermath'];
const MOVES = Object.entries(FIGHTERS.sable.moves) as [MoveSlot, NonNullable<(typeof FIGHTERS.sable.moves)[MoveSlot]>][];

/** From the wrist to where the umbrella was built from. */
const GRIP = new Vector3(-0.075 * PROPORTIONS.handScale, -0.02, 0.012);

function make() {
  const body = wholeBody('sable');
  const rest = body.rig.skinBones.map((bone) => bone.matrixWorld.clone().invert());
  const [joints, weights] = [body.geometry.getAttribute('skinIndex'), body.geometry.getAttribute('skinWeight')];
  const boneOf = (i: number): number => (weights.getY(i) > 0.5 ? joints.getY(i) : joints.getX(i));
  const inOrder = Array.from({ length: joints.count }, (_, i) => i);
  /** Points of the bones that are given, one in `every`. */
  const some = (bones: readonly number[], every: number): (() => Vector3[]) => body.points(inOrder.filter((i) => bones.includes(boneOf(i))).filter((_, i) => i % every === 0));
  // A hand; the forearm; the leg from the knee down; and the closed umbrella, all on the bone of the hand that holds it.
  const parts = SIDES.flatMap((side) => {
    const [hand, arm, shin, foot] = side === 'L' ? [B.handL, B.foreArmL, B.shinL, B.footL] : [B.handR, B.foreArmR, B.shinR, B.footR];
    return [
      { name: `hand ${side}`, own: '', points: some([hand, ...Array.from({ length: 15 }, (_, k) => fingerBone(side, 0, 0) + k)], 13) },
      { name: `forearm ${side}`, own: '', points: some([arm], 9) },
      { name: `shin ${side}`, own: `leg ${side}`, points: some([shin, foot], 17) },
    ];
  });
  const grip = body.rig.restPos[B.handR]!;
  const builder = new MeshBuilder();
  umbrella(builder);
  const made = builder.build().getAttribute('position');
  const shaft = Array.from({ length: Math.floor(made.count / 7) }, (_, i) => new Vector3().fromBufferAttribute(made as BufferAttribute, i * 7).add(GRIP).add(grip));
  const turned = new Matrix4();
  const shaftNow = (): Vector3[] => {
    turned.multiplyMatrices(body.rig.skinBones[B.handR]!.matrixWorld, rest[B.handR]!);
    return shaft.map((p) => p.clone().applyMatrix4(turned));
  };
  parts.push({ name: 'umbrella', own: '', points: shaftNow });
  return { body, rest, parts, cloth: depth(body, 9), arm: bends(body.rig.bones, body.rig.restQuat) };
}
type Made = ReturnType<typeof make>;

const ARMS = { L: [B.upperArmL, B.foreArmL, B.handL], R: [B.upperArmR, B.foreArmR, B.handR] } as const;
/** How the arms are bent now, degrees: at the elbow, below 0 backward; between forearm and hand, whichever way; and metres an elbow stands above shoulder and hand. */
function bends(bones: readonly Object3D[], restQuat: readonly Quaternion[]): (side: Side) => { elbow: number; wrist: number; raised: number } {
  const [upper, lower, hand] = [new Quaternion(), new Quaternion(), new Quaternion()];
  const [way, at] = [new Vector3(), new Vector3()];
  const turn = (i: number, out: Quaternion): Quaternion => bones[i]!.getWorldQuaternion(out).multiply(restQuat[i]!.clone().invert());
  const height = (i: number): number => bones[i]!.getWorldPosition(at).y;
  return (side) => {
    const [a, f, h] = ARMS[side];
    const s = sideSign(side);
    turn(a, upper).invert();
    turn(f, lower);
    turn(h, hand).invert();
    way.set(s, 0, 0).applyQuaternion(lower).applyQuaternion(upper);
    const elbow = Math.atan2(way.z, way.x * s) * DEGREES;
    way.set(s, 0, 0).applyQuaternion(lower).applyQuaternion(hand);
    return { elbow, wrist: Math.acos(Math.max(-1, Math.min(1, way.x * s))) * DEGREES, raised: height(f) - Math.max(height(a), height(h)) };
  };
}

interface Seen { most: number; at: number; from: number; to: number; count: number }
type Note = (what: string, value: number, limit: number, tick: number) => void;

function look({ body, rest, parts, cloth, arm }: Made, tick: number, note: Note, floor: boolean, open = false): void {
  const now = body.rig.skinBones.slice(0, B.toeR + 1).map((bone, i) => new Matrix4().multiplyMatrices(bone.matrixWorld, rest[i]!));
  for (const { name, own, points } of parts) {
    if (open && name === 'umbrella') continue;
    let low = 1;
    for (const p of points()) {
      low = Math.min(low, p.y);
      for (const s of SOLIDS) if (s.name !== own) note(`${name} in ${s.name}`, inside(p, s, now), 0.015, tick);
    }
    if (!name.startsWith('shin')) note(`${name} in floor`, -low, 0.02, tick);
  }
  for (const side of SIDES) {
    const { elbow, wrist, raised } = arm(side);
    note(`elbow ${side} closed`, elbow / 1000, 0.15, tick);
    note(`elbow ${side} backward`, -elbow / 1000, 0.015, tick);
    note(`wrist ${side} bent`, wrist / 1000, 0.065, tick);
    note(`elbow ${side} raised`, raised, 0.05, tick);
  }
  if (tick % 2 === 0) {
    const { worst, where } = cloth();
    note(`coat, ${where}`, worst, 0.015, tick);
  }
  const soles = FEET.map((foot) => body.sole(foot));
  soles.forEach((y, i) => note(`foot ${FEET[i]} in floor`, -y, 0.02, tick));
  if (floor) note('hovers', Math.min(...soles), 0.02, tick);
}

const isOpen = (action: FighterAction | CinematicPose, move: MoveSlot | null, tick: number): boolean => SABLE_STYLE.open!(action, move, tick);

function survey(): Map<string, Seen> {
  const out = new Map<string, Seen>();
  const m = make();
  const noted = (name: string): Note => (what, value, limit, tick) => {
    if (value <= limit) return;
    const id = `${name}: ${what}`;
    const was = out.get(id);
    if (!was) out.set(id, { most: value, at: tick, from: tick, to: tick, count: 1 });
    else {
      if (tick !== was.to) was.count++;
      was.to = tick;
      if (value > was.most) [was.most, was.at] = [value, tick];
    }
  };
  const { body } = m;
  const settle = (): void => body.play('idle', 25, () => body.swing());
  for (const [action, ticks] of STATES) {
    settle();
    if (action === 'jump' || action === 'fall') {
      for (let t = 0; t <= ticks; t++) {
        body.tick(action, t, null, { y: 0.45 });
        body.swing();
        look(m, t, noted(action), false);
      }
      continue;
    }
    body.play(action, ticks, (t) => { body.swing(); look(m, t, noted(action), !['roll', 'run', 'dash', 'down', 'getup', 'intro', 'sidestep'].includes(action), isOpen(action, null, t)); });
  }
  for (const [move, def] of MOVES) {
    settle();
    body.play('attack', def.startup + def.active + def.recovery, (t) => { body.swing(); look(m, t, noted(`${move} (${def.startup}+${def.active}+${def.recovery})`), !/air|slam/.test(move), isOpen('attack', move, t)); }, move);
  }
  for (const vz of [-3, 3]) {
    settle();
    let [y, vy, tick, bounces] = [0.05, 8, 0, 1];
    for (; tick < 150; tick++) {
      vy -= GRAVITY * DT;
      y = Math.max(0, y + vy * DT);
      if (y === 0 && bounces-- <= 0) break;
      if (y === 0) vy = BOUNCE_SPEED;
      body.tick('launched', tick, null, { vz, vy, y });
      body.swing();
      look(m, tick, noted(`launched ${vz}`), false);
    }
  }
  settle();
  for (const name of CINE) {
    for (let t = 0; t <= 60; t++) {
      body.animator.setCinematicPose(name, t / 60);
      body.tick('idle', t);
      body.swing();
      look(m, t, noted(`cine ${name}`), true, isOpen(name, null, t / 60));
    }
  }
  body.animator.setCinematicPose(null, 0);
  return out;
}

/**
 * What is left over the limits, each by name with its depth in millimetres (degrees for elbows and wrists) and its number of
 * ticks looked at. A leg right through the coat counts as 1000. Nothing may be added, or get deeper or longer, unseen.
 */
const LEFT: readonly (readonly [id: string, most: number, ticks: number])[] = [
  ['idle: coat, thighL', 36, 13], ['idle: coat, thighR', 37, 18],
  ['run: umbrella in leg R', 26, 2], ['run: coat, thighL', 29, 1], ['run: coat, shinR', 16, 2], ['run: coat, thighR', 23, 2],
  ['run: foot L in floor', 22, 4], ['run: foot R in floor', 22, 2], ['run: coat, footR', 26, 1],
  ['jump: hand L in leg L', 32, 1], ['jump: coat, footR', 41, 5],
  ['land: coat, thighL', 28, 1], ['land: wrist R bent', 66, 3],
  ['dash: foot L in floor', 30, 2],
  ['guard: hand L in leg L', 18, 1], ['guard: wrist R bent', 87, 13], ['guard: coat, thighL', 34, 7],
  ['guardHit: wrist R bent', 102, 17], ['guardHit: coat, thighL', 19, 1],
  ['stagger: umbrella in leg R', 45, 1], ['stagger: wrist R bent', 80, 1], ['stagger: coat, thighR', 83, 33],
  ['perfectGuard: coat, thighL', 35, 13], ['perfectGuard: wrist L bent', 78, 9], ['perfectGuard: wrist R bent', 111, 21],
  ['perfectGuard: hand L in leg L', 56, 1],
  ['hit: coat, thighR', 39, 11],
  ['sidestep: coat, thighR', 26, 1], ['sidestep: wrist L bent', 86, 12], ['sidestep: coat, right through, shinR', 1001, 1],
  ['sidestep: hand L in leg L', 38, 1],
  ['roll: coat, thighL', 69, 2], ['roll: foot R in floor', 29, 1], ['roll: elbow L backward', 172, 5], ['roll: foot L in floor', 71, 2],
  ['roll: hand L in floor', 68, 3], ['roll: hand R in floor', 65, 1], ['roll: umbrella in head', 47, 1], ['roll: umbrella in floor', 118, 1],
  ['roll: umbrella in trunk', 49, 1], ['roll: coat, thighR', 37, 2], ['roll: wrist R bent', 174, 13], ['roll: elbow R raised', 154, 2],
  ['roll: wrist L bent', 90, 5], ['roll: elbow L raised', 180, 3], ['roll: umbrella in leg R', 74, 9], ['roll: elbow L closed', 180, 5],
  ['roll: hand R in leg R', 70, 7],
  ['grab: coat, thighR', 104, 2], ['grab: wrist R bent', 67, 1], ['grab: wrist L bent', 81, 8], ['grab: umbrella in leg R', 24, 4],
  ['throwing: coat, thighL', 36, 1], ['throwing: wrist R bent', 110, 13], ['throwing: coat, thighR', 17, 2],
  ['splat: coat, thighR', 31, 15], ['splat: wrist R bent', 92, 40], ['splat: coat, thighL', 33, 1],
  ['slip: wrist R bent', 126, 11], ['slip: coat, thighL', 49, 1],
  ['down: coat, thighL', 22, 2], ['down: wrist R bent', 85, 17], ['down: foot L in floor', 22, 1], ['down: coat, thighR', 19, 1],
  ['getup: wrist R bent', 156, 13], ['getup: coat, thighR', 22, 1], ['getup: foot R in floor', 70, 5], ['getup: coat, thighL', 65, 2],
  ['getup: elbow L closed', 159, 4], ['getup: wrist L bent', 91, 1],
  ['intro: coat, thighR', 34, 40], ['intro: wrist R bent', 109, 4], ['intro: coat, thighL', 36, 3],
  ['win: coat, thighR', 33, 31], ['win: coat, thighL', 18, 3],
  ['lose: coat, thighR', 41, 3], ['lose: wrist R bent', 72, 82], ['lose: hand L in leg L', 43, 79], ['lose: coat, thighL', 55, 13],
  ['light1 (10+3+22): coat, thighR', 33, 4], ['light1 (10+3+22): coat, thighL', 24, 1], ['light1 (10+3+22): wrist R bent', 145, 22],
  ['light1 (10+3+22): elbow R closed', 163, 2], ['light1 (10+3+22): umbrella in trunk', 31, 1], ['light1 (10+3+22): hand L in leg L', 47, 15],
  ['light2 (10+3+22): coat, thighR', 42, 6], ['light2 (10+3+22): wrist R bent', 105, 30], ['light2 (10+3+22): hand L in leg L', 20, 10],
  ['light2 (10+3+22): coat, right through, thighR', 1001, 1],
  ['light3 (11+3+24): coat, thighL', 31, 1], ['light3 (11+3+24): wrist R bent', 120, 32], ['light3 (11+3+24): coat, thighR', 32, 3],
  ['light3 (11+3+24): hand L in leg L', 25, 4],
  ['light4 (14+3+28): coat, thighL', 19, 1], ['light4 (14+3+28): coat, thighR', 34, 2], ['light4 (14+3+28): wrist R bent', 102, 26],
  ['heavy1 (11+7+23): coat, thighL', 25, 1], ['heavy1 (11+7+23): hand L in leg L', 42, 6], ['heavy1 (11+7+23): wrist R bent', 93, 9],
  ['heavy1 (11+7+23): coat, right through, thighL', 1001, 1],
  ['heavy2 (13+3+31): coat, thighR', 66, 10], ['heavy2 (13+3+31): forearm R in head', 17, 1], ['heavy2 (13+3+31): wrist L bent', 155, 1],
  ['heavy2 (13+3+31): wrist R bent', 140, 31], ['heavy2 (13+3+31): coat, right through, thighR', 1001, 6],
  ['heavy2 (13+3+31): hand L in leg L', 26, 10],
  ['heavy3 (16+3+30): hand L in leg L', 25, 1], ['heavy3 (16+3+30): hand L in leg R', 30, 1], ['heavy3 (16+3+30): forearm L in trunk', 92, 10],
  ['heavy3 (16+3+30): wrist L bent', 94, 15], ['heavy3 (16+3+30): wrist R bent', 103, 16], ['heavy3 (16+3+30): hand L in trunk', 42, 2],
  ['heavy3 (16+3+30): coat, thighL', 76, 4], ['heavy3 (16+3+30): elbow R closed', 154, 2], ['heavy3 (16+3+30): coat, thighR', 54, 3],
  ['heavy3 (16+3+30): umbrella in trunk', 67, 2], ['heavy3 (16+3+30): umbrella in leg R', 16, 1],
  ['smash (14+3+28): hand L in leg L', 27, 2], ['smash (14+3+28): coat, thighL', 32, 2], ['smash (14+3+28): forearm L in trunk', 109, 2],
  ['smash (14+3+28): hand L in trunk', 54, 1], ['smash (14+3+28): wrist R bent', 119, 28], ['smash (14+3+28): wrist L bent', 70, 5],
  ['smash (14+3+28): coat, thighR', 43, 4],
  ['hammer (15+3+28): coat, thighR', 50, 7], ['hammer (15+3+28): wrist R bent', 154, 10], ['hammer (15+3+28): coat, thighL', 30, 5],
  ['hammer (15+3+28): umbrella in trunk', 41, 1], ['hammer (15+3+28): umbrella in head', 46, 1], ['hammer (15+3+28): wrist L bent', 70, 4],
  ['hammer (15+3+28): hand L in leg L', 29, 1],
  ['air1 (7+3+14): coat, thighR', 75, 3], ['air1 (7+3+14): wrist R bent', 104, 21], ['air1 (7+3+14): coat, right through, thighL', 1001, 1],
  ['air2 (7+3+14): coat, thighL', 24, 2], ['air2 (7+3+14): umbrella in head', 48, 1], ['air2 (7+3+14): wrist R bent', 101, 19],
  ['air2 (7+3+14): foot L in floor', 29, 2],
  ['air3 (8+3+16): wrist L bent', 153, 6], ['air3 (8+3+16): wrist R bent', 140, 27], ['air3 (8+3+16): hand R in trunk', 24, 1],
  ['air3 (8+3+16): umbrella in trunk', 77, 1], ['air3 (8+3+16): coat, thighR', 19, 1],
  ['slam (10+10+22): coat, right through, shinL', 1001, 1], ['slam (10+10+22): coat, right through, footL', 1001, 1],
  ['slam (10+10+22): coat, thighR', 34, 3], ['slam (10+10+22): wrist R bent', 122, 23], ['slam (10+10+22): umbrella in floor', 34, 4],
  ['dash (9+4+24): coat, thighL', 27, 2], ['dash (9+4+24): forearm R in trunk', 43, 1], ['dash (9+4+24): wrist R bent', 161, 31],
  ['dash (9+4+24): coat, thighR', 59, 3], ['dash (9+4+24): wrist L bent', 102, 1], ['dash (9+4+24): coat, right through, shinL', 1001, 1],
  ['dash (9+4+24): umbrella in head', 22, 1],
  ['dashHeavy (13+3+28): coat, thighL', 36, 1], ['dashHeavy (13+3+28): umbrella in floor', 94, 3], ['dashHeavy (13+3+28): wrist R bent', 97, 29],
  ['dashHeavy (13+3+28): elbow R raised', 189, 2], ['dashHeavy (13+3+28): coat, thighR', 53, 4], ['dashHeavy (13+3+28): wrist L bent', 116, 2],
  ['dashHeavy (13+3+28): elbow R closed', 152, 6],
  ['special (12+1+16): coat, thighR', 41, 8], ['special (12+1+16): umbrella in floor', 106, 2], ['special (12+1+16): wrist R bent', 106, 20],
  ['ultOpener (24+10+40): coat, thighL', 27, 1], ['ultOpener (24+10+40): coat, thighR', 47, 17], ['ultOpener (24+10+40): wrist R bent', 96, 44],
  ['launched -3: coat, thighR', 34, 4], ['launched -3: umbrella in trunk', 106, 7], ['launched -3: wrist L bent', 116, 40],
  ['launched -3: umbrella in leg L', 42, 18], ['launched -3: umbrella in leg R', 71, 23], ['launched -3: wrist R bent', 72, 1],
  ['launched 3: umbrella in leg R', 67, 16], ['launched 3: coat, right through, thighL', 1001, 1], ['launched 3: wrist L bent', 111, 19],
  ['launched 3: umbrella in trunk', 92, 1], ['launched 3: coat, right through, shinL', 1001, 1], ['launched 3: umbrella in leg L', 59, 8],
  ['launched 3: coat, thighL', 95, 4], ['launched 3: hand L in leg L', 57, 21], ['launched 3: elbow L raised', 128, 5],
  ['launched 3: coat, footR', 37, 1], ['launched 3: coat, thighR', 31, 1],
  ['cine sign: coat, thighR', 29, 29],
  ['cine charge: coat, thighR', 41, 6], ['cine charge: coat, thighL', 17, 2],
  ['cine strike: coat, thighL', 21, 7], ['cine strike: coat, thighR', 23, 3], ['cine strike: coat, shinR', 21, 1],
  ['cine finish: coat, thighL', 28, 8], ['cine finish: elbow R raised', 116, 5], ['cine finish: hand L in leg L', 57, 9],
  ['cine finish: coat, thighR', 29, 6], ['cine finish: wrist R bent', 169, 43], ['cine finish: hand L in trunk', 55, 1],
  ['cine finish: coat, shinL', 35, 1],
  ['cine aftermath: wrist R bent', 125, 13], ['cine aftermath: coat, thighR', 34, 1], ['cine aftermath: elbow R closed', 161, 1],
  ['cine aftermath: coat, thighL', 36, 17],
];

describe('Sable Orrin in every pose and move', () => {
  beforeAll(async () => {
    await loadSteps();
    (FIGHTING as unknown as [string, unknown, unknown][])[6] = ['sable', SABLE_STYLE, ORRIN];
  });

  it('puts no arm into themselves, no leg through the coat and no foot into the floor', () => {
    const over = [...survey()].filter(([id, { most, count }]) => !LEFT.some(([name, mm, ticks]) => name === id && most * 1000 <= mm && count <= ticks));
    const by = new Map<string, string[]>();
    for (const [id, { most, at, from, to, count }] of over) {
      const [name, what] = id.split(': ') as [string, string];
      by.set(name, [...(by.get(name) ?? []), `${what} ${(most * 1000).toFixed(0)}@${at} ${from}-${to}x${count}`]);
    }
    expect([...by].map(([name, all]) => `${name}: ${all.join('; ')}`)).toEqual([]);
  }, 60_000);
});
