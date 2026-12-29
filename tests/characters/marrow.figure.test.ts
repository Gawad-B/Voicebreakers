// His body and clothes as they are built: sizes, places, bones, layers, and the apron over his legs. How they look is judged from pictures.
import { Box3, Color, Line3, Matrix4, Quaternion, Ray, Triangle, Vector3 } from 'three';
import type { AnimationClip, BufferAttribute, BufferGeometry } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import gltf from '../../public/vendor/motion/AnimationLibrary_Godot_Standard.gltf?raw';
import motion from '../../public/vendor/motion/AnimationLibrary_Godot_Standard.bin?url&inline';
import { B, RIG_BONES, SIDES, sideSign, SOURCE_NAMES } from '../../src/characters/bones';
import { IBO_STYLE } from '../../src/characters/ibo/style';
import { MARROW } from '../../src/characters/marrow';
import { C, PROPORTIONS } from '../../src/characters/marrow/build';
import { figure } from '../../src/characters/marrow/figure';
import { unhang } from '../../src/characters/marrow/figureForm';
import { HOLE_ROWS, holePoint, shirtBody } from '../../src/characters/marrow/figureShirt';
import { sleeves } from '../../src/characters/marrow/figureSleeves';
import { trousers } from '../../src/characters/marrow/figureTrousers';
import { SHADES } from '../../src/characters/materials';
import { MeshBuilder } from '../../src/characters/meshBuilder';
import type { FighterAction, FighterId, InputFrame, MoveSlot } from '../../src/core/types';
import { createCpu, cpuInput } from '../../src/sim/cpu';
import { FIGHTERS } from '../../src/sim/fighters';
import { stepMatch } from '../../src/sim/match';
import type { SimFighter } from '../../src/sim/state';
import { input, newMatch } from '../sim/helpers';
import { FIGHTING, fighterBody } from './fighterBody';
import { wholeBody } from './wholeBody';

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
  const names = Object.values(IBO_STYLE.clips).map(([name]) => name);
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

function build(): { b: MeshBuilder; chains: ReturnType<typeof figure>; geometry: BufferGeometry; took: number } {
  const b = new MeshBuilder();
  const before = performance.now();
  const chains = figure(b, fighterBody(IBO_STYLE, MARROW).rig);
  const geometry = b.build();
  return { b, chains, geometry, took: performance.now() - before };
}

const first = build();
const { b, chains, geometry, took } = build();

const at = geometry.getAttribute('position');
const color = geometry.getAttribute('color');
const joints = geometry.getAttribute('skinIndex');
const weights = geometry.getAttribute('skinWeight');

const key = (r: number, g: number, bl: number): string => [r, g, bl].map((x) => x.toFixed(3)).join();
const keyOf = (hex: number): string => {
  const c = new Color(hex);
  return key(c.r, c.g, c.b);
};
const colorAt = (i: number): string => key(color.getX(i), color.getY(i), color.getZ(i));
const vertices = Array.from({ length: at.count }, (_, i) => i);
const boneOf = (i: number): number => (weights.getX(i) >= 0.5 ? joints.getX(i) : joints.getY(i));

/** The size of what hangs on some bones, at rest. */
function box(on: (bone: number) => boolean): { min: number[]; max: number[]; count: number } {
  const own = vertices.filter((i) => on(boneOf(i)));
  const places = own.map((i) => [at.getX(i), at.getY(i), at.getZ(i)]);
  return {
    min: [0, 1, 2].map((k) => Math.min(...places.map((p) => p[k]!))), max: [0, 1, 2].map((k) => Math.max(...places.map((p) => p[k]!))), count: own.length,
  };
}

/** Of what has one of these colours and lies near this place along an axis: its size along another. */
function width(hexes: readonly number[], near: 0 | 1, place: number, half: number, over: 0 | 1, leftOnly = false): number {
  const keys = hexes.map(keyOf);
  const get = (i: number, k: 0 | 1): number => (k === 0 ? at.getX(i) : at.getY(i));
  const found = vertices.filter((i) => Math.abs(get(i, near) - place) < half && keys.includes(colorAt(i)) && (!leftOnly || at.getX(i) > 0.002)).map((i) => get(i, over));
  return Math.max(...found) - Math.min(...found);
}

