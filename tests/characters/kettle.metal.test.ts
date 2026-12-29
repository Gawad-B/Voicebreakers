// Juno's gauntlets and boiler as they are built: sizes, bones, colours and clearances. How they look is judged from pictures.
import { Color, Quaternion, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { B, fingerBone } from '../../src/characters/bones';
import { JUNO_STYLE } from '../../src/characters/junoStyle';
import { KETTLE } from '../../src/characters/kettle';
import { boiler } from '../../src/characters/kettle/boiler';
import { CHIMNEY_TOP } from '../../src/characters/kettle/boilerFittings';
import { PROPORTIONS } from '../../src/characters/kettle/build';
import { gauntlets } from '../../src/characters/kettle/gauntlets';
import { hair } from '../../src/characters/kettle/hair';
import { head } from '../../src/characters/kettle/head';
import { SHADES } from '../../src/characters/materials';
import { MeshBuilder } from '../../src/characters/meshBuilder';
import type { Rig } from '../../src/characters/rig';
import { fighterBody } from './fighterBody';

const { rig } = fighterBody(JUNO_STYLE, KETTLE);

interface Built { geometry: BufferGeometry; triangles: number; took: number }

function build(make: (b: MeshBuilder, rig: Rig) => void): Built {
  const b = new MeshBuilder();
  const before = performance.now();
  make(b, rig);
  const geometry = b.build();
  return { geometry, triangles: b.triangles, took: performance.now() - before };
}

const hands = build(gauntlets);
const kettle = build(boiler);
const both = [hands, kettle];

const key = (r: number, g: number, b: number): string => [r, g, b].map((x) => x.toFixed(3)).join();
const keyOf = (hex: number): string => {
  const c = new Color(hex);
  return key(c.r, c.g, c.b);
};

function vertices(geometry: BufferGeometry): { p: Vector3; bones: [number, number]; weights: [number, number]; color: string; glow: number }[] {
  const get = (name: string) => geometry.getAttribute(name);
  return Array.from({ length: get('position').count }, (_, i) => ({
    p: new Vector3().fromBufferAttribute(get('position'), i),
    bones: [get('skinIndex').getX(i), get('skinIndex').getY(i)],
    weights: [get('skinWeight').getX(i), get('skinWeight').getY(i)],
    color: key(get('color').getX(i), get('color').getY(i), get('color').getZ(i)),
    glow: get('aSurf').getY(i),
  }));
}

const THUMB = [0, 1, 2].map((s) => fingerBone('L', 0, s));
const FOLDED = [fingerBone('L', 2, 0), fingerBone('L', 2, 1)] as const;
const BACKWARD = new Vector3(0, 0, -1);

/** How the solver turns a bone of her left hand when it closes, against the hand. */
function turnOf(bone: number): Quaternion {
  const seg = THUMB.indexOf(bone);
  if (seg < 0) return new Quaternion().setFromAxisAngle(BACKWARD, bone === FOLDED[0] ? 1.35 : 2.7);
  return new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.35 + seg * 0.35).multiply(new Quaternion().setFromAxisAngle(BACKWARD, 0.25 + seg * 0.2));
}

/** Where a vertex of her left hand comes out with the fist closed. */
function closed(v: ReturnType<typeof vertices>[number]): Vector3 {
  const rest = (i: number): Vector3 => rig.restPos[i]!;
  const joint = (chain: readonly number[], k: number): Vector3 =>
    k === 0 ? rest(chain[0]!).clone() : rest(chain[k]!).clone().sub(rest(chain[k - 1]!)).applyQuaternion(turnOf(chain[k - 1]!)).add(joint(chain, k - 1));
  const turned = (bone: number): Vector3 => {
    const chain = [THUMB, FOLDED].find((c) => c.includes(bone));
    return chain ? v.p.clone().sub(rest(bone)).applyQuaternion(turnOf(bone)).add(joint(chain, chain.indexOf(bone))) : v.p.clone();
  };
  return turned(v.bones[0]).multiplyScalar(v.weights[0]).addScaledVector(turned(v.bones[1]), v.weights[1]);
}

