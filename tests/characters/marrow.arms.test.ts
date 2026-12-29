// His arms of root and the apples at his hip as they are built and move. How they look is judged from pictures.
import { Color, Quaternion, Ray, Triangle, Vector3 } from 'three';
import type { AnimationClip } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import gltf from '../../public/vendor/motion/AnimationLibrary_Godot_Standard.gltf?raw';
import motion from '../../public/vendor/motion/AnimationLibrary_Godot_Standard.bin?url&inline';
import { B, fingerBone, RIG_BONES, SIDES, sideSign, SOURCE_NAMES } from '../../src/characters/bones';
import { FIST_L } from '../../src/characters/ibo/stance';
import { IBO_STYLE } from '../../src/characters/ibo/style';
import { MARROW } from '../../src/characters/marrow';
import { apples } from '../../src/characters/marrow/apples';
import { arms } from '../../src/characters/marrow/arms';
import { C, PROPORTIONS } from '../../src/characters/marrow/build';
import { SKIN_END } from '../../src/characters/marrow/figureForm';
import { sleeves } from '../../src/characters/marrow/figureSleeves';
import { SHADES } from '../../src/characters/materials';
import { MeshBuilder } from '../../src/characters/meshBuilder';
import { LAYOUT, PARAMS } from '../../src/characters/poseParams';
import { createPose } from '../../src/characters/solver';
import { FIGHTING, fighterBody } from './fighterBody';
import { wholeBody } from './wholeBody';

vi.mock('../../src/characters/model', async (original) => ({
  ...(await original<typeof import('../../src/characters/model')>()), rigOf: (model: { parts: unknown }) => model.parts,
}));

/** The clips he really runs by, which other tests leave empty. */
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

const keyOf = (hex: number): string => new Color(hex).toArray().map((x) => x.toFixed(3)).join();

/** Something of him on his bones, which can then be turned by hand. */
function built(part: (b: MeshBuilder, body: ReturnType<typeof fighterBody>) => void) {
  const body = fighterBody(IBO_STYLE, MARROW);
  const b = new MeshBuilder();
  part(b, body);
  const { bones } = body.rig;
  const root = bones[0]!.parent!;
  root.updateMatrixWorld(true);
  const inverse = body.rig.skinBones.map((bone) => bone.matrixWorld.clone().invert());
  const geometry = b.build();
  const [at, joint, weight, colour] = ['position', 'skinIndex', 'skinWeight', 'color'].map((name) => geometry.getAttribute(name)) as [
    ReturnType<typeof geometry.getAttribute>, ReturnType<typeof geometry.getAttribute>, ReturnType<typeof geometry.getAttribute>, ReturnType<typeof geometry.getAttribute>];
  const index = [...geometry.getIndex()!.array];
  return {
    ...body, b, geometry, index, count: at.count,
    rest: (i: number): Vector3 => new Vector3().fromBufferAttribute(at, i),
    bonesOf: (i: number): number[] => [0, 1].filter((k) => weight.getComponent(i, k) > 0).map((k) => joint.getComponent(i, k)),
    colour: (i: number): string => [colour.getX(i), colour.getY(i), colour.getZ(i)].map((x) => x.toFixed(3)).join(),
    /** Where all of it is now. */
    now: (): Vector3[] => {
      root.updateMatrixWorld(true);
      const turned = body.rig.skinBones.map((bone, k) => bone.matrixWorld.clone().multiply(inverse[k]!));
      return Array.from({ length: at.count }, (_, i) => {
        const p = new Vector3().fromBufferAttribute(at, i);
        return p.clone().applyMatrix4(turned[joint.getX(i)]!).multiplyScalar(weight.getX(i)).addScaledVector(p.applyMatrix4(turned[joint.getY(i)]!), weight.getY(i));
      });
    },
  };
}

const made = built((b, { rig }) => arms(b, rig));

/** The triangles of the arms that hang on these bones alone. */
const facesOn = (own: readonly number[], over: readonly number[] = own): number[][] => Array.from({ length: made.index.length / 3 }, (_, k) => made.index.slice(k * 3, k * 3 + 3))
  .filter((t) => t.every((v) => made.bonesOf(v).every((bone) => over.includes(bone))) && t.some((v) => made.bonesOf(v).some((bone) => own.includes(bone))));