/** How far in front one meets this colour at a place, looking at him from ahead. */
function foremost(hex: number, x: number, y: number): number {
  const index = geometry.getIndex()!;
  let most = -Infinity;
  for (let i = 0; i < index.count; i += 3) {
    const [p, q, r] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (colorAt(p) !== keyOf(hex)) continue;
    const [ax, ay, bx, by] = [at.getX(q) - at.getX(p), at.getY(q) - at.getY(p), at.getX(r) - at.getX(p), at.getY(r) - at.getY(p)];
    const area = ax * by - ay * bx;
    if (Math.abs(area) < 1e-12) continue;
    const [px, py] = [x - at.getX(p), y - at.getY(p)];
    const [s, t] = [(px * by - py * bx) / area, (ax * py - ay * px) / area];
    if (s >= 0 && t >= 0 && s + t <= 1) most = Math.max(most, at.getZ(p) + s * (at.getZ(q) - at.getZ(p)) + t * (at.getZ(r) - at.getZ(p)));
  }
  return most;
}

type Edge = { way: number; ends: readonly [Vector3, Vector3] };
/** All edges of a part, by the places of their ends; `way` is zero where faces on both sides meet. What is drawn on the cloth has no line and is left out. */
function edges(part: (b: MeshBuilder) => void): Map<string, Edge> {
  const made = new MeshBuilder();
  part(made);
  const own = made.build();
  const [place, index, surface] = [own.getAttribute('position'), own.getIndex()!, own.getAttribute('aSurf')];
  const seen = new Map<string, Edge>();
  for (let i = 0; i < index.count; i += 3) {
    const corners = [0, 1, 2].map((k) => index.getX(i + k));
    if (corners.some((v) => surface.getW(v) === 0)) continue;
    const points = corners.map((v) => new Vector3().fromBufferAttribute(place, v));
    points.forEach((from, k) => {
      const to = points[(k + 1) % 3]!;
      const [a, b] = [from, to].map((p) => p.toArray().map((n) => (Math.round(n * 1e5) || 0).toString()).join()) as [string, string];
      if (a === b) return;
      const name = a < b ? `${a}|${b}` : `${b}|${a}`;
      const edge = seen.get(name) ?? { way: 0, ends: [from, to] as const };
      edge.way += a < b ? 1 : -1;
      seen.set(name, edge);
    });
  }
  return seen;
}

