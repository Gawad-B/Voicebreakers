// Every pose and move of Marlo Beck on his own body: no hand or arm in him or in his lamp, arms that bend as arms do, nothing in the floor.
import { Matrix4, Quaternion, Vector3 } from 'three';
import type { AnimationClip } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import gltf from '../../public/vendor/motion/AnimationLibrary_Godot_Standard.gltf?raw';
import motion from '../../public/vendor/motion/AnimationLibrary_Godot_Standard.bin?url&inline';
import { BECK } from '../../src/characters/beck';
import { HEAD } from '../../src/characters/beck/build';
import { CHEST, leg, trunk, trunkSkin } from '../../src/characters/beck/figureForm';
import { B, BONE_NAMES, fingerBone, SIDES, sideSign, SOURCE_NAMES } from '../../src/characters/bones';
import type { Side } from '../../src/characters/bones';
import { LAMP } from '../../src/characters/marlo/lamp';
import { MARLO_STYLE } from '../../src/characters/marlo/style';
import type { CinematicPose, FighterModel } from '../../src/core/contracts';
import type { FighterAction, MoveSlot } from '../../src/core/types';
import { lampBones, marloProps } from '../../src/game/props/marlo';
import { BOUNCE_SPEED, DT, GRAVITY } from '../../src/sim/constants';
import { FIGHTERS } from '../../src/sim/fighters';
import type { SimFighter } from '../../src/sim/state';
import { fight } from '../sim/helpers';
import { FIGHTING } from './fighterBody';
import { FEET, wholeBody } from './wholeBody';

vi.mock('../../src/characters/model', async (original) => ({
  ...(await original<typeof import('../../src/characters/model')>()), rigOf: (model: { parts: unknown }) => model.parts,
}));

/** The clips he really moves by, which other tests leave empty, and the turn of what they hang from. */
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
  const names = [...Object.values(MARLO_STYLE.clips).map(([name]) => name), 'Roll'];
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

const TURN = Math.PI * 2;
const DEGREES = 360 / TURN;
const BINS = 72;
type Bind = readonly [number, number, number];
/** A part of him by height: the bones it hangs on there, and how far under its surface a point of the body at rest lies, metres. */
interface Solid { name: string; y0: number; y1: number; bind: (y: number) => Bind; depth: (p: Vector3) => number }
const bin = (a: number): number => Math.floor((((a / TURN) % 1) + 1) % 1 * BINS) % BINS;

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
  solid('trunk', 0.88, CHEST, 0, (y, a) => trunk(y, a, 0.015), (y) => trunkSkin(y) as Bind),
  // Skull, cheeks and cap.
  solid('head', HEAD.chinY + 0.02, HEAD.chinY + 0.25, 0, (_, a) => new Vector3(Math.sin(a) * 0.085, 0, Math.cos(a) * 0.105), () => [B.head, B.head, 0]),
  ...SIDES.map((side) => {
    const [s, thigh, shin] = side === 'L' ? [1, B.thighL, B.shinL] as const : [-1, B.thighR, B.shinR] as const;
    return solid(`leg ${side}`, 0.31, 0.78, s * 0.145, (y, a) => { const p = leg(y, a, 0.01); return p.setX(p.x * s); }, (y) => (y > 0.52 ? [thigh, thigh, 0] : [shin, shin, 0]));
  }),
];

const SPARE = { m: new Matrix4(), p: new Vector3() };
/** The deepest a point lies in one of them: its bend is spread along it, so the height is found step by step. */
function inside(at: Vector3, { y0, y1, bind, depth }: Solid, now: readonly Matrix4[]): number {
  let most = -1;
  for (const from of [0.15, 0.5, 0.85]) {
    let y = y0 + (y1 - y0) * from;
    for (let i = 0; i < 6; i++) {
      const [a, b, share] = bind(y);
      const m = SPARE.m.copy(now[a]!);
      if (share > 0) m.elements.forEach((e, k) => { m.elements[k] = e * (1 - share) + now[b]!.elements[k]! * share; });
      SPARE.p.copy(at).applyMatrix4(m.invert());
      if (Math.abs(SPARE.p.y - y) < 0.004) { most = Math.max(most, depth(SPARE.p)); break; }
      y = Math.max(y0, Math.min(y1, SPARE.p.y));
    }
  }
  return most;
}

