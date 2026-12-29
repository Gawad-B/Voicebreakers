import {
  BufferAttribute, BufferGeometry, Color, CustomBlending, DoubleSide, DynamicDrawUsage, Mesh, OneFactor,
  OneMinusSrcAlphaFactor, ShaderMaterial, Vector3, type Object3D,
} from 'three';
import { clamp01, smoothstep } from '../../core/math';

/** Enough to cover LIFE at 165 frames a second. */
const SAMPLES = 24;
const STEPS = 5;
const LIFE = 0.14;
/** A switched-off ribbon closes in this long, a little under 0.07 s so a whole frame fits. */
const CLOSE = 0.065;
/** Tip speeds in m/s between which the ribbon fades in. A slower blade is not a swing. */
const SLOW = 4;
const FAST = 12;
/** Per sample: tip xyz, base xyz, time, strength. */
const STRIDE = 8;
const POINTS = (SAMPLES - 1) * STEPS + 1;

function catmull(p0: number, p1: number, p2: number, p3: number, t: number): number {
  return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
}

/** Ribbon behind a weapon: recent tip and base positions, smoothed, narrowing with age and slowness. */
export class Trail {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  /** Newest first. Doubles, so times stay exact through a long session. */
  private readonly samples = new Float64Array(SAMPLES * STRIDE);
  private readonly positions = new BufferAttribute(new Float32Array(POINTS * 6), 3);
  private readonly ages = new BufferAttribute(new Float32Array(POINTS * 6), 3);
  private readonly point = new Vector3();
  private count = 0;
  private time = 0;
  private tip: Object3D | null = null;
  private base: Object3D | null = null;
  private on = false;

