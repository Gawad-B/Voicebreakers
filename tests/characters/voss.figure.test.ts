// What she wears and what shows of her, as it is built: sizes, places, bones and springs. How it looks is judged from pictures.
import { Box3, Color, Line3, Matrix4, Quaternion, Ray, Triangle, Vector3 } from 'three';
import type { AnimationClip, BufferAttribute, BufferGeometry } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import gltf from '../../public/vendor/motion/AnimationLibrary_Godot_Standard.gltf?raw';
import motion from '../../public/vendor/motion/AnimationLibrary_Godot_Standard.bin?url&inline';
import { B, RIG_BONES, SIDES, SOURCE_NAMES } from '../../src/characters/bones';
import { SHADES } from '../../src/characters/materials';
import { MeshBuilder } from '../../src/characters/meshBuilder';
import { TAMSIN_STYLE } from '../../src/characters/tamsinStyle';
import { VOSS } from '../../src/characters/voss';
import { C, PROPORTIONS } from '../../src/characters/voss/build';
import { figure } from '../../src/characters/voss/figure';
import type { FighterAction, FighterId, InputFrame } from '../../src/core/types';
import { createCpu, cpuInput } from '../../src/sim/cpu';
import { stepMatch } from '../../src/sim/match';
import type { SimFighter } from '../../src/sim/state';
import { input, newMatch } from '../sim/helpers';
import { FIGHTING, fighterBody } from './fighterBody';
import { wholeBody } from './wholeBody';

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
  const names = Object.values(TAMSIN_STYLE.clips).map(([name]) => name);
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

const metal = vi.hoisted(() => ({ triangles: 0 }));
type Clockwork = typeof import('../../src/characters/voss/clockwork');
vi.mock('../../src/characters/voss/clockwork', async (original) => {
  const parts = await original<Clockwork>();
  const counted = <A extends unknown[]>(make: (b: MeshBuilder, ...rest: A) => void) => (b: MeshBuilder, ...rest: A): void => {
    const from = b.triangles;
    make(b, ...rest);
    metal.triangles += b.triangles - from;
  };
  return {
    ...parts, gear: counted(parts.gear), dial: counted(parts.dial), chain: counted(parts.chain), piping: counted(parts.piping),
    stud: counted(parts.stud), buckle: counted(parts.buckle), drop: counted(parts.drop),
  };
});

function build(): { b: MeshBuilder; chains: ReturnType<typeof figure>; geometry: BufferGeometry; took: number } {
  metal.triangles = 0;
  const b = new MeshBuilder();
  const before = performance.now();
  const chains = figure(b, fighterBody(TAMSIN_STYLE, VOSS).rig);
  const geometry = b.build();
  return { b, chains, geometry, took: performance.now() - before };
}

// The first time counts the start of the machine as well.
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

/** The size of what hangs on some bones, at rest. */
function box(on: (bone: number) => boolean): { min: number[]; max: number[]; count: number } {
  const min = [9, 9, 9];
  const max = [-9, -9, -9];
  let count = 0;
  for (let i = 0; i < at.count; i++) {
    if (!on(weights.getX(i) >= 0.5 ? joints.getX(i) : joints.getY(i))) continue;
    count++;
    [at.getX(i), at.getY(i), at.getZ(i)].forEach((n, k) => {
      min[k] = Math.min(min[k]!, n);
      max[k] = Math.max(max[k]!, n);
    });
  }
  return { min, max, count };
}