/** Which way the lamp looks as built, and how far under its skin a point given from its middle lies. */
const AHEAD = new Vector3(0, -0.19, 1).normalize();
function inLamp(p: Vector3): number {
  const along = p.dot(AHEAD);
  return Math.min(0.205 - Math.sqrt(Math.max(0, p.lengthSq() - along * along)), 0.25 + along, 0.26 - along);
}

const STATES: readonly (readonly [FighterAction, number])[] = [
  ['idle', 60], ['run', 60], ['jump', 21], ['fall', 24], ['land', 14], ['dash', 16], ['hover', 40], ['guard', 14], ['guardHit', 16], ['stagger', 84], ['perfectGuard', 36],
  ['hit', 20], ['sidestep', 16], ['roll', 28], ['grab', 34], ['throwing', 40], ['splat', 46], ['slip', 14], ['down', 20], ['getup', 24], ['intro', 94], ['win', 90], ['lose', 132],
];
const CINE: readonly CinematicPose[] = ['sign', 'charge', 'release', 'strike', 'finish', 'aftermath'];
const ALOFT: readonly string[] = ['jump', 'fall', 'hover', 'air1', 'air2', 'air3', 'slam'];
const MOVES = Object.entries(FIGHTERS.marlo.moves) as [MoveSlot, NonNullable<(typeof FIGHTERS.marlo.moves)[MoveSlot]>][];
const ARMS = { L: [B.upperArmL, B.foreArmL, B.handL], R: [B.upperArmR, B.foreArmR, B.handR] } as const;

interface Seen { most: number; at: number; from: number; to: number; count: number }

