// Every pose and move of Juno Kettle on her own body, with everything she wears: nothing goes through anything.
import { AnimationClip, Line3, Matrix4, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three';
import { describe, expect, it, vi } from 'vitest';
import bin from '../../public/vendor/motion/AnimationLibrary_Godot_Standard.bin?url&inline';
import gltf from '../../public/vendor/motion/AnimationLibrary_Godot_Standard.gltf?raw';
import { B, BONE_NAMES, RIG_BONES, SOURCE_NAMES } from '../../src/characters/bones';
import { drum } from '../../src/characters/kettle/boilerBarrel';
import { HEAD as HEAD_DIMS, PROPORTIONS } from '../../src/characters/kettle/build';
import { leg, trunk } from '../../src/characters/kettle/figureForm';
import { jacket } from '../../src/characters/kettle/figureJacket';
import { FIGHTERS } from '../../src/sim/fighters';
import type { CinematicPose, FighterModel } from '../../src/core/contracts';
import type { FighterAction, FighterId, MoveSlot } from '../../src/core/types';
import { BOUNCE_SPEED, DT, GRAVITY } from '../../src/sim/constants';
import { fight, input, step } from '../sim/helpers';
import { FIGHTING } from './fighterBody';
import type { WholeBody } from './wholeBody';
import { FEET, wholeBody } from './wholeBody';

vi.mock('../../src/characters/juno', async () => ({ JUNO: (await import('../../src/characters/kettle')).KETTLE }));
vi.mock('../../src/characters/model', () => ({ rigOf: (model: { parts: unknown }) => model.parts }));
// With the library's real clips, for what she runs, jumps and rolls in.
vi.mock('./fighterBody', async (original) => {
  const real = await original<typeof import('./fighterBody')>();
  return { ...real, fighterBody: (...a: Parameters<typeof real.fighterBody>) => {
    const made = real.fighterBody(...a);
    return { ...made, lib: { ...made.lib, ...motion() } };
  } };
});

interface Gltf {
  nodes: { name: string; rotation?: [number, number, number, number]; children?: number[] }[];
  accessors: { bufferView: number; byteOffset?: number; count: number; type: 'SCALAR' | 'VEC3' | 'VEC4' }[];
  bufferViews: { byteOffset?: number; byteStride?: number }[];
  animations: { name: string; channels: { sampler: number; target: { node: number; path: string } }[]; samplers: { input: number; output: number }[] }[];
}

/** Every fighter's clips read from the library's files, once: the loader needs a browser. */
const motion = vi.hoisted(() => {
  let read: { clips: Map<string, AnimationClip>; rootQuat: Quaternion } | undefined;
  return () => (read ??= clipsOf());
});

function clipsOf(): { clips: Map<string, AnimationClip>; rootQuat: Quaternion } {
  const file = JSON.parse(gltf) as Gltf;
  const data = new DataView(Uint8Array.from(atob(bin.slice(bin.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer);
  const numbers = (i: number): number[] => {
    const a = file.accessors[i]!;
    const view = file.bufferViews[a.bufferView]!;
    const size = a.type === 'SCALAR' ? 1 : a.type === 'VEC3' ? 3 : 4;
    const from = (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return Array.from({ length: a.count * size }, (_, k) => data.getFloat32(from + Math.floor(k / size) * (view.byteStride ?? size * 4) + (k % size) * 4, true));
  };
  const name = (i: number): string => file.nodes[i]!.name.replace(/[[\].:/]/g, '');
  const wanted = new Set([...FIGHTING.flatMap(([, style]) => Object.values(style.clips).map(([clip]) => clip)), 'Roll']);
  const clips = file.animations.filter((a) => wanted.has(a.name)).map((a) => new AnimationClip(a.name, -1, a.channels.filter((c) => c.target.path !== 'scale').map((c) => {
    const { input: times, output } = a.samplers[c.sampler]!;
    return c.target.path === 'rotation'
      ? new QuaternionKeyframeTrack(`${name(c.target.node)}.quaternion`, numbers(times), numbers(output))
      : new VectorKeyframeTrack(`${name(c.target.node)}.position`, numbers(times), numbers(output));
  })));
  const rootQuat = new Quaternion();
  for (let i = file.nodes.findIndex((_, n) => name(n) === SOURCE_NAMES[0]); (i = file.nodes.findIndex((n) => n.children?.includes(i))) >= 0;) {
    const { rotation } = file.nodes[i]!;
    if (rotation) rootQuat.premultiply(new Quaternion(...rotation));
  }
  return { clips: new Map(clips.map((c) => [c.name, c])), rootQuat };
}

const TURN = Math.PI * 2;
const BINS = 90;

/** How far under a closed surface a point lies, in metres and negative outside: given its distance from the axis by height and direction. */
function solid(y0: number, y1: number, ring: (y: number, a: number) => Vector3, middle: (y: number) => readonly [number, number]): (p: Vector3) => number {
  const rows = Math.round((y1 - y0) / 0.01);
  const table = Array.from({ length: rows + 1 }, (_, j) => {
    const y = y0 + ((y1 - y0) * j) / rows;
    const [x0, z0] = middle(y);
    const out = new Float32Array(BINS);
    for (let i = 0; i < BINS * 4; i++) {
      const p = ring(y, (i * TURN) / (BINS * 4));
      const a = Math.atan2(p.x - x0, p.z - z0);
      const k = Math.floor((((a / TURN) % 1) + 1) % 1 * BINS) % BINS;
      out[k] = Math.max(out[k]!, Math.hypot(p.x - x0, p.z - z0));
    }
    return out;
  });
  return (p) => {
    if (p.y <= y0 || p.y >= y1) return -1;
    const [x0, z0] = middle(p.y);
    const a = Math.atan2(p.x - x0, p.z - z0);
    const k = Math.floor((((a / TURN) % 1) + 1) % 1 * BINS) % BINS;
    const row = table[Math.round(((p.y - y0) / (y1 - y0)) * rows)]!;
    return Math.min(row[k]! - Math.hypot(p.x - x0, p.z - z0), p.y - y0, y1 - p.y);
  };
}

const LEVEL = 1.187;
/** Over the shoulders the chest draws in toward the neck. */
const chestRing = (y: number, a: number): Vector3 => {
  const p = jacket(Math.min(y, LEVEL), a);
  return y > LEVEL ? p.multiplyScalar(1 - (0.55 * (y - LEVEL)) / 0.13) : p;
};
/** Half her head with the hair on it, and its middle. */
const HEAD = { x: 0.075, y: 0.115, z: 0.09, at: new Vector3(0, HEAD_DIMS.chinY + 0.119, -0.008) } as const;

interface Solid { name: string; bones: readonly [number, number, number]; depth: (p: Vector3) => number }
const straight = (): readonly [number, number] => [0, 0];
const SOLIDS: readonly Solid[] = [
  { name: 'chest', bones: [B.spine2, B.spine3, 0.6], depth: solid(1.05, 1.3, chestRing, straight) },
  { name: 'hips', bones: [B.hips, B.hips, 0], depth: solid(0.82, 1.0, (y, a) => trunk(y, a, 0.004), straight) },
  { name: 'barrel', bones: [B.spine2, B.spine3, 0.6], depth: solid(0.912, 1.328, (y, a) => drum(y, a), () => [0, -0.235]) },
  { name: 'head', bones: [B.head, B.head, 0], depth: (p) => (1 - Math.hypot((p.x - HEAD.at.x) / HEAD.x, (p.y - HEAD.at.y) / HEAD.y, (p.z - HEAD.at.z) / HEAD.z)) * HEAD.x },
  ...([[B.thighL, 1], [B.thighR, -1]] as const).map(([bone, s]): Solid => ({
    name: s > 0 ? 'left thigh' : 'right thigh', bones: [bone, bone, 0],
    depth: solid(0.5, 0.8, (y, a) => { const p = leg(y, a, 0.004); return p.setX(p.x * s); }, () => [s * 0.095, 0]),
  })),
];

const BARREL = SOLIDS.find((s) => s.name === 'barrel')!;

const inverse = new Matrix4();
const second = new Matrix4();
/** Turns places in the world back to where they would be on the body at rest, for what hangs on these bones. */
function back(body: WholeBody, rest: readonly Matrix4[], [a, b, share]: readonly [number, number, number]): Matrix4 {
  inverse.multiplyMatrices(body.rig.skinBones[a]!.matrixWorld, rest[a]!);
  second.multiplyMatrices(body.rig.skinBones[b]!.matrixWorld, rest[b]!);
  for (let i = 0; i < 16; i++) inverse.elements[i] = inverse.elements[i]! * (1 - share) + second.elements[i]! * share;
  return inverse.clone().invert();
}

/** The right gauntlet with its fist closed, by the distance along the arm and the direction round it, in the frame it was built in. */
function gauntlet(points: readonly Vector3[]): (p: Vector3) => number {
  const [, y0, z0] = PROPORTIONS.hand;
  const tip = Math.min(...points.map((p) => p.x));
  const [rows, bins, end] = [40, 24, -0.52];
  const table = Array.from({ length: rows + 1 }, () => new Float32Array(bins));
  const cell = (p: Vector3): [number, number] => [Math.round(((p.x - tip) / (end - tip)) * rows), Math.floor(((Math.atan2(p.y - y0, p.z - z0) / TURN + 1) % 1) * bins)];
  for (const p of points) {
    const [j, k] = cell(p);
    if (j <= rows) table[j]![k] = Math.max(table[j]![k]!, Math.hypot(p.y - y0, p.z - z0));
  }
  return (p) => {
    if (p.x <= tip || p.x >= end) return -1;
    const [j, k] = cell(p);
    return Math.min(table[j]![k]! - Math.hypot(p.y - y0, p.z - z0), p.x - tip);
  };
}

const ARMS = { L: [B.foreArmL, B.handL], R: [B.foreArmR, B.handR] } as const;

function make() {
  const body = wholeBody('juno');
  const rest = body.rig.skinBones.map((bone) => bone.matrixWorld.clone().invert());
  const joints = body.geometry.getAttribute('skinIndex');
  const weights = body.geometry.getAttribute('skinWeight');
  const at = body.geometry.getAttribute('position');
  const wrist = PROPORTIONS.hand[0];
  const all = Array.from({ length: at.count }, (_, i) => i);
  const boneOf = (i: number): number => (weights.getY(i) > 0.5 ? joints.getY(i) : joints.getX(i));
  // The gauntlets: from the iron collar on, every third point.
  const metal = all.filter((i) => Math.abs(at.getX(i)) > wrist - 0.142 && boneOf(i) < RIG_BONES).filter((_, i) => i % 3 === 0);
  const loose = all.filter((i) => boneOf(i) >= RIG_BONES);
  const sleeves = all.filter((i) => Math.abs(at.getX(i)) > 0.33 && Math.abs(at.getX(i)) <= wrist - 0.142 && boneOf(i) < RIG_BONES).filter((_, i) => i % 3 === 0);
  const right = body.points(all.filter((i) => at.getX(i) < -0.5 && boneOf(i) < RIG_BONES));
  body.play('guard', 10);
  const hand = back(body, rest, [B.handR, B.handR, 0]);
  const fist = gauntlet(right().map((p) => p.applyMatrix4(hand)));
  return { body, rest, metal, fist, sleeves: body.points(sleeves), side: metal.map((i) => (at.getX(i) > 0 ? 'L' : 'R')), on: metal.map(boneOf), place: body.points(metal), loose, looseOn: loose.map(boneOf), hanging: body.points(loose), at };
}
type Made = ReturnType<typeof make>;

/** A little squash of cloth and flesh is not seen; metal in metal is. */
const SLACK = 0.005;
/** A sleeve gives a little more. */
const SLEEVE = 0.007;

const q = new Vector3();
const near = new Vector3();
interface Deep { depth: number; tick: number; what: string }

/** The deepest any point of the gauntlets lies in each solid now. */
function look(m: Made, tick: number, into: Map<string, Deep>): void {
  const points = m.place();
  for (const { name, bones, depth } of SOLIDS) {
    const to = back(m.body, m.rest, bones);
    points.forEach((p, i) => {
      const d = depth(q.copy(p).applyMatrix4(to));
      const was = into.get(name);
      if (d > SLACK && (!was || d > was.depth)) into.set(name, { depth: d, tick, what: `${m.side[i]} ${ARMS[m.side[i] as 'L' | 'R'][0] === m.on[i] ? 'cuff' : 'fist'}` });
    });
  }
  const note = (name: string, what: string, d: number): void => {
    if (d > SLACK && d > (into.get(name)?.depth ?? 0)) into.set(name, { depth: d, tick, what });
  };
  const hand = back(m.body, m.rest, [B.handR, B.handR, 0]);
  points.forEach((p, i) => { if (m.side[i] === 'L') note('the other gauntlet', 'L', m.fist(q.copy(p).applyMatrix4(hand))); });
  const barrel = back(m.body, m.rest, [B.spine2, B.spine3, 0.6]);
  for (const p of m.sleeves()) note('barrel', 'sleeve', BARREL.depth(q.copy(p).applyMatrix4(barrel)) - SLEEVE + SLACK);
}

const STATES: readonly (readonly [FighterAction, number])[] = [
  ['idle', 90], ['guard', 20], ['guardHit', 20], ['stagger', 70], ['perfectGuard', 34], ['intro', 88], ['win', 60], ['lose', 80], ['dash', 14], ['grab', 24],
  ['throwing', 40], ['splat', 40], ['slip', 12], ['hit', 20], ['sidestep', 14],
  ['jump', 30], ['fall', 30], ['land', 10], ['run', 60], ['roll', 28],
];
const CINE: readonly CinematicPose[] = ['sign', 'charge', 'release', 'strike', 'finish', 'aftermath'];
const MOVES = Object.entries(FIGHTERS.juno.moves) as [MoveSlot, NonNullable<(typeof FIGHTERS.juno.moves)[MoveSlot]>][];

/**
 * How deep a gauntlet goes at most where the shared movement and not her own poses put her arms: the library's roll hugs its knees,
 * and a body is thrown about and turned over within a tick or two. The goal is that of all others, and these go down with it.
 */
const SHARED: Readonly<Record<string, number>> = { roll: 0.095, 'launched -3': 0.088, 'launched 3': 0.092 };

function survey(): string[] {
  const m = make();
  const out: string[] = [];
  const line = (name: string, deep: Map<string, Deep>): void => {
    for (const [s, d] of deep) if (d.depth > (SHARED[name] ?? 0)) out.push(`${name}: ${d.what} ${(d.depth * 100).toFixed(1)} cm in ${s} at ${d.tick}`);
  };
  for (const [action, ticks] of STATES) {
    const deep = new Map<string, Deep>();
    m.body.play('idle', 4);
    m.body.play(action, ticks, (t) => look(m, t, deep));
    line(action, deep);
  }
  for (const [move, def] of MOVES) {
    const deep = new Map<string, Deep>();
    m.body.play('idle', 4);
    m.body.play('attack', def.startup + def.active + def.recovery, (t) => look(m, t, deep), move);
    line(`${move} (${def.startup})`, deep);
  }
  for (const vz of [-3, 3]) {
    const deep = new Map<string, Deep>();
    flight(m.body, vz, (t) => look(m, t, deep));
    line(`launched ${vz}`, deep);
  }
  const { animator } = m.body;
  m.body.play('idle', 20);
  for (const name of CINE) {
    const deep = new Map<string, Deep>();
    for (let t = 0; t <= 60; t++) {
      animator.setCinematicPose(name, t / 60);
      m.body.tick('idle', t);
      look(m, t, deep);
    }
    line(name, deep);
  }
  animator.setCinematicPose(null, 0);
  return out;
}

/** Struck up from standing with this push, driven into the floor once, down to lie there and up again. */
function flight(body: WholeBody, vz: number, look: (tick: number) => void): void {
  body.play('idle', 20);
  let [y, vy, tick, bounces] = [0.05, 8, 0, 1];
  for (; tick < 150; tick++) {
    vy -= GRAVITY * DT;
    y = Math.max(0, y + vy * DT);
    if (y === 0 && bounces-- <= 0) break;
    if (y === 0) vy = BOUNCE_SPEED;
    body.tick('launched', tick, null, { vz, vy, y });
    look(tick);
  }
  body.play('down', 20, (t) => look(tick + t));
  body.play('getup', 22, (t) => look(tick + 21 + t));
}

/** Foot and mouth of a chimney on her left, and how thick it is with its rings. */
const CHIMNEY = [new Vector3(0.085, 1.279, -0.28), new Vector3(0.172, 1.447, -0.355), 0.041] as const;
const mirrored = (v: Vector3, s: number): Vector3 => new Vector3(v.x * s, v.y, v.z);
const chimneys = [1, -1].map((s) => new Line3(mirrored(CHIMNEY[0], s), mirrored(CHIMNEY[1], s)));

/**
 * How deep each goes at most as her hair hangs today: in most moves the bun clears it all, and only a head thrown back takes it
 * in. The goal is 0 for both; the band's own shape and springs have to give the rest, and then these limits go down with it.
 */
const DEEPEST: Readonly<Record<'bun' | 'band', number>> = { bun: 0.022, band: 0.024 };
/** The same while she runs, turns and stops, bobbing with every stride. */
const RUN_DEEPEST: typeof DEEPEST = { bun: 0.005, band: 0.015 };
const RUNNING = /^(run|stop|turn)/;

/** How deep the bun, which has the first of the loose bones, and all else that hangs from her head lie in the boiler. */
function hung(m: Made): [bun: number, band: number] {
  const to = back(m.body, m.rest, [B.spine2, B.spine3, 0.6]);
  const most: [number, number] = [-1, -1];
  m.hanging().forEach((p, i) => {
    q.copy(p).applyMatrix4(to);
    const part = m.looseOn[i] === RIG_BONES ? 0 : 1;
    most[part] = Math.max(most[part], BARREL.depth(q), ...chimneys.map((c) => CHIMNEY[2] - c.closestPointToPoint(q, true, near).distanceTo(q)));
  });
  return most;
}

describe('Juno Kettle in every pose and move', () => {
  it('puts no gauntlet through chest, head, hips, thighs or barrel', () => {
    expect(survey()).toEqual([]);
  });

  it('takes her bun and the ends of her headband no deeper into the boiler than a head thrown back must', () => {
    const out: string[] = [];
    const watch = (name: string, ticks: number, step: (m: Made, t: number) => void): void => {
      const m = make();
      for (let t = 0; t < 60; t++) { m.body.tick('idle', t); m.body.swing(); }
      const most = [-1, -1];
      const at = [0, 0];
      for (let t = 0; t < ticks; t++) {
        step(m, t);
        m.body.swing();
        hung(m).forEach((d, i) => { if (d > most[i]!) [most[i], at[i]] = [d, t]; });
      }
      (['bun', 'band'] as const).forEach((part, i) => { if (most[i]! > (RUNNING.test(name) ? RUN_DEEPEST : DEEPEST)[part]) out.push(`${name}: ${part} ${(most[i]! * 100).toFixed(1)} cm at ${at[i]}`); });
    };
    watch('stance', 120, (m, t) => m.body.tick('idle', t));
    watch('run', 60, (m, t) => m.body.tick('run', t, null, { z: t * 0.1 }));
    watch('stop', 60, (m, t) => m.body.tick(t < 20 ? 'run' : 'idle', t < 20 ? t : t - 20, null, { z: Math.min(t, 20) * 0.1 }));
    for (const s of [1, -1]) {
      watch(`turn ${s}`, 60, (m, t) => m.body.tick('run', t, null, { facing: s * Math.min(Math.PI, t * 0.4) }));
      watch(`dash ${s}`, 30, (m, t) => m.body.tick(t < 14 ? 'dash' : 'idle', t < 14 ? t : t - 14, null, { z: s * Math.min(t, 14) * 0.2 }));
      watch(`sidestep ${s}`, 30, (m, t) => m.body.tick(t < 14 ? 'sidestep' : 'idle', t < 14 ? t : t - 14, null, { x: s * Math.min(t, 14) * 0.1 }));
    }
    watch('hit', 40, (m, t) => m.body.tick(t < 20 ? 'hit' : 'idle', t < 20 ? t : t - 20, null, { vz: -3, z: -Math.min(t, 20) * 0.05 }));
    watch('launched', 40, (m, t) => m.body.tick('launched', t, null, { vz: -5, vy: 7 - t * 0.4, y: Math.max(0.1, t * 0.11 - t * t * 0.0028), z: -t * 0.08 }));
    for (const [move, def] of MOVES) watch(move, def.startup + def.active + def.recovery, (m, t) => m.body.tick('attack', t, move));
    expect(out).toEqual([]);
  });

  it('stands with both soles on the floor', () => {
    const { body } = make();
    for (const [action, ticks] of [['idle', 60], ['guard', 20], ['win', 60]] as const) {
      body.play(action, ticks);
      for (const foot of FEET) expect(Math.abs(body.sole(foot)), `${action} ${foot}`).toBeLessThan(0.02);
    }
  });

  /** The lowest of all that is drawn and hangs on these bones, but for what `where` leaves out. */
  const lowest = (body: WholeBody, bones: readonly number[], where: (built: Vector3) => boolean = () => true): number => {
    const at = body.geometry.getAttribute('position');
    const joints = body.geometry.getAttribute('skinIndex');
    const weights = body.geometry.getAttribute('skinWeight');
    const some = Array.from({ length: at.count }, (_, i) => i)
      .filter((i) => bones.includes(weights.getY(i) > 0.5 ? joints.getY(i) : joints.getX(i)) && where(p.fromBufferAttribute(at, i)));
    return Math.min(...body.points(some)().map((v) => v.y));
  };
  const p = new Vector3();
  const CHEST = [B.spine1, B.spine2, B.spine3];

  const LEFT: readonly number[] = [B.shinL, B.footL];
  it('lies down and gets up without one shin through the other', () => {
    const { body } = make();
    const at = body.geometry.getAttribute('skinIndex');
    const weights = body.geometry.getAttribute('skinWeight');
    const left = body.points(Array.from({ length: at.count }, (_, i) => i).filter((i) => LEFT.includes(weights.getY(i) > 0.5 ? at.getY(i) : at.getX(i))));
    const shin = new Line3();
    const crossed: string[] = [];
    for (const vz of [-3, 3]) flight(body, vz, (t) => {
      shin.set(body.bone(B.shinR), body.bone(B.footR));
      const deep = Math.max(...left().map((v) => 0.05 - shin.closestPointToPoint(v, true, near).distanceTo(v)));
      if (deep > 0.01) crossed.push(`${vz} at ${t}: ${(deep * 100).toFixed(1)}`);
    });
    expect(crossed).toEqual([]);
  });

  it('lies on the floor when she is down', () => {
    const { body } = make();
    body.play('down', 20);
    const boilerAt = lowest(body, CHEST, (v) => v.z < -0.13);
    const trunkAt = lowest(body, [B.hips, ...CHEST], (v) => v.z >= -0.13);
    for (const [name, y] of [['boiler', boilerAt], ['trunk', trunkAt], ['right gauntlet', lowest(body, [B.handR, B.foreArmR])], ['shoulder', lowest(body, [B.upperArmR])]] as const) {
      expect(y, name).toBeLessThan(0.03);
      expect(y, name).toBeGreaterThan(-0.01);
    }
  });

  it('has her knees on the floor and her toes not in it when she has lost', () => {
    const { body } = make();
    body.play('lose', 80);
    for (const [shin, foot] of [[B.shinL, 'L'], [B.shinR, 'R']] as const) {
      expect(lowest(body, [shin]), `knee ${foot}`).toBeLessThan(0.02);
      expect(body.sole(foot), `toes ${foot}`).toBeGreaterThan(-0.012);
    }
  });

  it('slides and comes back out of nowhere with no boot in the floor', () => {
    const { body } = make();
    const under: string[] = [];
    for (const [action, ticks] of [['dash', 14], ['slip', 12]] as const) {
      body.play('idle', 4);
      body.play(action, ticks, (t) => { for (const foot of FEET) if (t > 3 && body.sole(foot) < -0.02) under.push(`${action} ${t} ${foot} ${body.sole(foot).toFixed(3)}`); });
    }
    expect(under).toEqual([]);
  });

  it.each(['tamsin', 'marlo', 'nell'] as const)('swings %s round over her shoulder and not through herself', (id) => {
    expect(thrown(id)).toEqual([]);
  });
});

/** How deep the legs of one she throws go into her at most: cloth on cloth. */
const PRESSED = 0.02;

/** The whole throw by the rules, with both bodies drawn: where a leg of the other goes deeper into her than it may. */
function thrown(id: FighterId): string[] {
  const m = make();
  const other = wholeBody(id);
  const LEGS: readonly number[] = [B.thighL, B.thighR, B.shinL, B.shinR, B.footL, B.footR, B.toeL, B.toeR];
  const joints = other.geometry.getAttribute('skinIndex');
  const weights = other.geometry.getAttribute('skinWeight');
  const some = Array.from({ length: joints.count }, (_, i) => i).filter((i) => i % 5 === 0).map((i) => [i, weights.getY(i) > 0.5 ? joints.getY(i) : joints.getX(i)] as const).filter(([, bone]) => LEGS.includes(bone));
  const legs = other.points(some.map(([i]) => i));
  const s = fight({ fighters: ['juno', id] }, 1);
  const both = [m.body, other] as const;
  const models = both.map(({ root, rig }) => ({ root, bones: Object.fromEntries(BONE_NAMES.map((name, i) => [name, rig.bones[i]!])) }) as unknown as FighterModel);
  let was = s.fighters.map((f) => ({ ...f }));
  const deep = new Map<string, readonly [number, number]>();
  let now = 0;
  const note = (what: string, d: number): void => { if (d > PRESSED && d > (deep.get(what)?.[0] ?? 0)) deep.set(what, [d, now]); };
  const arm = new Line3();
  let seen = 0;
  for (let tick = 1; tick <= 60; tick++) {
    step(s, input({ guard: tick <= 12, attack: tick >= 4 && tick <= 6 }), input());
    const [a, b] = s.fighters;
    for (const i of b.action === 'held' ? [1, 0] : [0, 1]) {
      both[i]!.animator.hold({ model: models[1 - i]!, animator: both[1 - i]!.animator });
      both[i]!.animator.update(was[i]!, s.fighters[i]!, 1, DT);
    }
    was = s.fighters.map((f) => ({ ...f }));
    for (const one of both) one.root.updateMatrixWorld(true);
    // From when they are off the floor until they have left her hands.
    if (a.action !== 'throwing' || a.actionTick < 12 || a.actionTick > 23) continue;
    seen++;
    now = a.actionTick;
    const points = legs();
    for (const { name, bones, depth } of SOLIDS) {
      const to = back(m.body, m.rest, bones);
      points.forEach((v, i) => note(`${BONE_NAMES[some[i]![1]]} in ${name}`, depth(q.copy(v).applyMatrix4(to))));
    }
    for (const side of ['L', 'R'] as const) {
      arm.set(m.body.bone(ARMS[side][0]), m.body.bone(ARMS[side][1]));
      points.forEach((v, i) => note(`${BONE_NAMES[some[i]![1]]} in forearm ${side}`, 0.055 - arm.closestPointToPoint(v, true, near).distanceTo(v)));
    }
  }
  expect(seen).toBeGreaterThan(10);
  return [...deep].map(([what, [d, at]]) => `${what} ${(d * 100).toFixed(1)} at ${at}`);
}