/** Closes both hands as the solver does. */
function close(...curl: [number, number, number]): void {
  const { rig, solver } = made;
  const [p, pose] = [new Float32Array(PARAMS), createPose()];
  for (const field of ['curlL', 'curlR'] as const) p.set(curl, LAYOUT[field][0]);
  rig.restQuat.forEach((q, i) => solver.world[i]!.copy(q));
  for (const side of SIDES) {
    solver.fingers(p, pose, side, 1);
    for (let k = 0; k < 15; k++) {
      const bone = fingerBone(side, Math.floor(k / 3), k % 3);
      rig.bones[bone]!.quaternion.fromArray(pose.q, bone * 4);
    }
  }
}

describe('the root arms of Ibo Marrow', () => {
  it('keep to their triangles and bones and are built quickly', () => {
    expect(made.b.triangles).toBeGreaterThan(6000);
    expect(made.b.triangles).toBeLessThanOrEqual(13000);
    expect(made.rig.skinBones.length).toBe(RIG_BONES);
    const own = new Set<number>([B.upperArmL, B.foreArmL, B.handL, B.upperArmR, B.foreArmR, B.handR, ...Array.from({ length: 30 }, (_, k) => fingerBone('L', 0, 0) + k)]);
    for (let i = 0; i < made.count; i++) expect(made.bonesOf(i).every((bone) => own.has(bone))).toBe(true);
    const took = Array.from({ length: 4 }, () => {
      const [b, { rig }] = [new MeshBuilder(), made];
      const before = performance.now();
      arms(b, rig);
      b.build();
      return performance.now() - before;
    });
    expect(Math.min(...took)).toBeLessThan(80);
  });

  it('hold only real numbers and colours that have a shade', () => {
    for (const name of Object.keys(made.geometry.attributes)) expect([...made.geometry.getAttribute(name).array].every(Number.isFinite), name).toBe(true);
    const drawn = new Set([...SHADES.keys()].map(keyOf));
    expect(Array.from({ length: made.count }, (_, i) => made.colour(i)).filter((c) => !drawn.has(c))).toEqual([]);
  });

  it('look outward on both sides', () => {
    // The volume a closed skin holds is positive only if its faces do: here thumb and fingers of each hand.
    for (const side of SIDES) {
      for (let f = 0; f < 5; f++) {
        const bones = [0, 1, 2].map((k) => fingerBone(side, f, k));
        const faces = facesOn(bones, [side === 'L' ? B.handL : B.handR, ...bones]);
        const from = made.rest(faces[0]![0]!);
        const volume = faces.reduce((sum, t) => {
          const [p, q, r] = t.map((v) => made.rest(v).sub(from)) as [Vector3, Vector3, Vector3];
          return sum + p.dot(q.cross(r)) / 6;
        }, 0);
        expect(volume, `${side} ${f}`).toBeGreaterThan(0.00004);
      }
    }
  });

  it('are broad toward the wrist', () => {
    const forearm = Array.from({ length: made.count }, (_, i) => i).filter((i) => made.bonesOf(i).join() === `${B.foreArmL}` && [C.bark, C.barkPale].map(keyOf).includes(made.colour(i)));
    const broad = (x: number): number => {
      const ys = forearm.map((i) => made.rest(i)).filter((p) => Math.abs(p.x - x) < 0.012).map((p) => p.y);
      return Math.max(...ys) - Math.min(...ys);
    };
    const wrist = PROPORTIONS.hand[0];
    expect(Math.abs(broad(wrist - 0.09) - 0.17)).toBeLessThan(0.02);
    expect(broad(wrist - 0.09)).toBeGreaterThan(broad(PROPORTIONS.foreArm[0] + 0.07) + 0.015);
  });

  it('cover the end of the skin from every side however the elbow bends', () => {
    const arm = built((b, { rig }) => {
      sleeves(b);
      arms(b, rig);
    });
    const end = PROPORTIONS.upperArm[0] + SKIN_END;
    const bark = [C.bark, C.barkPale, C.barkDeep].map(keyOf);
    const cover = Array.from({ length: arm.index.length / 3 }, (_, k) => arm.index.slice(k * 3, k * 3 + 3)).filter((t) => t.every((v) => bark.includes(arm.colour(v)) && Math.abs(arm.rest(v).x) < end + 0.12));
    const rim = Array.from({ length: arm.count }, (_, i) => i).filter((i) => arm.colour(i) === keyOf(C.skin) && Math.abs(Math.abs(arm.rest(i).x) - end) < 1e-4);
    expect(rim.length).toBe(44);
    const seen: string[] = [];
    for (const bend of [0, 0.7, 1.4, 2.1]) {
      for (const side of SIDES) {
        const fore = side === 'L' ? B.foreArmL : B.foreArmR;
        const rest = arm.rig.restQuat[fore]!;
        const above = arm.rig.restQuat[fore - 1]!.clone().invert();
        arm.rig.bones[fore]!.quaternion.copy(above.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, -sideSign(side), 0), bend)).multiply(rest));
      }
      const now = arm.now();
      const [ray, hit, from] = [new Ray(), new Vector3(), new Vector3()];
      for (const side of SIDES) {
        const own = rim.filter((i) => arm.rest(i).x * sideSign(side) > 0);
        const middle = own.reduce((sum, i) => sum.add(now[i]!), new Vector3()).divideScalar(own.length);
        const [elbow, wrist] = (side === 'L' ? [B.foreArmL, B.handL] : [B.foreArmR, B.handR]).map((k) => arm.rig.bones[k]!.getWorldPosition(new Vector3())) as [Vector3, Vector3];
        const along = wrist.sub(elbow).normalize();
        for (const i of own) {
          const out = now[i]!.clone().sub(middle).normalize();
          // Looked at square, and slanting from the side of the hand.
          for (const lean of [0, 0.8, 2]) {
            ray.set(from.copy(now[i]!).addScaledVector(out, -0.0005), out.clone().addScaledVector(along, lean).normalize());
            if (!cover.some(([p, q, r]) => ray.intersectTriangle(now[p!]!, now[q!]!, now[r!]!, false, hit) && hit.distanceTo(from) < 0.06)) seen.push(`${side} bent ${bend}, seen at ${lean}`);
          }
        }
      }
    }
    expect(seen).toEqual([]);
  });

  // As far as his own poses close it, and all the way.
  it.each([[FIST_L.curlL, 8], [[1, 1, -1], 8]] as [[number, number, number], number][])('close at %j to a fist with the thumb across the front of index and middle finger', (curl, off) => {
    close(...curl);
    const now = made.now();
    const face = new Triangle();
    const [near, normal] = [new Vector3(), new Vector3()];
    for (const side of SIDES) {
      const s = sideSign(side);
      const hand = made.rig.restPos[side === 'L' ? B.handL : B.handR]!;
      const place = (v: Vector3): Vector3 => new Vector3((v.x - hand.x) * s, v.y - hand.y, v.z - hand.z);
      // Its surface from the middle joint on, not only its corners.
      const last = [fingerBone(side, 0, 1), fingerBone(side, 0, 2)];
      const skin = facesOn([last[1]!], last).flatMap((t) => {
        const [p, q, r] = t.map((v) => now[v]!) as [Vector3, Vector3, Vector3];
        return [p, p.clone().add(q).multiplyScalar(0.5), p.clone().add(q).add(r).divideScalar(3)];
      });
      for (const f of [1, 2]) {
        const bones = [0, 1, 2].map((k) => fingerBone(side, f, k));
        const faces = facesOn([bones[1]!], bones);
        let deepest = -Infinity;
        let where = new Vector3();
        for (const p of skin) {
          let [least, inside] = [Infinity, 0];
          for (const t of faces) {
            face.set(now[t[0]!]!, now[t[1]!]!, now[t[2]!]!);
            const d = face.closestPointToPoint(p, near).distanceTo(p);
            if (d < least) [least, inside] = [d, near.sub(p).dot(face.getNormal(normal))];
          }
          const depth = inside > 0 ? least : -least;
          if (depth > deepest) [deepest, where] = [depth, p];
        }
        const mm = deepest * 1000;
        expect(mm, `${side} ${f}`).toBeGreaterThan(-off);
        expect(mm, `${side} ${f}`).toBeLessThan(6);
        // Where it touches is the front of the finger's middle part, below both of its joints.
        const joints = bones.slice(1).map((bone) => place(made.rig.bones[bone]!.getWorldPosition(new Vector3())));
        expect(place(where).y).toBeLessThan(Math.min(...joints.map((j) => j.y)));
      }
      const seen = skin.map(place);
      // It reaches past the middle of the middle finger and no further than the ring finger.
      const tip = Math.min(...seen.map((p) => p.z));
      expect(tip).toBeLessThan(0.0045);
      expect(tip).toBeGreaterThan(-0.027);
      // Not on top: none of it as high as the knuckles' underside.
      expect(Math.max(...seen.map((p) => p.y))).toBeLessThan(-0.03);
      expect(Math.max(...seen.map((p) => p.z))).toBeLessThan(0.0448 + 0.07);
    }
  });
});