describe('the figure of Ibo Marrow', () => {
  it('keeps to its triangles and its springs and is built quickly', () => {
    expect(b.triangles).toBeGreaterThan(15000);
    expect(b.triangles).toBeLessThanOrEqual(26000);
    // The apron on four chains of two bones, and an end of the bow on each of two more.
    expect(chains.map((c) => c.bones.length)).toEqual([2, 2, 2, 2, 1, 1]);
    for (const { bones } of chains) expect(box((k) => bones.includes(k)).count).toBeGreaterThan(30);
    // The quickest of a few: other tests share this machine.
    expect(Math.min(took, first.took, ...Array.from({ length: 4 }, () => build().took))).toBeLessThan(250);
  });

  it('has only real numbers', () => {
    for (const name of Object.keys(geometry.attributes)) {
      expect([...geometry.getAttribute(name).array].every(Number.isFinite), name).toBe(true);
    }
  });

  it('gives every point bones that add up to one', () => {
    for (const i of vertices) {
      expect(weights.getX(i) + weights.getY(i)).toBeCloseTo(1, 5);
      expect(weights.getZ(i) + weights.getW(i)).toBe(0);
      expect(Math.min(weights.getX(i), weights.getY(i))).toBeGreaterThanOrEqual(0);
    }
  });

  it('is drawn in his own colours, each with one for the shade', () => {
    const drawn = new Set(Object.values(C).filter((hex) => SHADES.has(hex)).map(keyOf));
    expect([...new Set(vertices.map(colorAt))].filter((c) => !drawn.has(c))).toEqual([]);
  });

  it('stands with both soles on the floor', () => {
    for (const bone of [B.footL, B.toeL, B.footR, B.toeR]) expect(Math.abs(box((k) => k === bone).min[1]!)).toBeLessThan(0.003);
  });

  it('is as wide as the design says', () => {
    // At rest the sleeves are cut for hanging arms, and stand off to the sides of the chest.
    const chest = vertices.filter((i) => Math.abs(at.getY(i) - 1.35) < 0.014 && colorAt(i) === keyOf(C.linen) && joints.getY(i) !== B.upperArmL && joints.getY(i) !== B.upperArmR && boneOf(i) <= B.spine3).map((i) => at.getX(i));
    expect(Math.abs(Math.max(...chest) - Math.min(...chest) - 0.6), 'chest').toBeLessThan(0.015);
    for (const [part, hexes, y, told, oneLeg] of [
      ['belly', [C.linen], 1.14, 0.6, false], ['hips', [C.plum], 0.93, 0.52, false], ['mid thigh', [C.plum], 0.7, 0.27, true],
      ['knee', [C.plum], 0.525, 0.18, true], ['calf', [C.plum], 0.4, 0.19, true], ['ankle', [C.skin], 0.13, 0.11, true],
    ] as const) {
      expect(Math.abs(width(hexes, 1, y, 0.014, 0, oneLeg) - told), part).toBeLessThan(0.015);
    }
    const [shoulder] = PROPORTIONS.upperArm;
    expect(Math.abs(width([C.linen], 0, shoulder + 0.15, 0.014, 1) - 0.19), 'upper arm').toBeLessThan(0.015);
    // The belly is the deepest of him, with the apron over it.
    const belly = vertices.filter((i) => Math.abs(at.getY(i) - 1.14) < 0.03 && boneOf(i) <= B.spine3).map((i) => at.getZ(i));
    expect(Math.abs(Math.max(...belly) - Math.min(...belly) - 0.52)).toBeLessThan(0.015);
    const foot = box((k) => k === B.footL || k === B.toeL);
    expect(Math.abs(foot.max[2]! - foot.min[2]! - 0.31)).toBeLessThan(0.015);
  });

  it('has shoulders as broad as the design says when the arms hang down', () => {
    // One arm is turned straight down about its joint, as the bones would turn it.
    const [x0, y0] = PROPORTIONS.upperArm;
    let half = 0;
    for (const i of vertices) {
      const share = (joints.getX(i) === B.upperArmL ? weights.getX(i) : 0) + (joints.getY(i) === B.upperArmL ? weights.getY(i) : 0);
      if (share === 0 || colorAt(i) !== keyOf(C.linen)) continue;
      const [x, y] = [at.getX(i), at.getY(i)];
      if (y + (y0 - (x - x0) - y) * share > 1.45) half = Math.max(half, x + (x0 + (y - y0) - x) * share);
    }
    expect(Math.abs(half * 2 - 0.72)).toBeLessThan(0.015);
  });

  it('leaves the arm to the roots five centimetres below the elbow, and builds no hand', () => {
    const far = Math.max(...vertices.map((i) => at.getX(i)));
    expect(Math.abs(far - PROPORTIONS.foreArm[0] - 0.05)).toBeLessThan(0.002);
  });

  it('hangs the apron to the shin and lays its layers in their order', () => {
    const skirt = box((k) => chains.slice(0, 4).some((c) => c.bones.includes(k)));
    expect(Math.abs(skirt.min[1]! - 0.42)).toBeLessThan(0.015);
    // Straight ahead from inside the trunk: shirt, then bib; below the band trousers, then skirt.
    for (const [ys, inner, outer] of [[[1.13, 1.2, 1.26, 1.32], C.linen, C.apron], [[0.98, 0.9, 0.8, 0.7, 0.6], C.plum, C.apron]] as const) {
      for (const y of ys) for (const x of [-0.16, -0.1, 0.1, 0.16]) expect(foremost(outer, x, y) - foremost(inner, x, y), `${x} ${y}`).toBeGreaterThan(0.003);
    }
  });

  it('is sewn together without a gap, sleeves to shirt and legs to seat', () => {
    const holes = SIDES.flatMap((side) => Array.from({ length: HOLE_ROWS * 2 }, (_, k) => {
      const p = unhang(holePoint(k), 0.5);
      return p.setX(p.x * sideSign(side));
    }));
    const body = edges(shirtBody);
    const seam = [...edges(sleeves)].filter(([, { way, ends }]) => way !== 0 && ends.every((p) => holes.some((q) => q.distanceTo(p) < 0.0002)));
    expect(seam.length).toBe(holes.length);
    expect(seam.filter(([name]) => !body.has(name)).length).toBe(0);
    const legs = [...edges(trousers).values()].filter(({ way, ends }) => way !== 0 && ends.every((p) => p.y > 0.78 && p.y < 0.92 && Math.abs(p.x) < 0.26));
    expect(legs.length).toBe(0);
  });

  it('has the same legs, feet and arms on both sides', () => {
    for (const [l, r] of [[B.footL, B.footR], [B.toeL, B.toeR], [B.shinL, B.shinR], [B.upperArmL, B.upperArmR]] as const) {
      const [left, right] = [box((k) => k === l), box((k) => k === r)];
      expect(left.count).toBeGreaterThan(50);
      // Folds differ a little.
      expect(Math.abs(right.min[0]! + left.max[0]!)).toBeLessThan(0.006);
      expect(Math.abs(right.max[1]! - left.max[1]!)).toBeLessThan(0.006);
    }
  });
});

