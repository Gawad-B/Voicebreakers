import { PerspectiveCamera, Vector3, Vector4, type WebGLRenderer } from 'three';
import { describe, expect, it } from 'vitest';
import { Mirror } from '../../src/render/pipeline/mirror';
import { MIRROR } from '../../src/render/shared';

const main = new PerspectiveCamera(50, 16 / 9, 0.2, 900);
main.position.set(3, 2.5, -8);
main.lookAt(0, 1, 0);
main.rotateZ(0.3);
main.updateMatrixWorld();

const mirror = new Mirror(null as unknown as WebGLRenderer);
mirror.aim(main);

/** Where a camera sees a point, in clip space. */
function clip(camera: PerspectiveCamera, at: Vector3): Vector4 {
  return new Vector4(at.x, at.y, at.z, 1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
}

describe('the mirrored camera', () => {
  it('finds for a point the place where its reflection was drawn, roll and all', () => {
    for (const point of [new Vector3(1, 0, 2), new Vector3(-2, 1.7, 4), new Vector3(5, 3, 9)]) {
      const seen = clip(main, new Vector3(point.x, -point.y, point.z));
      const stored = new Vector4(point.x, point.y, point.z, 1).applyMatrix4(MIRROR.uMirrorMatrix.value);
      const drawn = clip(mirror.camera, point);
      expect(stored.x / stored.w).toBeCloseTo(drawn.x / drawn.w / 2 + 0.5);
      expect(stored.y / stored.w).toBeCloseTo(drawn.y / drawn.w / 2 + 0.5);
      // Left and right swap, so that triangles keep their winding.
      expect(stored.x / stored.w).toBeCloseTo(0.5 - seen.x / seen.w / 2);
      expect(stored.y / stored.w).toBeCloseTo(seen.y / seen.w / 2 + 0.5);
    }
    expect(mirror.camera.matrixWorld.determinant()).toBeCloseTo(1);
  });

  it('draws nothing below the floor, and everything above it out to the sky', () => {
    const inFront = (at: Vector3) => {
      const c = clip(mirror.camera, at);
      return c.z >= -c.w && c.z <= c.w;
    };
    expect(inFront(new Vector3(0, 0.05, 3))).toBe(true);
    expect(inFront(new Vector3(0, -0.05, 3))).toBe(false);
    expect(inFront(new Vector3(-200, 60, 460))).toBe(true);
  });
});

it('tells the floor how large one texel of the mirrored picture is', () => {
  const sized = new Mirror({ initRenderTarget() {} } as unknown as WebGLRenderer);
  sized.apply('high', 1920, 1080, () => ({}));
  expect(MIRROR.uMirrorTexel.value.toArray()).toEqual([1 / 1440, 1 / 810]);
  sized.apply('off', 1920, 1080, () => ({}));
});
