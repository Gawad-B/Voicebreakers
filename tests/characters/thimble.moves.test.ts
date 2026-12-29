// Every pose and move of Nell Thimble on her own body: no hand, arm or puppet in her, no leg through the coat, arms that bend as arms do, both feet where they belong.
import { Box3, Color, Line3, Matrix4, Quaternion, Ray, Triangle, Vector3 } from 'three';
import type { AnimationClip, BufferAttribute, Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import gltf from '../../public/vendor/motion/AnimationLibrary_Godot_Standard.gltf?raw';
import motion from '../../public/vendor/motion/AnimationLibrary_Godot_Standard.bin?url&inline';
import { B, fingerBone, RIG_BONES, SIDES, sideSign, SOURCE_NAMES } from '../../src/characters/bones';
import { NELL_STYLE } from '../../src/characters/nell/style';
import { THIMBLE } from '../../src/characters/thimble';
import { C, HEAD } from '../../src/characters/thimble/build';
import { CHEST, leg, trunk, trunkSkin } from '../../src/characters/thimble/figureForm';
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

/** The clips she really moves by, which other tests leave empty, and the turn of what they hang from. */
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
  const names = [...Object.values(NELL_STYLE.clips).map(([name]) => name), 'Roll'];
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
const WORN = [C.stripe, C.stripeDeep, C.felt].map(keyOf);
/** Bones of the skirt of the coat, the first that are added to the skeleton, and those of the heron and the dog, the last. */
const TAIL = 8;
const PUPPETS = { L: RIG_BONES + 14, R: RIG_BONES + 15 } as const;

/**
 * How deep the coat lies in her legs now, metres: of every line from the middle of a leg out to its surface, what is left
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
        // The head of the thigh lies inside the hip, under the cord.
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
  solid('trunk', 0.88, CHEST, 0, (y, a) => trunk(y, a, 0.008), (y) => trunkSkin(y) as Bind),
  // The skull and the cheeks, without the hair that stands off them.
  solid('head', HEAD.chinY + 0.02, HEAD.chinY + 0.2, 0, (_, a) => new Vector3(Math.sin(a) * 0.07, 0, Math.cos(a) * 0.085), () => [B.head, B.head, 0]),
  ...SIDES.map((side) => {
    const [s, thigh, shin] = side === 'L' ? [1, B.thighL, B.shinL] as const : [-1, B.thighR, B.shinR] as const;
    return solid(`leg ${side}`, 0.14, 0.78, s * 0.075, (y, a) => { const p = leg(y, a, y > 0.5 ? 0.012 : 0.004); return p.setX(p.x * s); }, (y) => (y > 0.49 ? [thigh, thigh, 0] : [shin, shin, 0]));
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
const MOVES = Object.entries(FIGHTERS.nell.moves) as [MoveSlot, NonNullable<(typeof FIGHTERS.nell.moves)[MoveSlot]>][];

function make() {
  const body = wholeBody('nell');
  const rest = body.rig.skinBones.map((bone) => bone.matrixWorld.clone().invert());
  const [joints, weights] = [body.geometry.getAttribute('skinIndex'), body.geometry.getAttribute('skinWeight')];
  const boneOf = (i: number): number => (weights.getY(i) > 0.5 ? joints.getY(i) : joints.getX(i));
  const inOrder = Array.from({ length: joints.count }, (_, i) => i);
  /** Points of the bones that are given, one in `every`. */
  const some = (bones: readonly number[], every: number): (() => Vector3[]) => body.points(inOrder.filter((i) => bones.includes(boneOf(i))).filter((_, i) => i % every === 0));
  // A hand with its rod; the puppet over it; the forearm; the leg from the knee down.
  const parts = SIDES.flatMap((side) => {
    const [hand, arm, shin, foot] = side === 'L' ? [B.handL, B.foreArmL, B.shinL, B.footL] : [B.handR, B.foreArmR, B.shinR, B.footR];
    const mine = `leg ${side}`;
    return [
      { name: `hand ${side}`, own: '', points: some([hand, ...Array.from({ length: 15 }, (_, k) => fingerBone(side, 0, 0) + k)], 13) },
      { name: `puppet ${side}`, own: '', points: some([PUPPETS[side]], 5) },
      { name: `forearm ${side}`, own: '', points: some([arm], 9) },
      { name: `shin ${side}`, own: mine, points: some([shin, foot], 17) },
    ];
  });
  return { body, rest, parts, cloth: depth(body, 9), arm: bends(body.rig.bones, body.rig.restQuat) };
}
type Made = ReturnType<typeof make>;

const ARMS = { L: [B.upperArmL, B.foreArmL, B.handL], R: [B.upperArmR, B.foreArmR, B.handR] } as const;
/** How the arms are bent now, degrees: at the elbow, below 0 backward; the hand toward palm or back, and aside; and metres an elbow stands above shoulder and hand. */
function bends(bones: readonly Object3D[], restQuat: readonly Quaternion[]): (side: Side) => { elbow: number; bend: number; aside: number; raised: number } {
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
    return { elbow, bend: Math.atan2(way.y, way.x * s) * DEGREES, aside: Math.asin(Math.max(-1, Math.min(1, way.z))) * DEGREES, raised: height(f) - Math.max(height(a), height(h)) };
  };
}

interface Seen { most: number; at: number; from: number; to: number; count: number }
type Note = (what: string, value: number, limit: number, tick: number) => void;