  constructor() {
    const geometry = new BufferGeometry();
    this.positions.setUsage(DynamicDrawUsage);
    this.ages.setUsage(DynamicDrawUsage);
    geometry.setAttribute('position', this.positions);
    geometry.setAttribute('aAge', this.ages);
    const index: number[] = [];
    for (let i = 0; i < POINTS - 1; i++) {
      const v = i * 2;
      index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
    }
    geometry.setIndex(index);
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        uniforms: { uColor: { value: new Color() } },
        transparent: true,
        depthWrite: false,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        side: DoubleSide,
        vertexShader: /* glsl */ `
          attribute vec3 aAge;
          varying vec3 vAge;
          void main() {
            vAge = aAge;
            gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          varying vec3 vAge;
          /** 1 within \`half\` of \`mid\`, smooth over a pixel. */
          float strand(float u, float mid, float half_) {
            float w = max(fwidth(u), 1e-4);
            return (1.0 - smoothstep(half_ - w, half_ + w, abs(u - mid))) * step(1e-3, half_);
          }
          void main() {
            // x is age 0..1, y runs from the base (0) to the tip (1) of the whole blade, z is the swing's strength.
            float age = vAge.x;
            float u = 1.0 - vAge.y;
            float wave = 0.012 * sin(age * 9.0);
            float edge = 0.17 * (1.0 - age * 0.65);
            float lead = strand(u, edge * 0.5, edge * 0.5);
            // Behind the hot edge, two strokes of the fighter's colour that thin out and end apart.
            float second = strand(u, 0.34 + wave, 0.1 * (1.0 - age / 0.8));
            float third = strand(u, 0.63 - wave, 0.06 * (1.0 - age / 0.6));
            float fade = (1.0 - smoothstep(0.55, 1.0, age)) * vAge.z;
            float hot = lead * (1.0 - smoothstep(edge * 0.25, edge * 0.75, u)) * (1.0 - age);
            vec3 col = mix(uColor, vec3(6.0), hot);
            float alpha = max(lead, max(second * 0.85, third * 0.65)) * fade;
            if (alpha < 0.004) discard;
            gl_FragColor = vec4(col * alpha, alpha * mix(0.75, 1.0, hot));
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
  }

  set(tip: Object3D, base: Object3D, on: boolean, color: number): void {
    this.tip = tip;
    this.base = base;
    this.on = on;
    if (!on) return;
    // Brought to one strength above 1, so that every fighter's colour glows as much.
    const body = (this.mesh.material.uniforms['uColor']!.value as Color).set(color);
    body.multiplyScalar(2.2 / Math.max(body.r, body.g, body.b, 1e-3));
  }

  update(dt: number): void {
    // A paused frame has no speed to measure.
    if (dt <= 0) return;
    this.time += dt;
    const s = this.samples;
    if (this.on && this.tip && this.base) this.record(this.tip, this.base);
    else if (this.count > 0 && this.time - s[6]! >= CLOSE) this.count = 0;
    while (this.count > 0 && this.time - s[(this.count - 1) * STRIDE + 6]! > LIFE) this.count--;
    this.mesh.visible = this.count > 1 && this.build();
  }

  private record(tip: Object3D, base: Object3D): void {
    const s = this.samples;
    s.copyWithin(STRIDE, 0, (SAMPLES - 1) * STRIDE);
    tip.getWorldPosition(this.point).toArray(s, 0);
    base.getWorldPosition(this.point).toArray(s, 3);
    s[6] = this.time;
    s[7] = 0;
    if (this.count > 0) {
      const travelled = Math.hypot(s[0]! - s[STRIDE]!, s[1]! - s[STRIDE + 1]!, s[2]! - s[STRIDE + 2]!);
      s[7] = smoothstep(clamp01((travelled / (this.time - s[STRIDE + 6]!) - SLOW) / (FAST - SLOW)));
      // The first sample had nothing to measure from, so it takes the speed of the first step.
      if (this.count === 1) s[STRIDE + 7] = s[7]!;
    }
    this.count = Math.min(SAMPLES, this.count + 1);
  }

  /** Returns whether any of the ribbon can be seen. */
  private build(): boolean {
    const s = this.samples;
    const last = this.count - 1;
    const points = last * STEPS + 1;
    const newest = s[6]!;
    const span = newest - s[last * STRIDE + 6]!;
    // Grows while switched off. The closed part spreads from the newest end to the tail.
    const closing = this.on ? 0 : clamp01((this.time - newest) / CLOSE);
    let seen = false;
    for (let p = 0; p < points; p++) {
      const i = Math.min(last - 1, Math.floor(p / STEPS));
      const t = p / STEPS - i;
      const a = Math.max(0, i - 1) * STRIDE;
      const b = i * STRIDE;
      const c = (i + 1) * STRIDE;
      const d = Math.min(last, i + 2) * STRIDE;
      const time = s[b + 6]! + (s[c + 6]! - s[b + 6]!) * t;
      const age = (this.time - time) / LIFE;
      const along = (newest - time) / span;
      const open = closing > 0 ? clamp01((along - closing * 1.25 + 0.25) * 4) : 1;
      const strength = (s[b + 7]! + (s[c + 7]! - s[b + 7]!) * t) * open;
      // Full width behind a fast blade, closing to a point on the tip's path at the tail.
      const width = Math.max(0, 1 - Math.max(age, along) ** 2) * strength;
      if (width > 0.001) seen = true;
      for (let k = 0; k < 3; k++) {
        const tip = catmull(s[a + k]!, s[b + k]!, s[c + k]!, s[d + k]!, t);
        const base = catmull(s[a + k + 3]!, s[b + k + 3]!, s[c + k + 3]!, s[d + k + 3]!, t);
        this.positions.array[p * 6 + k] = tip + (base - tip) * width;
        this.positions.array[p * 6 + 3 + k] = tip;
      }
      // How far from the tip's path, as a share of the blade: it stays true where the ribbon narrows.
      this.ages.setXYZ(p * 2, age, 1 - width, strength);
      this.ages.setXYZ(p * 2 + 1, age, 1, strength);
    }
    this.mesh.geometry.setDrawRange(0, (points - 1) * 6);
    this.positions.needsUpdate = true;
    this.ages.needsUpdate = true;
    return seen;
  }

  clear(): void {
    this.count = 0;
    this.on = false;
    this.mesh.visible = false;
  }
}