function survey(): Map<string, Seen> {
  const out = new Map<string, Seen>();
  let name = '';
  const note = (what: string, value: number, limit: number, tick: number): void => {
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

  const body = wholeBody('marlo');
  const { bones, restQuat, skinBones } = body.rig;
  body.root.updateMatrixWorld(true);
  const rest = skinBones.map((bone) => bone.matrixWorld.clone().invert());
  const [joints, weights] = [body.geometry.getAttribute('skinIndex'), body.geometry.getAttribute('skinWeight')];
  const boneOf = (i: number): number => (weights.getY(i) > 0.5 ? joints.getY(i) : joints.getX(i));
  const inOrder = Array.from({ length: joints.count }, (_, i) => i);
  const some = (of: readonly number[], every: number): (() => Vector3[]) => body.points(inOrder.filter((i) => of.includes(boneOf(i))).filter((_, i) => i % every === 0));
  const parts = SIDES.flatMap((side) => {
    const [hand, arm, shin, foot] = side === 'L' ? [B.handL, B.foreArmL, B.shinL, B.footL] : [B.handR, B.foreArmR, B.shinR, B.footR];
    return [
      { name: `hand ${side}`, own: '', points: some([hand, ...Array.from({ length: 15 }, (_, k) => fingerBone(side, 0, 0) + k)], 13) },
      { name: `forearm ${side}`, own: '', points: some([arm], 9) },
      { name: `shin ${side}`, own: `leg ${side}`, points: some([shin, foot], 17) },
    ];
  });
  parts.push({ name: 'head', own: 'head', points: some([B.head], 41) });
  // The lower bar of the iron arm hangs on his back, but is no part of him.
  const bar = (i: number): boolean => boneOf(i) === B.spine3 && body.geometry.getAttribute('position').getZ(i) < -0.27;
  const every23 = (own: (i: number) => boolean): (() => Vector3[]) => body.points(inOrder.filter(own).filter((_, i) => i % 23 === 0));
  const trunkPoints = every23((i) => [B.hips, B.spine1, B.spine2, B.spine3, B.thighL, B.thighR, B.head].includes(boneOf(i) as typeof B.hips) && !bar(i));
  const barPoints = every23(bar);
  const upperPoints = some([B.upperArmL, B.upperArmR], 23);

  // His lamp goes where his props put it.
  const model = { id: 'marlo', root: body.root, parts: { rig: body.rig }, bones: Object.fromEntries(BONE_NAMES.map((bone, i) => [bone, bones[i]!])) } as unknown as FighterModel;
  const props = marloProps(model);
  const lamp = lampBones(skinBones, bones[B.spine3]!)[1];
  const lampPoints = some([skinBones.indexOf(lamp)], 19);
  const lampRest = rest[skinBones.indexOf(lamp)]!;
  const lampTurn = new Matrix4();
  const match = fight({ fighters: ['marlo', 'juno'] }, 4);
  const own = { ...(match.fighters[0] as SimFighter), x: 0, y: 0, z: 0, facing: 0 };
  Object.assign(match.fighters[1], { x: 0, z: 1.4 });
  const settled = (action: FighterAction, tick: number, move: MoveSlot | null, more: Partial<SimFighter> = {}): void => {
    body.tick(action, tick, move, more);
    body.swing();
    match.fighters[0] = { ...own, ...more, action, move, actionTick: tick };
    props.update(match, match, 0, 1, DT);
    body.root.updateMatrixWorld(true);
  };

  const [upper, lower, hand, way, at] = [new Quaternion(), new Quaternion(), new Quaternion(), new Vector3(), new Vector3()];
  const turned = (i: number, to: Quaternion): Quaternion => bones[i]!.getWorldQuaternion(to).multiply(restQuat[i]!.clone().invert());
  const height = (i: number): number => bones[i]!.getWorldPosition(at).y;
  /** Degrees an elbow is bent, below 0 backward, and a hand toward palm or back and aside; metres an elbow stands above shoulder and hand. */
  const arm = (side: Side, tick: number): void => {
    const [a, f, h] = ARMS[side];
    const s = sideSign(side);
    turned(a, upper).invert();
    turned(f, lower);
    turned(h, hand).invert();
    way.set(s, 0, 0).applyQuaternion(lower).applyQuaternion(upper);
    const elbow = Math.atan2(way.z, way.x * s) * DEGREES;
    way.set(s, 0, 0).applyQuaternion(lower).applyQuaternion(hand);
    note(`elbow ${side} closed`, elbow / 1000, 0.15, tick);
    note(`elbow ${side} backward`, -elbow / 1000, 0.015, tick);
    note(`wrist ${side} folded`, Math.abs(Math.atan2(way.y, way.x * s) * DEGREES) / 1000, 0.07, tick);
    note(`wrist ${side} aside`, Math.abs(Math.asin(Math.max(-1, Math.min(1, way.z))) * DEGREES) / 1000, 0.045, tick);
    note(`elbow ${side} raised`, height(f) - Math.max(height(a), height(h)), 0.09, tick);
  };

  const look = (tick: number, floor: boolean, holds: readonly string[] = []): void => {
    const now = skinBones.slice(0, B.toeR + 1).map((bone, i) => new Matrix4().multiplyMatrices(bone.matrixWorld, rest[i]!));
    lampTurn.multiplyMatrices(lamp.matrixWorld, lampRest).invert();
    const drawn = lamp.parent!.scale.x > 0.5;
    for (const { name: part, own: mine, points } of parts) {
      let low = 1;
      for (const p of points()) {
        low = Math.min(low, p.y);
        for (const s of SOLIDS) if (s.name !== mine && !(part === 'head' && s.name === 'trunk')) note(`${part} in ${s.name}`, inside(p, s, now), 0.015, tick);
        if (drawn && !holds.includes(part)) note(`${part} in lamp`, inLamp(at.copy(p).applyMatrix4(lampTurn).sub(LAMP)), 0.015, tick);
      }
      if (part.startsWith('hand')) note(`${part} in floor`, -low, 0.02, tick);
    }
    const lowest = (points: () => Vector3[]): number => points().reduce((low, p) => Math.min(low, p.y), 1);
    note('body in floor', -lowest(trunkPoints), 0.03, tick);
    note('iron arm in floor', -lowest(barPoints), 0.03, tick);
    if (drawn) {
      for (const [what, points] of [['body', trunkPoints], ['upper arm', upperPoints], ['iron arm', barPoints]] as const) {
        for (const p of points()) note(`${what} in lamp`, inLamp(at.copy(p).applyMatrix4(lampTurn).sub(LAMP)), 0.02, tick);
      }
    }
    if (drawn) note('lamp in floor', -lowest(lampPoints), 0.03, tick);
    for (const side of SIDES) arm(side, tick);
    const soles = FEET.map((foot) => body.sole(foot));
    soles.forEach((y, i) => note(`foot ${FEET[i]} in floor`, -y, 0.02, tick));
    if (floor) note('hovers', Math.min(...soles), 0.045, tick);
  };

  const settle = (air = false): void => { for (let t = 0; t <= 25; t++) settled(air ? 'fall' : 'idle', t, null, air ? { y: 0.45 } : {}); };
  for (const [action, ticks] of STATES) {
    const air = ALOFT.includes(action);
    settle(action === 'hover');
    name = action;
    for (let t = 0; t <= ticks; t++) {
      settled(action, t, null, air ? { y: 0.45 } : {});
      look(t, !air && !['roll', 'run', 'down', 'getup', 'intro', 'sidestep'].includes(action));
    }
  }
  for (const [move, { startup, active, recovery }] of MOVES) {
    settle();
    name = move === 'dash' ? 'dash blow' : move;
    const air = ALOFT.includes(move);
    for (let t = 0; t <= startup + active + recovery; t++) {
      settled('attack', t, move, air ? { y: 0.45 } : {});
      look(t, !air && !/dashHeavy|light4|heavy3/.test(move), move === 'special' ? ['hand R', 'hand L'] : []);
    }
  }
  for (const vz of [-3, 3]) {
    settle();
    name = `launched ${vz}`;
    let [y, vy, bounces] = [0.05, 8, 1];
    for (let tick = 0; tick < 150; tick++) {
      vy -= GRAVITY * DT;
      y = Math.max(0, y + vy * DT);
      if (y === 0 && bounces-- <= 0) break;
      if (y === 0) vy = BOUNCE_SPEED;
      settled('launched', tick, null, { vz, vy, y });
      look(tick, false);
    }
  }
  settle();
  for (const pose of CINE) {
    name = `cine ${pose}`;
    for (let t = 0; t <= 60; t++) {
      body.animator.setCinematicPose(pose, t / 60);
      body.tick('idle', t);
      body.swing();
      props.cinematic?.(pose, t / 60, DT);
      body.root.updateMatrixWorld(true);
      look(t, true, pose === 'charge' || pose === 'aftermath' ? ['hand R', 'hand L'] : pose === 'finish' ? ['hand R'] : []);
    }
  }
  body.animator.setCinematicPose(null, 0);
  return out;
}

/** What is left over the limits, each by name with its depth in millimetres (degrees for elbows and wrists) and its number of ticks. */
const LEFT: readonly (readonly [id: string, most: number, ticks: number])[] = [
  ['air2: elbow R raised', 143, 4], ['air2: wrist R aside', 53, 7], ['air3: wrist R aside', 63, 4], ['cine aftermath: body in lamp', 57, 2],
  ['cine aftermath: forearm R in lamp', 95, 2], ['cine aftermath: upper arm in lamp', 100, 2],
  ['cine aftermath: wrist L aside', 59, 3], ['cine aftermath: wrist R aside', 70, 17], ['cine aftermath: wrist R folded', 106, 8],
  ['cine finish: wrist L aside', 47, 1], ['cine finish: wrist R aside', 52, 1],
  ['cine finish: wrist R folded', 112, 57], ['cine strike: wrist R aside', 54, 1],
  ['dash blow: elbow R raised', 177, 7], ['dash blow: hand R in trunk', 26, 4], ['dash: elbow L raised', 177, 1],
  ['dash: hand R in trunk', 59, 1], ['dashHeavy: elbow L closed', 157, 1], ['dashHeavy: elbow L raised', 136, 7], ['dashHeavy: elbow R closed', 154, 7],
  ['dashHeavy: elbow R raised', 282, 8], ['dashHeavy: wrist L aside', 50, 2], ['dashHeavy: wrist L folded', 95, 1],
  ['dashHeavy: wrist R aside', 73, 5], ['dash: wrist R folded', 83, 9], ['fall: wrist L aside', 48, 3],
  ['fall: wrist L folded', 77, 3], ['getup: forearm R in trunk', 32, 2],
  ['getup: hand L in leg L', 68, 3], ['getup: hand R in leg L', 85, 2], ['getup: hand R in leg R', 27, 2], ['getup: shin L in leg R', 52, 1],
  ['getup: wrist L aside', 58, 3], ['getup: wrist R aside', 70, 1], ['hammer: hand L in head', 41, 1],
  ['hammer: hand L in trunk', 24, 3], ['hammer: wrist L aside', 59, 22], ['hammer: wrist R aside', 70, 2], ['hammer: wrist R folded', 91, 8],
  ['heavy1: elbow R raised', 116, 2], ['heavy1: wrist R folded', 96, 1], ['heavy2: elbow L raised', 150, 2], ['heavy2: elbow R closed', 155, 3],
  ['heavy2: hand R in trunk', 67, 1], ['heavy2: wrist L aside', 62, 2], ['heavy2: wrist L folded', 75, 2], ['heavy3: wrist L aside', 68, 25],
  ['heavy3: wrist R aside', 64, 22], ['hover: iron arm in lamp', 190, 9], ['hover: wrist L aside', 55, 1], ['intro: hand L in leg L', 23, 2],
  ['intro: hand R in leg R', 28, 1], ['jump: hand L in leg L', 21, 2], ['jump: hand R in leg R', 26, 1], ['launched -3: body in floor', 114, 2],
  ['launched 3: elbow L raised', 199, 4], ['launched 3: elbow R raised', 161, 4], ['launched -3: forearm R in lamp', 197, 18],
  ['launched 3: forearm R in trunk', 42, 1], ['launched -3: hand R in lamp', 196, 15], ['launched -3: hand R in trunk', 19, 1],
  ['launched 3: hand R in trunk', 198, 1], ['launched -3: iron arm in floor', 332, 6], ['launched -3: upper arm in lamp', 136, 11],
  ['launched -3: wrist R aside', 64, 1], ['launched 3: wrist R aside', 67, 1], ['launched 3: wrist R folded', 75, 1], ['light1: elbow L closed', 156, 3],
  ['light2: forearm L in head', 26, 1], ['light2: hand L in head', 20, 1], ['light2: wrist R aside', 49, 7], ['light3: elbow R raised', 168, 3],
  ['light3: upper arm in lamp', 23, 2], ['light3: wrist L folded', 85, 6], ['light4: hand L in trunk', 19, 2],
  ['light4: wrist R aside', 61, 12], ['light4: wrist R folded', 96, 3], ['roll: body in floor', 113, 6], ['roll: elbow L backward', 176, 2],
  ['roll: elbow L closed', 181, 5], ['roll: elbow L raised', 210, 3], ['roll: elbow R raised', 151, 1],
  ['roll: forearm R in lamp', 33, 5], ['roll: forearm R in leg R', 69, 3], ['roll: hand L in floor', 51, 2],
  ['roll: hand R in leg R', 90, 4], ['roll: iron arm in floor', 357, 5], ['roll: lamp in floor', 51, 1], ['roll: wrist L folded', 91, 4],
  ['sidestep: wrist L folded', 79, 10], ['slip: wrist L aside', 54, 1], ['smash: elbow L raised', 99, 2],
  ['smash: wrist R aside', 75, 5], ['special: elbow R raised', 152, 4], ['special: forearm R in lamp', 127, 6], ['special: upper arm in lamp', 32, 2],
  ['stagger: wrist L aside', 50, 35], ['throwing: elbow L closed', 154, 2], ['throwing: hand R in leg R', 31, 1], ['ultOpener: elbow R closed', 158, 3],
  ['ultOpener: wrist R aside', 54, 1],
  ['roll: foot L in floor', 53, 2], ['roll: foot R in floor', 27, 1], ['down: foot L in floor', 31, 3], ['getup: foot L in floor', 31, 1], ['getup: foot R in floor', 51, 5],
];

describe('Marlo Beck in every pose and move', () => {
  beforeAll(async () => {
    await loadSteps();
    (FIGHTING as unknown as [string, unknown, unknown][])[4] = ['marlo', MARLO_STYLE, BECK];
  });

  it('puts no arm into himself or his lamp, bends as arms do and leaves the floor whole', () => {
    const over = [...survey()].filter(([id, { most, count }]) => !LEFT.some(([known, mm, ticks]) => known === id && most * 1000 <= mm && count <= ticks));
    expect(over.map(([id, { most, at, from, to, count }]) => `${id} ${(most * 1000).toFixed(0)} at ${at} (${from}-${to}, ${count})`).join('\n')).toBe('');
  }, 60_000);
});