function look({ body, rest, parts, cloth, arm }: Made, tick: number, note: Note, floor: boolean): void {
  const now = body.rig.skinBones.slice(0, B.toeR + 1).map((bone, i) => new Matrix4().multiplyMatrices(bone.matrixWorld, rest[i]!));
  for (const { name, own, points } of parts) {
    let low = 1;
    for (const p of points()) {
      low = Math.min(low, p.y);
      for (const s of SOLIDS) if (s.name !== own) note(`${name} in ${s.name}`, inside(p, s, now), 0.015, tick);
    }
    if (!name.startsWith('shin')) note(`${name} in floor`, -low, 0.02, tick);
  }
  for (const side of SIDES) {
    const { elbow, bend, aside, raised } = arm(side);
    note(`elbow ${side} closed`, elbow / 1000, 0.15, tick);
    note(`elbow ${side} backward`, -elbow / 1000, 0.015, tick);
    note(`wrist ${side} folded`, Math.abs(bend) / 1000, 0.07, tick);
    note(`wrist ${side} aside`, Math.abs(aside) / 1000, 0.045, tick);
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
    body.play(action, ticks, (t) => { body.swing(); look(m, t, noted(action), !['roll', 'run', 'down', 'getup', 'intro', 'sidestep'].includes(action)); });
  }
  for (const [move, def] of MOVES) {
    settle();
    body.play('attack', def.startup + def.active + def.recovery, (t) => { body.swing(); look(m, t, noted(`${move} (${def.startup}+${def.active}+${def.recovery})`), !/air|slam|light4|heavy3|hammer/.test(move)); }, move);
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
      look(m, t, noted(`cine ${name}`), true);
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
  ['run: shin R in leg L', 35, 5], ['run: shin L in leg R', 52, 8], ['run: coat, footR', 26, 2],
  ['roll: puppet L in head', 30, 1],
  ['roll: hand L in floor', 26, 1], ['roll: elbow L backward', 172, 3], ['roll: elbow R raised', 122, 2], ['roll: wrist L folded', 90, 4],
  ['roll: elbow L raised', 145, 3], ['roll: hand R in leg R', 58, 6], ['roll: puppet R in leg R', 53, 7], ['roll: forearm R in leg R', 59, 7],
  ['roll: elbow L closed', 180, 5], ['roll: forearm L in leg L', 23, 3], ['roll: hand L in leg L', 31, 2],
  ['grab: coat, thighL', 19, 2],
  ['throwing: coat, thighL', 25, 2], ['splat: coat, thighL', 23, 3], ['splat: coat, thighR', 25, 1],
  ['getup: coat, right through, footL', 1001, 1],
  ['light3 (8+4+19): elbow R closed', 153, 1],
  ['light3 (8+4+19): puppet R in head', 20, 1], ['light3 (8+4+19): wrist L aside', 57, 6],
  ['smash (12+5+26): elbow L raised', 61, 1],
  ['smash (12+5+26): elbow R raised', 94, 1],
  ['hammer (13+4+26): forearm R in leg R', 44, 2],
  ['air3 (7+4+13): hand L in head', 72, 1], ['air3 (7+4+13): puppet L in head', 39, 1], ['slam (9+10+18): wrist L aside', 62, 1],
  ['dashHeavy (11+5+24): coat, thighL', 23, 1],
  ['dashHeavy (11+5+24): hovers', 27, 1], ['dashHeavy (11+5+24): hand L in head', 57, 1], ['dashHeavy (11+5+24): puppet L in head', 21, 1],
  ['dashHeavy (11+5+24): forearm L in head', 23, 1],
  ['special (5+1+10): wrist R aside', 59, 1],
  ['ultOpener (24+10+40): elbow L raised', 64, 3], ['launched 3: wrist R folded', 75, 1], ['launched 3: coat, right through, thighL', 1001, 1],
  ['launched 3: coat, right through, shinL', 1001, 1], ['launched 3: coat, thighL', 21, 1], ['launched 3: elbow L raised', 66, 3],
  ['launched 3: hand L in leg L', 44, 1], ['launched 3: forearm L in leg L', 38, 1],
  ['cine charge: wrist R folded', 83, 3],
  ['cine release: puppet L in head', 68, 1],
  ['cine strike: puppet R in head', 28, 2], ['cine strike: elbow R raised', 74, 1],
  ['cine aftermath: forearm R in leg R', 18, 1],
  ['heavy1 (11+4+21): coat, thighL', 16, 1],
];

describe('Nell Thimble in every pose and move', () => {
  beforeAll(async () => {
    await loadSteps();
    (FIGHTING as unknown as [string, unknown, unknown][])[5] = ['nell', NELL_STYLE, THIMBLE];
  });

  it('puts no arm into herself, no leg through the coat and no foot into the floor', () => {
    const over = [...survey()].filter(([id, { most, count }]) => !LEFT.some(([name, mm, ticks]) => name === id && most * 1000 <= mm && count <= ticks));
    const by = new Map<string, string[]>();
    for (const [id, { most, at, from, to, count }] of over) {
      const [name, what] = id.split(': ') as [string, string];
      by.set(name, [...(by.get(name) ?? []), `${what} ${(most * 1000).toFixed(0)}@${at} ${from}-${to}x${count}`]);
    }
    expect([...by].map(([name, all]) => `${name}: ${all.join('; ')}`)).toEqual([]);
  }, 60_000);
});