describe('the apples at his hip', () => {
  const hung = built((b, { rig }) => apples(b, rig));

  it('are three on a bone each and keep to their triangles', () => {
    expect(hung.b.triangles).toBeLessThanOrEqual(2000);
    expect(hung.rig.skinBones.length).toBe(RIG_BONES + 3);
  });

  describe('while he moves', () => {
    beforeAll(async () => {
      await loadSteps();
      (FIGHTING as unknown as [string, unknown, unknown][])[2] = ['ibo', IBO_STYLE, MARROW];
    });

    it('stay clear of apron, trousers, shirt and knife, standing and running', () => {
      const seen: string[] = [];
      for (const [action, ticks] of [['idle', 60], ['run', 70]] as const) {
        const body = wholeBody('ibo');
        const { geometry } = body;
        const [index, colour, joint, place] = [geometry.getIndex()!, geometry.getAttribute('color'), geometry.getAttribute('skinIndex'), geometry.getAttribute('position')];
        const colourOf = (v: number): string => [colour.getX(v), colour.getY(v), colour.getZ(v)].map((x) => x.toFixed(3)).join();
        const worn = [C.apron, C.apronEdge, C.plum, C.linen, C.horn, C.steel, C.patch, C.patchTwo].map(keyOf);
        const cloth: number[] = [];
        for (let i = 0; i < index.count; i += 3) {
          const t = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
          // What lies on his other side never comes near.
          if (t.every((v) => worn.includes(colourOf(v)) && place.getX(v) < 0.05 && place.getY(v) < 1.2)) cloth.push(...t);
        }
        const red = Array.from({ length: place.count }, (_, v) => v).filter((v) => colourOf(v) === keyOf(C.apple));
        const holds = [...new Set(red.map((v) => joint.getX(v)))];
        expect(holds.length).toBe(3);
        const over = body.points(cloth);
        const fruit = holds.map((bone) => body.points(red.filter((v) => joint.getX(v) === bone)));
        const [face, near, centre] = [new Triangle(), new Vector3(), new Vector3()];
        body.play('idle', 20, () => body.swing());
        body.play(action, ticks, (tick) => {
          body.swing();
          if (tick % 3 > 0) return;
          const now = over();
          fruit.forEach((points, k) => {
            const skin = points();
            centre.set(0, 0, 0);
            for (const p of skin) centre.addScaledVector(p, 1 / skin.length);
            const radius = Math.max(...skin.map((p) => p.distanceTo(centre)));
            let least = Infinity;
            for (let i = 0; i < now.length; i += 3) {
              if (now[i]!.distanceToSquared(centre) > 0.03) continue;
              face.set(now[i]!, now[i + 1]!, now[i + 2]!);
              least = Math.min(least, face.closestPointToPoint(centre, near).distanceTo(centre));
            }
            if (least < radius) seen.push(`${action} ${tick}: apple ${k}, ${((radius - least) * 1000).toFixed(0)} mm`);
          });
        });
      }
      expect(seen).toEqual([]);
    }, 30_000);
  });
});
