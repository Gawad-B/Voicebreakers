import {
  LinearFilter, LinearMipmapLinearFilter, Matrix4, PerspectiveCamera, Plane, Vector3, Vector4, WebGLRenderTarget,
  type Scene, type WebGLRenderer,
} from 'three';
import type { Graphics } from '../../core/contracts';
import { MIRROR } from '../shared';
import { fit, type HdrFormat } from './targets';

/** Size of the mirrored picture, as a share of the scene's. Smaller is blurrier. */
const SHARE: Record<Graphics['reflections'], number> = { off: 0, low: 0.35, medium: 0.5, high: 0.75 };

/** From clip space, -1..1, to a place in a texture, 0..1. */
const BIAS = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

/** The scene as the floor, the plane y = 0, mirrors it. */
export class Mirror {
  /** Sees layer 0 only. */
  readonly camera = new PerspectiveCamera();
  private target: WebGLRenderTarget | null = null;
  private readonly ahead = new Vector3();
  private readonly floor = new Plane();
  private readonly clip = new Vector4();
  private readonly corner = new Vector4();
  private readonly renderer: WebGLRenderer;

  constructor(renderer: WebGLRenderer) {
    this.renderer = renderer;
  }

  /** `width` and `height` are the scene's. Frees the picture when reflections are off. */
  apply(reflections: Graphics['reflections'], width: number, height: number, format: HdrFormat): void {
    const share = SHARE[reflections];
    if (share === 0) {
      this.target?.dispose();
      this.target = null;
      this.publish(false);
      return;
    }
    const w = Math.max(1, Math.round(width * share));
    const h = Math.max(1, Math.round(height * share));
    this.target ??= new WebGLRenderTarget(w, h, {
      ...format(0), generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter,
    });
    fit(this.renderer, this.target, w, h);
    MIRROR.uMirrorTexel.value.set(1 / w, 1 / h);
    this.publish(true);
  }

  /** Forgets the picture without freeing it: it went with the old graphics. */
  drop(): void {
    this.target = null;
    this.publish(false);
  }

  render(scene: Scene, main: PerspectiveCamera): void {
    if (!this.target) return;
    this.aim(main);
    // Nothing may read the picture while it is being drawn.
    this.publish(false);
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(scene, this.camera);
    this.publish(true);
  }

  /** Puts the camera below the floor, looking up as far as the main one looks down, and writes the lookup matrix. */
  aim(main: PerspectiveCamera): void {
    main.updateMatrixWorld();
    const m = main.matrixWorld.elements;
    const camera = this.camera;
    camera.position.set(m[12]!, -m[13]!, m[14]!);
    camera.up.set(m[4]!, -m[5]!, m[6]!);
    camera.lookAt(this.ahead.set(-m[8]!, m[9]!, -m[10]!).add(camera.position));
    camera.updateMatrixWorld();

    const projection = camera.projectionMatrix.copy(main.projectionMatrix);
    // Left and right swap in this view, and so does an off-centre frustum.
    projection.elements[8] = -projection.elements[8]!;
    MIRROR.uMirrorMatrix.value.multiplyMatrices(BIAS, projection).multiply(camera.matrixWorldInverse);
    this.clipAtFloor();
  }

  /** Tilts the near plane onto the floor, after Lengyel, so nothing below the floor shows. */
  private clipAtFloor(): void {
    this.floor.normal.set(0, 1, 0);
    this.floor.constant = 0;
    this.floor.applyMatrix4(this.camera.matrixWorldInverse);
    const { x, y, z } = this.floor.normal;
    const clip = this.clip.set(x, y, z, this.floor.constant);
    const e = this.camera.projectionMatrix.elements;
    const corner = this.corner.set(
      (Math.sign(x) + e[8]!) / e[0]!, (Math.sign(y) + e[9]!) / e[5]!, -1, (1 + e[10]!) / e[14]!,
    );
    const reach = clip.dot(corner);
    // Nothing above the floor is in view, so there is nothing to cut.
    if (reach <= 0) return;
    clip.multiplyScalar(2 / reach);
    e[2] = clip.x;
    e[6] = clip.y;
    e[10] = clip.z + 1;
    e[14] = clip.w;
  }

  private publish(on: boolean): void {
    MIRROR.uMirror.value = on && this.target ? this.target.texture : null;
    MIRROR.uMirrorOn.value = on && this.target ? 1 : 0;
  }
}