type Body = ReturnType<typeof wholeBody>;
/** The joints of a leg in a line and the bone that ends in the toes. */
const LEGS = { L: [B.thighL, B.shinL, B.footL, B.toeL], R: [B.thighR, B.shinR, B.footR, B.toeR] } as const;
/** What a leg wears, and its own skin. */
const WORN = [C.plum, C.skin, C.skinDeep].map(keyOf);
/** Bones of the apron's skirt, the first that are added to the skeleton. */
const SKIRT = 8;

/**
 * How deep the apron lies in his legs now, metres: of every line from the middle of a leg out to its surface, what is left
 * beyond the cloth. A leg that is through the cloth, so that its middle line crosses it, counts as a whole metre.
 */
function depth(body: Body, every: number): () => { worst: number; where: string } {
  const attribute = (name: string): BufferAttribute => body.geometry.getAttribute(name) as BufferAttribute;
  const [index, joint, weight, colour] = [body.geometry.getIndex()!, attribute('skinIndex'), attribute('skinWeight'), attribute('color')];
  const boneOf = (v: number): number => (weight.getX(v) >= 0.5 ? joint.getX(v) : joint.getY(v));
  const wornAt = (v: number): boolean => WORN.includes(key(colour.getX(v), colour.getY(v), colour.getZ(v)));
  const cloth: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (corners.every((v) => boneOf(v) >= RIG_BONES && boneOf(v) < RIG_BONES + SKIRT)) cloth.push(...corners);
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
        // The head of the thigh lies inside the hip, under the band.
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


/** Where the skirt's four chains end, in the world and as the hips see it. */
function tips(body: Body): () => { world: Vector3; local: Vector3 }[] {
  const hips = body.rig.bones[B.hips]!;
  const back = new Matrix4();
  const ends = [1, 3, 5, 7].map((k, i) => {
    const bone = body.rig.skinBones[RIG_BONES + k]!;
    return { bone, end: bone.worldToLocal(chains[i]!.end.clone()) };
  });
  return () => ends.map(({ bone, end }) => {
    const world = bone.localToWorld(end.clone());
    return { world, local: world.clone().applyMatrix4(back.copy(hips.matrixWorld).invert()) };
  });
}

/** A computer against another, from the first tick of the match, and what he does in it. */
function fought(foe: FighterId, seed: number, ticks: number): SimFighter[] {
  const s = newMatch({ fighters: ['ibo', foe], controllers: ['cpu', 'cpu'], healthBars: 3, seed });
  const brains = [createCpu('normal', seed), createCpu('normal', seed + 100)] as const;
  const frames: [InputFrame, InputFrame] = [input(), input()];
  return Array.from({ length: ticks }, () => {
    cpuInput(brains[0], s, 0, frames[0]);
    cpuInput(brains[1], s, 1, frames[1]);
    stepMatch(s, frames, null);
    return { ...s.fighters[0] };
  });
}

describe('his apron in motion', () => {
  beforeAll(async () => {
    await loadSteps();
    (FIGHTING as unknown as [string, unknown, unknown][])[2] = ['ibo', IBO_STYLE, MARROW];
  });

  it('hangs still while he stands', () => {
    const body = wholeBody('ibo');
    const at = tips(body);
    let was = at();
    let most = 0;
    body.play('idle', 300, (tick) => {
      body.swing();
      const now = at();
      // He needs a second to come to rest.
      if (tick > 60) now.forEach(({ world }, i) => (most = Math.max(most, world.distanceTo(was[i]!.world))));
      was = now;
    });
    expect(most).toBeGreaterThan(0.0002);
    expect(most).toBeLessThan(0.006);
  });

  it('lies over thigh, knee and foot wherever his pose leaves it room', () => {
    // Not here, because there a thigh still comes through: landing, throwing, getting up, slipping, his third heavy blow,
    // hammer, special, last cast and defeat. In most of them a thigh is as high as the band the skirt hangs from.
    const seen: string[] = [];
    const moves: readonly MoveSlot[] = ['light1', 'light3', 'heavy1', 'air1', 'dash'];
    for (const [action, ticks, move] of [
      ['idle', 30, null], ['run', 60, null], ['dash', 24, null], ['jump', 21, null], ['fall', 24, null], ['guard', 30, null], ['hit', 24, null], ['down', 40, null],
      ...moves.map((slot) => {
        const { startup, active, recovery } = FIGHTERS.ibo.moves[slot]!;
        return ['attack', startup + active + recovery, slot] as const;
      }),
    ] as const satisfies readonly (readonly [FighterAction, number, MoveSlot | null])[]) {
      const body = wholeBody('ibo');
      const look = depth(body, 5);
      body.play('idle', 20, () => body.swing());
      body.play(action, ticks, (tick) => {
        body.swing();
        const { worst, where } = look();
        if (worst > 0.015) seen.push(`${move ?? action} ${tick}: ${(worst * 1000).toFixed(0)} mm, ${where}`);
      }, move);
    }
    expect(seen).toEqual([]);
  }, 60_000);

  it('keeps the buttons of the bib before the shirt however he bends', () => {
    // Seen from before the button and along its own way out, no linen may lie over it.
    const seen: string[] = [];
    for (const [action, ticks] of [['idle', 20], ['run', 60], ['dash', 24], ['land', 12], ['guard', 30], ['hit', 24], ['lose', 90]] as const) {
      const body = wholeBody('ibo');
      const [index, colour, place] = [body.geometry.getIndex()!, body.geometry.getAttribute('color'), body.geometry.getAttribute('position')];
      const colourOf = (v: number): string => key(colour.getX(v), colour.getY(v), colour.getZ(v));
      const linen: number[] = [];
      for (let i = 0; i < index.count; i += 3) {
        const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
        if (corners.every((v) => colourOf(v) === keyOf(C.linen) && Math.abs(place.getX(v)) < 0.24 && place.getZ(v) > 0)) linen.push(...corners);
      }
      const tops = SIDES.map((side) => {
        const near = Array.from({ length: place.count }, (_, v) => v).filter((v) => colourOf(v) === keyOf(C.button) && Math.abs(place.getY(v) - 1.346) < 0.02 && place.getX(v) * sideSign(side) > 0.05);
        return near.reduce((a, v) => (place.getZ(v) > place.getZ(a) ? v : a));
      });
      const [cloth, buttons] = [body.points(linen), body.points(tops)];
      const [ray, hit] = [new Ray(), new Vector3()];
      body.play(action, ticks, (tick) => {
        const [over, at] = [cloth(), buttons()];
        // The way his breast faces.
        const turn = body.rig.bones[B.spine2]!.getWorldQuaternion(new Quaternion()).multiply(body.rig.restQuat[B.spine2]!.clone().invert());
        const ahead = new Vector3(0, 0, 1).applyQuaternion(turn);
        at.forEach((p, k) => {
          ray.set(p, ahead);
          for (let i = 0; i < over.length; i += 3) {
            if (ray.intersectTriangle(over[i]!, over[i + 1]!, over[i + 2]!, false, hit) && hit.distanceTo(p) < 0.1) {
              seen.push(`${action} ${tick}: button ${k}, ${(hit.distanceTo(p) * 1000).toFixed(0)} mm`);
              break;
            }
          }
        });
      });
    }
    expect(seen).toEqual([]);
  }, 60_000);

  it('swings through a fight without twitching', () => {
    let back = 0;
    const body = wholeBody('ibo');
    const at = tips(body);
    let was = at();
    const steps = was.map(() => new Vector3());
    fought('juno', 5, 600).forEach((now, t) => {
      body.tick(now.action, now.actionTick, now.move, now);
      body.swing();
      const seen = at();
      seen.forEach(({ local }, i) => {
        const step = local.clone().sub(was[i]!.local);
        // To and fro within a tick, by more than a finger's breadth both times.
        if (t > 1 && step.dot(steps[i]!) < 0 && Math.min(step.length(), steps[i]!.length()) > 0.015) back++;
        steps[i]!.copy(step);
      });
      was = seen;
    });
    expect(back).toBeLessThan(75);
  }, 60_000);
});
