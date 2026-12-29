import { Group, Quaternion, Skeleton, SkinnedMesh, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { RIG_BONES } from '../../src/characters/bones';
import { creases } from '../../src/characters/creases';
import { buildFacePatch } from '../../src/characters/head';
import { MARROW as IBO } from '../../src/characters/marrow';
import { KETTLE as JUNO } from '../../src/characters/kettle';
import { BECK as MARLO } from '../../src/characters/beck';
import { MATERIAL } from '../../src/characters/materials';
import { MeshBuilder } from '../../src/characters/meshBuilder';
import type { FighterDesign } from '../../src/characters/model';
import type { MotionLibrary } from '../../src/characters/motion';
import { THIMBLE as NELL } from '../../src/characters/thimble';
import { ODALYS } from '../../src/characters/odalys';
import { BELLOWS_BONE } from '../../src/characters/odalys/organ';
import { PIPE_BONES, PIPE_RADII } from '../../src/characters/odalys/pipes';
import { ADARO as QUILL } from '../../src/characters/adaro';
import { buildRig } from '../../src/characters/rig';
import { SABLE } from '../../src/characters/sable';
import { openUmbrella, umbrella } from '../../src/characters/sable/umbrella';
import { VOSS } from '../../src/characters/voss';
import { TAVI } from '../../src/characters/tavi';
import { SATCHEL_BONE } from '../../src/characters/tavi/satchel';
import { WHEEL_BONES, WHEEL_RADIUS } from '../../src/characters/tavi/wheels';

/** What one drawn anew may use: with two of them the picture still comes in time. */
const DRAWN_LIMIT = 60_000;
/** Spring bones one body may have. */
const SPRING_BONES = 24;
const KINDS = new Set<number>(Object.values(MATERIAL));
/** The rig takes only finger places and rest turns from the library, so a stand-in will do. */
const lib = {
  restQuat: Array.from({ length: RIG_BONES }, () => new Quaternion()),
  restPos: Array.from({ length: RIG_BONES }, (_, i) => new Vector3(i * 0.01, 1 - i * 0.001, 0)),
} as unknown as MotionLibrary;

/** [bone numbers, their places, the far end] of every spring chain, as they were before the new shapes; only the apron of Ibo has two flaps since. */
const CHAINS: Record<string, [number[], number[][], number[]][]> = {
  tamsin: [
    // Drawn anew: the outer and inner chain of each coat tail, two locks, the tuft.
    [[52, 53, 54], [[0.1082, 1.0962, 0.0229], [0.1928, 0.8859, 0.0041], [0.2906, 0.5828, -0.0314]], [0.49, 0.345, -0.075]],
    [[55, 56, 57], [[0.0332, 1.0967, -0.079], [0.0482, 0.9385, -0.1565], [0.0624, 0.7329, -0.2653]], [0.0855, 0.559, -0.4029]],
    [[58, 59, 60], [[-0.1084, 1.0961, 0.023], [-0.1939, 0.876, 0.0043], [-0.2807, 0.5534, -0.0314]], [-0.468, 0.3, -0.075]],
    [[61, 62, 63], [[-0.0332, 1.0967, -0.079], [-0.0482, 0.937, -0.1565], [-0.0621, 0.7284, -0.2653]], [-0.0849, 0.552, -0.4029]],
    [[64, 65, 66], [[-0.0757, 1.616, -0.0065], [-0.0727, 1.5748, -0.0174], [-0.0629, 1.527, -0.0141]], [-0.0488, 1.4825, 0.0022]],
    [[67, 68, 69], [[0.0835, 1.6051, -0.0195], [0.0879, 1.5726, -0.0434], [0.0907, 1.54, -0.0477]], [0.1237, 1.4956, -0.0174]],
    [[70, 71, 72], [[-0.0325, 1.7353, -0.0347], [-0.0467, 1.757, -0.0369], [-0.051, 1.7766, -0.0369]], [-0.0217, 1.8026, -0.0325]],
  ],
  juno: [
    // Drawn anew: the knot, the two locks at the face, the two ends of the band.
    [[52], [[-0.0316, 1.516, -0.0791]], [-0.0678, 1.5564, -0.1495]],
    [[53, 54], [[-0.0848, 1.4595, 0.0068], [-0.0904, 1.3939, 0.0023]], [-0.1198, 1.3555, 0.009]],
    [[55, 56], [[0.0854, 1.464, 0.0068], [0.0909, 1.4211, 0.0011]], [0.1175, 1.3939, 0.0068]],
    [[57, 58], [[-0.0068, 1.473, -0.1277], [-0.0814, 1.4617, -0.104]], [-0.1311, 1.4007, -0.0497]],
    [[59, 60], [[0.0068, 1.473, -0.1277], [0.0746, 1.4595, -0.1062]], [0.1175, 1.4052, -0.0565]],
  ],
  ibo: [
    // Drawn anew.
    [[52, 53], [[0.0606, 1.0447, 0.267], [0.0643, 0.655, 0.276]], [0.0729, 0.4121, 0.2872]],
    [[54, 55], [[0.2746, 1.0455, 0.0713], [0.3018, 0.6671, 0.0517]], [0.3116, 0.4312, 0.0451]],
    [[56, 57], [[-0.0606, 1.0447, 0.267], [-0.0643, 0.655, 0.276]], [-0.0729, 0.4121, 0.2872]],
    [[58, 59], [[-0.2746, 1.0455, 0.0713], [-0.3018, 0.6671, 0.0517]], [-0.3116, 0.4312, 0.0451]],
    [[60], [[0.012, 1.07, -0.228]], [0.062, 0.87, -0.26]],
    [[61], [[-0.012, 1.07, -0.228]], [-0.062, 0.905, -0.26]],
    [[62, 63], [[0, 1.6452, 0.0853], [0, 1.5737, 0.1128]], [0, 1.5105, 0.143]],
    [[64], [[-0.2842, 1.066, -0.0211]], [-0.3637, 0.911, -0.0298]],
    [[65], [[-0.2778, 1.066, -0.0516]], [-0.3612, 0.816, -0.0728]],
    [[66], [[-0.2624, 1.066, -0.0868]], [-0.3261, 0.901, -0.1159]],
  ],
  quill: [
    // Drawn anew.
    [[52, 53], [[0.0945, 1.0269, -0.0236], [0.1454, 0.8617, -0.0825]], [0.1952, 0.6619, -0.1465]],
    [[54, 55], [[0.044, 1.0268, -0.0617], [0.0538, 0.8511, -0.1427]], [0.047, 0.6346, -0.208]],
    [[56], [[-0.1038, 0.9721, -0.046]], [-0.1281, 0.8313, -0.0508]],
    [[57], [[-0.0916, 0.9701, -0.0591]], [-0.0955, 0.8687, -0.1026]],
    [[58], [[0.1529, 0.4255, 0.008]], [0.1599, 0.3261, 0.0293]],
    [[59], [[-0.1523, 0.4251, 0.0119]], [-0.1593, 0.3257, 0.0333]],
    [[60, 61], [[0.0844, 1.4745, 0.0225], [0.094, 1.4115, 0.0079]], [0.0731, 1.3598, 0.0225]],
    [[62, 63], [[0.1184, 1.4318, -0.0627], [0.1519, 1.3529, -0.1199]], [0.1798, 1.2536, -0.1548]],
    [[64, 65], [[0.1184, 1.4318, -0.0627], [0.1661, 1.3905, -0.0858]], [0.1958, 1.3196, -0.0974]],
  ],
  nell: [
    // Drawn anew.
    [[52, 53], [[0.1068, 0.9228, 0.0134], [0.1546, 0.703, 0.0164]], [0.1583, 0.474, 0.0178]],
    [[54, 55], [[0.0536, 0.9228, -0.0663], [0.0776, 0.703, -0.1178]], [0.0795, 0.474, -0.1192]],
    [[58, 59], [[-0.1068, 0.9228, 0.0134], [-0.1546, 0.703, 0.0164]], [-0.1583, 0.474, 0.0178]],
    [[56, 57], [[-0.0536, 0.9228, -0.0663], [-0.0776, 0.703, -0.1178]], [-0.0795, 0.474, -0.1192]],
    [[60], [[0.0839, 0.9255, 0.0797]], [0.1219, 0.6932, 0.0878]],
    [[61], [[0.0678, 0.9255, 0.0877]], [0.0597, 0.757, 0.1155]],
    [[62, 63], [[0.0993, 1.3468, -0.0304], [0.0937, 1.2962, -0.0331]], [0.0858, 1.2467, -0.0224]],
    [[64], [[-0.1009, 1.3644, -0.0307]], [-0.0943, 1.2973, -0.0237]],
    [[65], [[0.0066, 1.4326, -0.0132]], [-0.0407, 1.4671, -0.022]],
    [[66], [[0.6155, 1.112, 0.012]], [0.6155, 1.112, 0.462]],
    [[67], [[-0.6155, 1.112, 0.012]], [-0.6155, 1.112, 0.462]],
  ],
  marlo: [
    // Drawn anew.
    [[54, 55], [[0.1997, 0.9502, -0.0862], [0.2204, 0.8398, -0.1094]], [0.219, 0.727, -0.0925]],
  ],
  sable: [
    [[52, 53], [[-0.0409, 1.5545, -0.1551], [-0.07, 1.4412, -0.2093]], [-0.0936, 1.18, -0.186]],
    [[54, 55], [[-0.0148, 1.5603, -0.1626], [-0.0253, 1.4342, -0.2223]], [-0.0338, 1.133, -0.198]],
    [[56, 57], [[0.0137, 1.5588, -0.1626], [0.0233, 1.436, -0.2223]], [0.0312, 1.145, -0.198]],
    [[58, 59], [[0.0398, 1.5545, -0.1551], [0.068, 1.4412, -0.2093]], [0.091, 1.18, -0.186]],
  ],
  odalys: [
    [[60], [[0, 1.5372, -0.084]], [0, 1.4252, -0.1344]],
    [[61, 62], [[0.09, 0.85, -0.19], [0.11, 0.66, -0.208]], [0.13, 0.46, -0.218]],
    [[63, 64], [[-0.09, 0.85, -0.19], [-0.11, 0.66, -0.208]], [-0.13, 0.46, -0.218]],
    [[65], [[0.122, 1.07, 0.1467]], [0.134, 0.945, 0.1607]],
    [[66], [[-0.122, 1.07, 0.1467]], [-0.134, 0.945, 0.1607]],
  ],
  tavi: [
    [[53], [[0.02, 1.156, -0.152]], [0.02, 1.246, -0.152]],
    [[59], [[0.088, 1.04, 0.051]], [0.106, 0.925, 0.069]],
    [[54], [[0.128, 1.5515, 0.048]], [0.1315, 1.5142, 0.0505]],
    [[55], [[-0.1288, 1.5515, 0.0455]], [-0.132, 1.5114, 0.0477]],
    [[56], [[0.0304, 1.4554, -0.0999]], [0.025, 1.4274, -0.0503]],
  ],
};

function build(design: FighterDesign) {
  const rig = buildRig(design.proportions, lib, new Group());
  const started = performance.now();
  const body = new MeshBuilder();
  const chains = design.body(body, rig);
  const geometries = [body.build()];
  let triangles = body.triangles;
  if (design.weapon) {
    const weapon = new MeshBuilder();
    design.weapon(weapon);
    geometries.push(weapon.build());
    triangles += weapon.triangles;
  }
  const took = performance.now() - started;
  const face = buildFacePatch(design.head);
  geometries.push(face);
  triangles += face.index!.count / 3;
  return { rig, chains, geometries, triangles, took };
}

/** The first vertex that breaks a rule, or null. */
function firstBad(g: BufferGeometry): string | null {
  const surf = g.getAttribute('aSurf');
  const normal = g.getAttribute('normal');
  const hull = g.getAttribute('aHull');
  const weight = g.getAttribute('skinWeight');
  const joint = g.getAttribute('skinIndex');
  const at = new Vector3();
  const unit = (a: typeof normal, i: number): boolean => Math.abs(at.set(a.getX(i), a.getY(i), a.getZ(i)).length() - 1) < 1e-3;
  for (let i = 0; i < normal.count; i++) {
    if (!KINDS.has(surf.getX(i))) return `material of ${i}`;
    if (!(surf.getZ(i) >= 0 && surf.getZ(i) <= 1)) return `crease of ${i}`;
    if (!unit(normal, i)) return `normal of ${i}`;
    if (hull && !unit(hull, i)) return `line direction of ${i}`;
    if (!weight) continue;
    const a = weight.getX(i);
    const b = weight.getY(i);
    if (!(a >= 0 && b >= 0) || Math.abs(a + b - 1) > 1e-5) return `weights of ${i}`;
    if (joint.getX(i) >= RIG_BONES + SPRING_BONES || joint.getY(i) >= RIG_BONES + SPRING_BONES) return `bones of ${i}`;
  }
  return null;
}

describe.each([VOSS, JUNO, IBO, QUILL, MARLO, NELL, SABLE, ODALYS, TAVI])('the mesh of $id', (design) => {
  const made = build(design);

  it('stays within the triangle limit with its weapon', () => {
    console.log(`${design.id}: ${made.triangles} triangles, built in ${made.took.toFixed(0)} ms`);
    // Those drawn anew may use more.
    expect(made.triangles).toBeLessThanOrEqual([VOSS, JUNO, IBO, QUILL, MARLO, NELL].includes(design) ? DRAWN_LIMIT : 40_000);
  });

  it('gives every vertex a material, a crease, a unit normal and sound weights', () => {
    for (const g of made.geometries) expect(firstBad(g)).toBeNull();
  });

  it('keeps its spring bones where they were', () => {
    const found = made.chains.map((chain) => [
      chain.bones,
      chain.bones.map((bone) => made.rig.skinBones[bone]!),
      chain.end,
    ] as const);
    expect(found.map(([bones]) => bones)).toEqual(CHAINS[design.id]!.map(([bones]) => bones));
    made.rig.skinBones[0]!.parent!.updateMatrixWorld(true);
    found.forEach(([, bones, end], i) => {
      const [, places, far] = CHAINS[design.id]![i]!;
      bones.forEach((bone, j) => {
        const p = bone.getWorldPosition(new Vector3()).toArray();
        p.forEach((value, k) => expect(value).toBeCloseTo(places[j]![k]!, 3));
      });
      end.toArray().forEach((value, k) => expect(value).toBeCloseTo(far[k]!, 3));
    });
  });

  it('is quick enough to build', () => {
    const [body] = made.geometries;
    const position = body!.getAttribute('position').array as Float32Array;
    const normal = body!.getAttribute('normal').array as Float32Array;
    const run = (): number => {
      const started = performance.now();
      creases([...position], normal, [...body!.getIndex()!.array]);
      return performance.now() - started;
    };
    // The quickest of a few: the first runs are the engine warming up, and others share this machine.
    const took = Math.min(run(), run(), run(), run());
    console.log(`${design.id}: creases ${took.toFixed(0)} ms, ${position.length / 3} vertices`);
    // About 45 ms on a quiet laptop, several times that on a busy one: this only catches work grown out of hand.
    expect(took).toBeLessThan(250);
    expect(made.took).toBeLessThan(1500);
  });
});

describe("Sable's open umbrella", () => {
  const made = (build: (b: MeshBuilder) => void) => {
    const b = new MeshBuilder();
    build(b);
    return { geometry: b.build(), triangles: b.triangles };
  };

  it('is sound and about 1.2 m across', () => {
    const open = made(openUmbrella);
    expect(firstBad(open.geometry)).toBeNull();
    open.geometry.computeBoundingBox();
    const size = open.geometry.boundingBox!.getSize(new Vector3());
    expect(size.x).toBeGreaterThan(1.15);
    expect(size.x).toBeLessThan(1.25);
    console.log(`sable: closed umbrella ${made(umbrella).triangles}, open ${open.triangles} triangles`);
    expect(open.triangles).toBeLessThan(6000);
  });
});

/** The body skinned at rest, to be posed the way a fight would: by finding a bone by name and moving it. */
function posedBody(design: FighterDesign) {
  const made = build(design);
  const root = made.rig.skinBones[0]!.parent!;
  root.updateMatrixWorld(true);
  const geometry = made.geometries[0]!;
  const mesh = new SkinnedMesh(geometry);
  mesh.bind(new Skeleton(made.rig.skinBones), root.matrixWorld);
  const joints = geometry.getAttribute('skinIndex');
  const weight = geometry.getAttribute('skinWeight');
  const bone = (name: string) => root.getObjectByName(name)!;
  /** Where the vertices that hang wholly on a bone are now. */
  const on = (name: string): Vector3[] => {
    const index = (made.rig.skinBones as unknown[]).indexOf(bone(name));
    return Array.from({ length: joints.count }, (_, i) => i)
      .filter((i) => joints.getX(i) === index && (weight.getY(i) === 0 || joints.getY(i) === index))
      .map((i) => mesh.getVertexPosition(i, new Vector3()));
  };
  return { bone, on, update: () => root.updateMatrixWorld(true) };
}

describe("Odalys's organ", () => {
  const posed = () => posedBody(ODALYS);

  it('shows the lit band of the one pipe whose bone is scaled, and hides the other six', () => {
    const { bone, on, update } = posed();
    /** The least and greatest distance of a pipe's band from its axis, as a share of the pipe's radius. */
    const reach = (rank: number): [number, number] => {
      const own = bone(PIPE_BONES[rank]!);
      const from = own.getWorldPosition(new Vector3());
      const along = new Vector3(0, 1, 0).applyQuaternion(own.getWorldQuaternion(new Quaternion()));
      const away = on(PIPE_BONES[rank]!).map((p) => {
        p.sub(from);
        return p.addScaledVector(along, -p.dot(along)).length() / PIPE_RADII[rank]!;
      });
      expect(away.length).toBeGreaterThan(20);
      return [Math.min(...away), Math.max(...away)];
    };
    PIPE_BONES.forEach((_, lit) => {
      PIPE_BONES.forEach((name, rank) => bone(name).scale.set(rank === lit ? 1.3 : 1, 1, rank === lit ? 1.3 : 1));
      update();
      PIPE_BONES.forEach((_name, rank) => {
        const [near, far] = reach(rank);
        if (rank === lit) expect(near).toBeGreaterThan(1.05);
        else expect(far).toBeLessThan(0.95);
      });
    });
  });

  it('pumps the bellows out of the side of the case', () => {
    const { bone, on, update } = posed();
    const span = (scale: number): [number, number] => {
      bone(BELLOWS_BONE).scale.x = scale;
      update();
      const root = bone(BELLOWS_BONE).getWorldPosition(new Vector3()).x;
      const x = on(BELLOWS_BONE).map((p) => p.x - root);
      return [Math.min(...x), Math.max(...x)];
    };
    const [near, far] = span(1);
    expect(far).toBeGreaterThan(0.1);
    for (const scale of [0.55, 1.15]) {
      const [a, b] = span(scale);
      expect(a).toBeCloseTo(near * scale, 3);
      expect(b).toBeCloseTo(far * scale, 3);
    }
  });
});

describe("Tavi's wheels and satchel", () => {
  it('turns each heel wheel on its own axle, clear of the floor', () => {
    const { bone, on, update } = posedBody(TAVI);
    for (const name of WHEEL_BONES) {
      const own = bone(name);
      const axle = own.getWorldPosition(new Vector3());
      const before = on(name);
      expect(before.length).toBeGreaterThan(100);
      expect(Math.min(...before.map((p) => p.y))).toBeGreaterThan(0.02);
      own.rotateX(1);
      update();
      on(name).forEach((p, i) => {
        // Each vertex keeps its place along the axle and its distance from it, and goes round.
        expect(p.x).toBeCloseTo(before[i]!.x, 4);
        const radius = Math.hypot(before[i]!.y - axle.y, before[i]!.z - axle.z);
        expect(Math.hypot(p.y - axle.y, p.z - axle.z)).toBeCloseTo(radius, 4);
        expect(radius).toBeLessThan(WHEEL_RADIUS + 0.003);
        if (radius > 0.01) expect(p.distanceTo(before[i]!)).toBeGreaterThan(radius * 0.9);
      });
    }
  });

  it('swings the satchel whole from the back to the front, clear of the chest', () => {
    const { bone, on, update } = posedBody(TAVI);
    const behind = on(SATCHEL_BONE);
    expect(behind.length).toBeGreaterThan(200);
    expect(Math.max(...behind.map((p) => p.z))).toBeLessThan(-0.1);
    bone(SATCHEL_BONE).rotateY(Math.PI);
    update();
    const front = on(SATCHEL_BONE);
    expect(Math.min(...front.map((p) => p.z))).toBeGreaterThan(0.05);
    front.forEach((p, i) => expect(p.y).toBeCloseTo(behind[i]!.y, 4));
  });
});
