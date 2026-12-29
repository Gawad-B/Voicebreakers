import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Mesh, NoBlending, OrthographicCamera, Scene, ShaderMaterial,
  type IUniform, type WebGLRenderer, type WebGLRenderTarget,
} from 'three';

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** A program that fills a whole target. `add` sums onto what is there. */
export function passMaterial(fragmentShader: string, uniforms: Record<string, IUniform>, add = false): ShaderMaterial {
  return new ShaderMaterial({
    uniforms, fragmentShader, vertexShader: VERTEX,
    depthTest: false, depthWrite: false, transparent: add, blending: add ? AdditiveBlending : NoBlending,
  });
}

/** Runs passes over one triangle that covers the whole target. */
export class Screen {
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera();
  private readonly mesh: Mesh;
  private readonly renderer: WebGLRenderer;

  constructor(renderer: WebGLRenderer) {
    this.renderer = renderer;
    const triangle = new BufferGeometry();
    triangle.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.mesh = new Mesh(triangle);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  compile(material: ShaderMaterial): void {
    this.mesh.material = material;
    this.renderer.compile(this.scene, this.camera);
  }

  /** `target` null is the canvas. Nothing is cleared: every pixel is written or summed onto. */
  draw(material: ShaderMaterial, target: WebGLRenderTarget | null): void {
    this.mesh.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.autoClear = false;
    this.renderer.render(this.scene, this.camera);
    this.renderer.autoClear = true;
  }
}