describe('the figure of Tamsin Voss', () => {
  it('keeps to its triangles and is built quickly', () => {
    expect(b.triangles - metal.triangles).toBeLessThanOrEqual(29000);
    expect(metal.triangles).toBeGreaterThan(3000);
    expect(metal.triangles).toBeLessThanOrEqual(6000);
    // The quickest of a few: other tests share this machine.
    const quickest = Math.min(took, first.took, ...Array.from({ length: 4 }, () => build().took));
    expect(quickest).toBeLessThan(250);
  });

  it('has only real numbers', () => {
    for (const name of Object.keys(geometry.attributes)) {
      expect([...geometry.getAttribute(name).array].every(Number.isFinite), name).toBe(true);
    }
  });

  it('is drawn in its own colours, each with one for the shade', () => {
    const drawn = new Set([...SHADES.keys()].map(keyOf));
    const used = new Set(Array.from({ length: color.count }, (_, i) => colorAt(i)));
    expect([...used].filter((c) => !drawn.has(c))).toEqual([]);
  });

  it('stands with both soles on the floor', () => {
    for (const side of SIDES) {
      const [foot, toe] = side === 'L' ? [B.footL, B.toeL] : [B.footR, B.toeR];
      for (const bone of [foot, toe]) expect(Math.abs(box((k) => k === bone).min[1]!)).toBeLessThan(0.005);
    }
  });

  it('is as wide as she should be', () => {
    const body = box((k) => k <= B.spine3);
    expect(body.max[0]! - body.min[0]!).toBeLessThan(0.4);
    const legs = box((k) => k === B.shinL);
    expect(legs.max[0]! - legs.min[0]!).toBeLessThan(0.15);
    // Over the clothes, by the colour one sees there: the design's widths in metres, with half a centimetre for the cloth.
    for (const [part, hex, y, told, oneLeg] of [
      ['bust', C.navy, 1.275, 0.265, false], ['waist', C.corset, 1.15, 0.185, false], ['hips', C.trousers, 1.0, 0.3, false],
      ['thigh', C.trousers, 0.76, 0.15, true], ['knee', C.trousers, 0.58, 0.098, true], ['calf', C.boot, 0.33, 0.108, true],
      ['top of the boot', C.boot, 0.36, 0.1, true], ['ankle', C.boot, 0.12, 0.078, true],
    ] as const) {
      const across: number[] = [];
      for (let i = 0; i < at.count; i++) {
        if (Math.abs(at.getY(i) - y) < 0.015 && colorAt(i) === keyOf(hex) && (!oneLeg || at.getX(i) > 0.005)) across.push(at.getX(i));
      }
      const width = Math.max(...across) - Math.min(...across);
      expect(width, part).toBeLessThan(told + 0.005);
      expect(width, part).toBeGreaterThan(told * 0.8);
    }
  });

  it('has narrow shoulders when the arms hang down, and slim sleeves', () => {
    // At rest her arms reach out to the sides, so one is turned straight down about its joint, as the bones would turn it.
    const [x0, y0] = PROPORTIONS.upperArm;
    const arm: readonly number[] = [B.upperArmL, B.foreArmL, B.handL];
    let half = 0;
    const sleeve: number[] = [];
    for (let i = 0; i < at.count; i++) {
      const [x, y] = [at.getX(i), at.getY(i)];
      const share = (arm.includes(joints.getX(i)) ? weights.getX(i) : 0) + (arm.includes(joints.getY(i)) ? weights.getY(i) : 0);
      if (share === 0 || colorAt(i) !== keyOf(C.teal)) continue;
      if (Math.abs(x - 0.26) < 0.012) sleeve.push(y);
      const height = y + (y0 - (x - x0) - y) * share;
      if (height > 1.33) half = Math.max(half, x + (x0 + (y - y0) - x) * share);
    }
    expect(half * 2).toBeLessThan(0.375);
    expect(half * 2).toBeGreaterThan(0.33);
    expect(Math.max(...sleeve) - Math.min(...sleeve)).toBeLessThan(0.088);
    expect(Math.max(...sleeve) - Math.min(...sleeve)).toBeGreaterThan(0.066);
  });

  it('gives every point bones that add up to one', () => {
    for (let i = 0; i < at.count; i++) {
      expect(weights.getX(i) + weights.getY(i)).toBeCloseTo(1, 5);
      expect(Math.min(weights.getX(i), weights.getY(i))).toBeGreaterThanOrEqual(0);
    }
  });

  it('has two hands and two feet, mirrored', () => {
    for (const [l, r] of [[B.handL, B.handR], [B.footL, B.footR], [B.toeL, B.toeR]] as const) {
      const [left, right] = [box((k) => k === l), box((k) => k === r)];
      expect(left.count).toBeGreaterThan(50);
      expect(right.count).toBe(left.count);
      expect(right.min[0]!).toBeCloseTo(-left.max[0]!, 3);
      expect(right.max[0]!).toBeCloseTo(-left.min[0]!, 3);
      expect(right.max[1]!).toBeCloseTo(left.max[1]!, 3);
    }
  });

  it('hangs its tails on four chains of three bones', () => {
    expect(chains.map((c) => c.bones.length)).toEqual([3, 3, 3, 3]);
    for (const { bones, end } of chains) {
      expect(box((k) => bones.includes(k)).count).toBeGreaterThan(40);
      expect(end.y).toBeLessThan(0.6);
      expect(end.y).toBeGreaterThan(0.2);
    }
  });
});

type Body = ReturnType<typeof wholeBody>;
/** The joints of a leg in a line and the bone that ends in the toes. */
const LEGS = { L: [B.thighL, B.shinL, B.footL, B.toeL], R: [B.thighR, B.shinR, B.footR, B.toeR] } as const;
/** What a leg wears; the belts, some of which go with a thigh as well, lie over the coat. */
const WORN = [C.trousers, C.boot].map(keyOf);

/**
 * How deep her tails lie in her legs now, metres: of every line from the middle of a leg out to its surface, what is left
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
    if (corners.every((v) => boneOf(v) >= RIG_BONES && boneOf(v) < RIG_BONES + 12)) cloth.push(...corners);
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
        // The head of the thigh lies inside the hip, under the top of the coat.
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

/** The tips of the four chains, which carry the hem, as the hips see them (`local`) and in the world. */
function tips(body: Body): () => { world: Vector3; local: Vector3; carried: Vector3 }[] {
  const hips = body.rig.bones[B.hips]!;
  const last = new Matrix4();
  const back = new Matrix4();
  const ends = [2, 5, 8, 11].map((k, i) => {
    const bone = body.rig.skinBones[RIG_BONES + k]!;
    return { bone, end: bone.worldToLocal(chains[i]!.end.clone()), was: new Vector3() };
  });
  return () => {
    const seen = ends.map(({ bone, end, was }) => {
      const world = bone.localToWorld(end.clone());
      // Where it would be now, had it only gone along with the hips.
      const carried = was.clone().applyMatrix4(last).applyMatrix4(hips.matrixWorld);
      was.copy(world);
      return { world, carried, local: world.clone().applyMatrix4(back.copy(hips.matrixWorld).invert()) };
    });
    last.copy(hips.matrixWorld).invert();
    return seen;
  };
}

