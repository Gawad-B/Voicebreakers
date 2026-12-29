import { Bone, BufferAttribute, BufferGeometry, MeshBasicMaterial, Skeleton, SkinnedMesh } from 'three';
import { describe, expect, it } from 'vitest';
import { createAfterimage } from '../../src/characters/afterimage';

function setUp() {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
  const skeleton = new Skeleton([new Bone()]);
  skeleton.computeBoneTexture();
  const mesh = new SkinnedMesh(geometry, new MeshBasicMaterial());
  const afterimage = createAfterimage([{ geometry, skeleton, mesh, shown: () => true }], 0xffffff);
  return { afterimage, visible: () => afterimage.root.children[0]!.visible };
}

describe('an afterimage', () => {
  it('goes when its time is up, or at once when told to', () => {
    const { afterimage, visible } = setUp();
    afterimage.leave(0.4, 0);
    afterimage.update(0.3);
    expect(visible()).toBe(true);
    afterimage.update(0.2);
    expect(visible()).toBe(false);
    afterimage.leave(0.4, 0);
    expect(visible()).toBe(true);
    afterimage.leave(0, 0);
    expect(visible()).toBe(false);
    // Nothing of it comes back with the next frame.
    afterimage.update(0.1);
    expect(visible()).toBe(false);
  });

  it('still waits to be drawn once if it is told to go before the first one', () => {
    const { afterimage, visible } = setUp();
    afterimage.leave(0, 0);
    expect(visible()).toBe(true);
  });
});