describe('the gauntlets and boiler of Juno Kettle', () => {
  it('keep to their triangles and are built quickly', () => {
    expect(hands.triangles).toBeGreaterThan(5000);
    expect(hands.triangles).toBeLessThanOrEqual(9000);
    expect(kettle.triangles).toBeGreaterThan(3500);
    expect(kettle.triangles).toBeLessThanOrEqual(7000);
    const quickest = Math.min(...Array.from({ length: 3 }, () => build(gauntlets).took + build(boiler).took));
    // About 50 ms on a quiet laptop, up to 90 with other tests beside it: this only catches work grown out of hand.
    expect(quickest).toBeLessThan(120);
  });

  it('hold only real numbers and weights that add up to one', () => {
    for (const { geometry } of both) {
      for (const name of Object.keys(geometry.attributes)) expect([...geometry.getAttribute(name).array].every(Number.isFinite), name).toBe(true);
      expect(vertices(geometry).every((v) => Math.abs(v.weights[0] + v.weights[1] - 1) < 1e-5)).toBe(true);
    }
  });

  it('draw every colour with its shade', () => {
    const drawn = new Set([...SHADES.keys()].map(keyOf));
    for (const { geometry } of both) expect(vertices(geometry).filter((v) => !drawn.has(v.color)).length).toBe(0);
  });

  it('glow from slits on both gauntlets and from the vents of the boiler', () => {
    const lit = vertices(hands.geometry).filter((v) => v.glow === 1);
    expect(lit.some((v) => v.p.x > 0)).toBe(true);
    expect(lit.some((v) => v.p.x < 0)).toBe(true);
    const vents = vertices(kettle.geometry).filter((v) => v.glow === 1);
    // The slits at both sides, the fire door and both chimney mouths.
    expect(vents.filter((v) => v.p.x > 0.12).length).toBeGreaterThan(10);
    expect(vents.filter((v) => v.p.x < -0.12).length).toBeGreaterThan(10);
    expect(vents.some((v) => v.p.y < 1.07 && Math.abs(v.p.x) < 0.04)).toBe(true);
    expect(vents.filter((v) => v.p.y > 1.4).length).toBeGreaterThan(10);
  });

  it('make two gauntlets that mirror each other', () => {
    const at = (p: Vector3, s: number): string => [p.x * s, p.y, p.z].map((x) => Math.round(x * 2000)).join();
    const all = vertices(hands.geometry);
    const left = all.filter((v) => v.p.x > 0).map((v) => at(v.p, 1)).sort();
    const right = all.filter((v) => v.p.x < 0).map((v) => at(v.p, -1)).sort();
    expect(left.length).toBe(all.length / 2);
    const off = left.filter((k, i) => k !== right[i]).length;
    expect(off / left.length).toBeLessThan(0.002);
  });

  it('begin just clear of the sleeve, hang on its bones and the fingers, and keep the knuckles short', () => {
    const all = vertices(hands.geometry).filter((v) => v.p.x > 0);
    const wrist = PROPORTIONS.hand[0];
    expect(Math.min(...all.filter((v) => v.bones[0] === B.foreArmL).map((v) => v.p.x))).toBeGreaterThan(PROPORTIONS.upperArm[0] + 0.325);
    const own = new Set<number>([B.foreArmL, B.handL, ...THUMB, ...FOLDED]);
    expect(all.every((v) => own.has(v.bones[0]) && own.has(v.bones[1]))).toBe(true);
    const fist = all.filter((v) => !THUMB.includes(v.bones[0]) && v.bones[0] !== B.foreArmL).map((v) => closed(v).x - wrist);
    expect(Math.max(...fist)).toBeLessThanOrEqual(0.24);
    expect(Math.max(...fist)).toBeGreaterThan(0.15);
  });

  it('close the thumb across the front of the fist, on index and middle finger, and not on top of it', () => {
    const wrist = rig.restPos[B.handL]!;
    const all = vertices(hands.geometry).map((v) => ({ ...v, at: closed(v).sub(wrist) }));
    const on = (bones: readonly number[]) => (v: (typeof all)[number]): boolean => v.p.x > 0 && bones.includes(v.bones[0]) && v.weights[0] > 0.99;
    const thumb = all.filter(on(THUMB));
    // Its surface, not only its corners: points all over its triangles.
    const index = hands.geometry.getIndex()!;
    const skinned: Vector3[] = [];
    for (let i = 0; i < index.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => all[index.getX(i + k)]!) as [(typeof all)[number], (typeof all)[number], (typeof all)[number]];
      if (![a, b, c].every(on(THUMB.slice(1)))) continue;
      for (let u = 0; u <= 6; u++) for (let w = 0; u + w <= 6; w++) skinned.push(a.at.clone().multiplyScalar(1 - (u + w) / 6).addScaledVector(b.at, u / 6).addScaledVector(c.at, w / 6));
    }
    // Along the hand's length and height; each finger piece is round enough to be the space between its tangents.
    const ways = Array.from({ length: 48 }, (_, i) => new Vector3(Math.cos((i * Math.PI) / 24), Math.sin((i * Math.PI) / 24), 0));
    const sunk = [0.0525, 0.0175].map((z) => Math.max(...FOLDED.map((bone) => {
      const piece = all.filter(on([bone])).filter((v) => Math.abs(v.at.z - z) < 0.0165);
      const far = ways.map((way) => Math.max(...piece.map((v) => v.at.dot(way))));
      return Math.max(...skinned.filter((p) => Math.abs(p.z - z) < 0.0145).map((p) => Math.min(...ways.map((way, i) => far[i]! - p.dot(way)))));
    })));
    // It touches both: neither a gap nor more than 3 mm in them.
    for (const depth of sunk) {
      expect(depth).toBeGreaterThan(-0.002);
      expect(depth).toBeLessThan(0.003);
    }
    const tip = Math.min(...thumb.map((v) => v.at.z));
    expect(tip).toBeLessThan(0.002);
    expect(tip).toBeGreaterThan(-0.0175);
    // Beside the index finger it is no more than its own thickness out, and the knuckles still lead.
    expect(Math.max(...thumb.map((v) => v.at.z))).toBeLessThan(0.068 + 0.056);
    const face = Math.max(...all.filter((v) => v.p.x > 0 && !THUMB.includes(v.bones[0]) && v.bones[0] !== B.foreArmL).map((v) => v.at.x));
    expect(Math.max(...thumb.map((v) => v.at.x))).toBeLessThanOrEqual(face);
    // Over the fingers it lies below the knuckle plates.
    expect(Math.max(...all.filter(on(THUMB.slice(1))).map((v) => v.at.y))).toBeLessThan(-0.0203);
  });

  it('keep the chimney tops two centimetres clear of her head and bun, however she looks about', () => {
    const b = new MeshBuilder();
    head(b);
    hair(b, fighterBody(JUNO_STYLE, KETTLE).rig);
    const skull = vertices(b.build()).map((v) => v.p).filter((p) => p.y > 1.3);
    const tops = vertices(kettle.geometry).map((v) => v.p).filter((p) => p.y > CHIMNEY_TOP - 0.04);
    expect(tops.length).toBeGreaterThan(40);
    const neck = new Vector3(...PROPORTIONS.head);
    let nearest = Infinity;
    // Turned to each side, chin up as far as she throws it back, and leaning.
    for (const yaw of [-1.15, -0.6, 0, 0.6, 1.15]) {
      for (const pitch of [-0.45, -0.2, 0, 0.3]) {
        for (const roll of [-0.2, 0, 0.2]) {
          const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw)
            .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), pitch))
            .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), roll));
          // The head's own turn about its joint, against the back it is built on.
          const back = turn.clone().invert();
          for (const top of tops) {
            const q = top.clone().sub(neck).applyQuaternion(back).add(neck);
            for (const p of skull) nearest = Math.min(nearest, p.distanceToSquared(q));
          }
        }
      }
    }
    expect(Math.sqrt(nearest)).toBeGreaterThanOrEqual(0.02);
  });

  it('shade the straps and barrel by paint, both tones in each', () => {
    const paint = kettle.geometry.getAttribute('aSurf');
    const tones = Array.from({ length: paint.count }, (_, i) => paint.getZ(i));
    expect(tones.filter((p) => p < 0.45).length).toBeGreaterThan(100);
    expect(tones.filter((p) => p > 0.6).length).toBeGreaterThan(100);
  });
});
