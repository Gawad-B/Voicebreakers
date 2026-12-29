import {
  Bone, BoxGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Skeleton, SkinnedMesh, type ShaderMaterial, Color,
} from 'three';
import { describe, expect, it } from 'vitest';
import { createReveal, nearClear, revealCut, wallClear } from '../../src/render/arena/reveal';
import { occluder, STAND_INS } from '../../src/render/occluders';
import { LAYER_OCCLUDERS } from '../../src/render/shared';

const geometry = new BoxGeometry();
const paint = new MeshBasicMaterial();

describe('a stand-in', () => {
  it('shares the shape, sits on its own layer as a child that does not move, and casts nothing', () => {
    const source = new Mesh(geometry, paint);
    source.castShadow = source.receiveShadow = true;
    source.frustumCulled = false;
    const stand = occluder(source);
    expect(stand.geometry).toBe(geometry);
    expect(stand.parent).toBe(source);
    expect(stand.layers.mask).toBe(1 << LAYER_OCCLUDERS);
    expect([stand.castShadow, stand.receiveShadow, stand.frustumCulled]).toEqual([false, false, false]);
    expect(stand.position.lengthSq()).toBe(0);
    expect(STAND_INS).toContain(stand);
  });

  it('shares the skeleton and how it is bound', () => {
    const source = new SkinnedMesh(geometry, paint);
    const skeleton = new Skeleton([new Bone()]);
    source.bind(skeleton, new Matrix4().makeTranslation(1, 2, 3));
    const stand = occluder(source) as SkinnedMesh;
    expect(stand.skeleton).toBe(skeleton);
    expect(stand.bindMatrix.equals(source.bindMatrix)).toBe(true);
    expect(stand.bindMode).toBe(source.bindMode);
  });

  it('shares the places of instances and follows their number', () => {
    const source = new InstancedMesh(geometry, paint, 5);
    const stand = occluder(source) as InstancedMesh;
    expect(stand.instanceMatrix).toBe(source.instanceMatrix);
    expect(stand.count).toBe(5);
    source.count = 2;
    (stand.onBeforeRender as () => void)();
    expect(stand.count).toBe(2);
  });

  it('uses one material for each kind, and a different one per kind', () => {
    const plain = occluder(new Mesh(geometry, paint));
    const skinned = new SkinnedMesh(geometry, paint);
    skinned.bind(new Skeleton([new Bone()]));
    const instanced = new InstancedMesh(geometry, paint, 1);
    expect(occluder(new Mesh(geometry, paint)).material).toBe(plain.material);
    const kinds = new Set([plain.material, occluder(skinned).material, occluder(instanced).material]);
    expect(kinds.size).toBe(3);
  });
});

describe('a stand-in of something the picture cuts', () => {
  const radius = { value: -1 };
  const reveal = createReveal(1, radius, { value: 0 }, { value: new Color() });
  const cut = revealCut(reveal, wallClear('vWorld'));
  const of = (mesh: Mesh): ShaderMaterial => mesh.material as ShaderMaterial;

  it('discards by the picture\'s own tests, with its uniforms', () => {
    const { fragmentShader, vertexShader, uniforms } = of(occluder(new Mesh(geometry, paint), cut));
    expect(fragmentShader).toContain('revealEdge(length(vWorld.xz))');
    expect(fragmentShader).toContain(wallClear('vWorld'));
    expect(vertexShader).toContain('instanceMatrix * world');
    expect(uniforms['uRevealR']).toBe(radius);
  });

  it('has one material for a cut and kind, and leaves the whole stand-in as it was', () => {
    const whole = of(occluder(new Mesh(geometry, paint)));
    const first = of(occluder(new Mesh(geometry, paint), cut));
    expect(of(occluder(new Mesh(geometry, paint), cut))).toBe(first);
    expect(of(occluder(new InstancedMesh(geometry, paint, 1), cut))).not.toBe(first);
    expect(first).not.toBe(whole);
    expect(whole.fragmentShader).not.toContain('vWorld');
    expect(whole.vertexShader).not.toContain('vWorld');
  });

  it('is built into the same text for either side of the mood circle, and another for another test', () => {
    const other = revealCut(createReveal(-1, radius, { value: 0 }, { value: new Color() }), wallClear('vWorld'));
    const shader = (c: typeof cut): string => of(occluder(new Mesh(geometry, paint), c)).fragmentShader;
    expect(shader(other)).toBe(shader(cut));
    expect(shader(revealCut(reveal, nearClear('vWorld')))).not.toBe(shader(cut));
  });
});