/** A computer against another, from the first tick of the match, and what she does in it. */
function fought(foe: FighterId, seed: number, ticks: number): SimFighter[] {
  const s = newMatch({ fighters: ['tamsin', foe], controllers: ['cpu', 'cpu'], healthBars: 3, seed });
  const brains = [createCpu('normal', seed), createCpu('normal', seed + 100)] as const;
  const frames: [InputFrame, InputFrame] = [input(), input()];
  return Array.from({ length: ticks }, () => {
    cpuInput(brains[0], s, 0, frames[0]);
    cpuInput(brains[1], s, 1, frames[1]);
    stepMatch(s, frames, null);
    return { ...s.fighters[0] };
  });
}

describe('her tails in motion', () => {
  beforeAll(async () => {
    await loadSteps();
    (FIGHTING as unknown as [string, unknown, unknown][])[0] = ['tamsin', TAMSIN_STYLE, VOSS];
  });

  it('hang still while she stands', () => {
    const body = wholeBody('tamsin');
    const at = tips(body);
    let was = at();
    let most = 0;
    body.play('idle', 420, (tick) => {
      body.swing();
      const now = at();
      // She needs a second to come to rest.
      if (tick > 60) now.forEach(({ world }, i) => (most = Math.max(most, world.distanceTo(was[i]!.world))));
      was = now;
    });
    expect(most).toBeGreaterThan(0.0005);
    expect(most).toBeLessThan(0.006);
  });

  it('lie over thigh, calf and foot, whatever she does, and are never flung', () => {
    const seen: string[] = [];
    for (const [action, ticks] of [
      ['idle', 30], ['run', 44], ['jump', 21], ['fall', 24], ['hit', 24], ['launched', 40], ['down', 30], ['getup', 30], ['lose', 70],
    ] as const satisfies readonly (readonly [FighterAction, number])[]) {
      const body = wholeBody('tamsin');
      const look = depth(body, 5);
      const at = tips(body);
      let was = at();
      body.play('idle', 20, () => {
        body.swing();
        was = at();
      });
      body.play(action, ticks, (tick) => {
        body.swing();
        const { worst, where } = look();
        // The leather itself gives by a centimetre.
        if (worst > 0.012) seen.push(`${action} ${tick}: ${(worst * 1000).toFixed(0)} mm, ${where}`);
        const now = at();
        now.forEach(({ world, carried }, i) => {
          const [step, rigid] = [world.distanceTo(was[i]!.world), carried.distanceTo(was[i]!.world)];
          if (step > Math.max(0.12, rigid * 1.2)) seen.push(`${action} ${tick}: chain ${i} moves ${(step * 1000).toFixed(0)} mm`);
        });
        was = now;
      });
    }
    expect(seen).toEqual([]);
  }, 60_000);

  it('go with her legs when she is launched anew in the air', () => {
    const body = wholeBody('tamsin');
    const look = depth(body, 5);
    let through = 0;
    fought('nell', 12, 590).forEach((now, t) => {
      body.tick(now.action, now.actionTick, now.move, now);
      body.swing();
      if (t > 515 && look().worst === 1) through++;
    });
    expect(through).toBe(0);
  }, 60_000);

  it('swing through a fight without twitching', () => {
    let [back, through] = [0, 0];
    const flung: string[] = [];
    for (const [foe, seed] of [['juno', 5], ['marlo', 3]] as const) {
      const body = wholeBody('tamsin');
      const look = depth(body, 25);
      const at = tips(body);
      let was = at();
      const steps = was.map(() => new Vector3());
      fought(foe, seed, 500).forEach((now, t) => {
        body.tick(now.action, now.actionTick, now.move, now);
        body.swing();
        if (t % 4 === 0 && look().worst === 1) through++;
        const seen = at();
        seen.forEach(({ world, local, carried }, i) => {
          const step = local.clone().sub(was[i]!.local);
          // To and fro within a tick, by more than a finger's breadth both times.
          if (t > 1 && step.dot(steps[i]!) < 0 && Math.min(step.length(), steps[i]!.length()) > 0.015) back++;
          steps[i]!.copy(step);
          const [far, rigid] = [world.distanceTo(was[i]!.world), carried.distanceTo(was[i]!.world)];
          if (t > 0 && ['jump', 'fall', 'hit', 'launched'].includes(now.action) && far > Math.max(0.12, rigid * 1.2)) flung.push(`${foe} ${t} ${now.action}: ${(far * 1000).toFixed(0)} mm`);
        });
        was = seen;
      });
    }
    expect(through).toBe(0);
    expect(flung).toEqual([]);
    expect(back).toBeLessThan(150);
  }, 60_000);
});
