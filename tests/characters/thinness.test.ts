import { Group, Quaternion, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { fingerBone, RIG_BONES } from '../../src/characters/bones';
import { headPoint } from '../../src/characters/head';
import { JUNO } from '../../src/characters/juno';
import { MATERIAL } from '../../src/characters/materials';
import { MeshBuilder } from '../../src/characters/meshBuilder';
import type { FighterDesign } from '../../src/characters/model';
import type { MotionLibrary } from '../../src/characters/motion';
import { buildRig } from '../../src/characters/rig';
import type { Rig } from '../../src/characters/rig';
import { QUILL } from '../../src/characters/quill';
import { VOSS } from '../../src/characters/voss';

/** As in mesh.test.ts: the rig takes only finger places and rest turns from the library. */
const lib = {
  restQuat: Array.from({ length: RIG_BONES }, () => new Quaternion()),
  restPos: Array.from({ length: RIG_BONES }, (_, i) => new Vector3(i * 0.01, 1 - i * 0.001, 0)),
} as unknown as MotionLibrary;

function body(design: FighterDesign): { rig: Rig; g: BufferGeometry } {
  const rig = buildRig(design.proportions, lib, new Group());
  const builder = new MeshBuilder();
  design.body(builder, rig);
  return { rig, g: builder.build() };
}

const isSkin = (material: number): boolean => material === MATERIAL.skin || material === MATERIAL.face;

/** Mean thinness of the vertices of one kind within `reach` of a place, or of the nearest one. */
function thinAt(g: BufferGeometry, at: Vector3, wanted: (material: number) => boolean, reach = 0): number {
  const position = g.getAttribute('position');
  const surf = g.getAttribute('aSurf');
  const thin = g.getAttribute('aThin');
  const p = new Vector3();
  let nearest = Infinity;
  let value = NaN;
  let sum = 0;
  let count = 0;
  for (let i = 0; i < position.count; i++) {
    if (!wanted(surf.getX(i))) continue;
    const d = p.fromBufferAttribute(position, i).distanceTo(at);
    if (d < nearest) { nearest = d; value = thin.getX(i); }
    if (d < reach) { sum += thin.getX(i); count++; }
  }
  return count ? sum / count : value;
}

// No light goes through one who is drawn, so only the others are measured.
describe.each([JUNO])('how thin $id is', (design) => {
  const { rig, g } = body(design);
  const d = design.head;
  /** A place on the head, enlarged as the head is. */
  const onHead = (h: number, angle: number, grow = 0): Vector3 => {
    const chin = new Vector3(0, d.chinY, 0);
    return headPoint(d, h, angle, grow).sub(chin).multiplyScalar(d.scale).add(chin);
  };

  it('is thin at the nose and the ears and broad at the cheek', () => {
    const nose = thinAt(g, onHead(0.245, 0, 0.011), isSkin);
    const ear = thinAt(g, onHead(0.37, 1.68, 0.002), isSkin, 0.03);
    const cheek = thinAt(g, onHead(0.3, 0.8), isSkin);
    console.log(`${design.id}: nose ${nose.toFixed(2)}, ear ${ear.toFixed(2)}, cheek ${cheek.toFixed(2)}`);
    expect(nose).toBeGreaterThan(0.6);
    expect(ear).toBeGreaterThan(0.4);
    expect(cheek).toBeLessThan(0.15);
  });

  it('is nothing on the back', () => {
    const back = new Vector3(0.04, rig.restPos[3]!.y, -0.3);
    expect(thinAt(g, back, () => true)).toBeLessThan(0.15);
  });

  it('comes out the same each time, between 0 and 1', () => {
    const thin = g.getAttribute('aThin');
    expect(thin.itemSize).toBe(1);
    expect(body(design).g.getAttribute('aThin').array).toEqual(thin.array);
    for (let i = 0; i < thin.count; i++) {
      const w = thin.getX(i);
      if (!(w >= 0 && w <= 1)) throw new Error(`vertex ${i}: ${w}`);
    }
  });
});

describe('one who is drawn', () => {
  it('says other things here: which side of a lock a point is on, and what hangs loose, from -1 to 1', () => {
    const thin = body(VOSS).g.getAttribute('aThin').array;
    expect(thin.some((w) => w < 0)).toBe(true);
    expect(thin.every((w) => w >= -1 && w <= 1)).toBe(true);
  });
});

describe('how thin hands and loose cloth are', () => {

  it('is thin on a finger', () => {
    const { rig, g } = body(QUILL);
    const finger = thinAt(g, rig.restPos[fingerBone('L', 2, 1)]!.clone(), isSkin, 0.016);
    console.log(`quill: finger ${finger.toFixed(2)}`);
    expect(finger).toBeGreaterThan(0.6);
  });

  it('knows the end of a scarf', () => {
    const { g } = body(JUNO);
    const cloth = (material: number): boolean => material === MATERIAL.cloth;
    expect(thinAt(g, new Vector3(0.214, 1.28, -0.25), cloth)).toBeGreaterThan(0.6);
  });
});
