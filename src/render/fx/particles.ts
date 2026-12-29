import {
  Color, CustomBlending, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor,
  OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, UniformsLib, UniformsUtils,
} from 'three';
import { clamp, clamp01, easeOutCubic } from '../../core/math';
import { FLASH, SURROUNDINGS } from '../shared';
import { PARTICLE_FRAGMENT, PARTICLE_VERTEX } from './particleShader';

export const Shape = {
  burst: 0, shock: 1, streak: 2, puff: 3, shard: 4, crescent: 5, shadow: 6, drop: 7, crown: 8, sliver: 9, flame: 10, plate: 11,
} as const;
/** `standing` grows up from its place. `page` stands upright around it and parts sideways by `rotation` metres and back. */
export const Orient = { screen: 0, velocity: 1, ground: 2, standing: 3, page: 4 } as const;
export const Floor = { through: 0, bounce: 1, die: 2, rest: 3 } as const;

/** One particle to spawn. The caller reuses a single instance, so nothing is allocated. */
export interface Seed {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number;
  size0: number; size1: number;
  /** Width over length, 1 for round shapes. */
  thin: number;
  rotation: number;
  spin: number;
  shape: number;
  orient: number;
  color: number;
  /** How bright a thing that gives light is, above 1 to glow. 0 takes light instead and is lit like its surroundings. */
  glow: number;
  alpha: number;
  drag: number;
  /** Downward acceleration. Negative rises. */
  gravity: number;
  delay: number;
  /** What happens at y = 0. */
  floor: number;
}

const F = {
  x: 0, y: 1, z: 2, vx: 3, vy: 4, vz: 5, age: 6, life: 7, size0: 8, size1: 9, thin: 10, rotation: 11,
  spin: 12, shape: 13, orient: 14, r: 15, g: 16, b: 17, glow: 18, drag: 19, gravity: 20, seed: 21, alpha: 22, floor: 23,
} as const;
const STRIDE = 24;
/** Room only a blow's own flash may take. */
export const RESERVED = 48;

export class Particles {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly data: Float32Array;
  private readonly place: InstancedBufferAttribute;
  private readonly axis: InstancedBufferAttribute;
  private readonly form: InstancedBufferAttribute;
  private readonly paint: InstancedBufferAttribute;
  private readonly extra: InstancedBufferAttribute;
  private readonly color = new Color();
  private readonly capacity: number;
  private count = 0;
  private spawned = 0;

  constructor(capacity: number) {
    this.capacity = capacity;
    this.data = new Float32Array(capacity * STRIDE);
    const quad = new PlaneGeometry(2, 2);
    const geometry = new InstancedBufferGeometry();
    geometry.setIndex(quad.getIndex());
    geometry.setAttribute('position', quad.getAttribute('position'));
    const attribute = (name: string, size: number): InstancedBufferAttribute => {
      const a = new InstancedBufferAttribute(new Float32Array(capacity * size), size);
      a.setUsage(DynamicDrawUsage);
      geometry.setAttribute(name, a);
      return a;
    };
    this.place = attribute('iPlace', 3);
    this.axis = attribute('iAxis', 3);
    this.form = attribute('iForm', 4);
    this.paint = attribute('iPaint', 4);
    this.extra = attribute('iExtra', 4);
    geometry.instanceCount = 0;
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        uniforms: { ...UniformsUtils.clone(UniformsLib.lights), ...SURROUNDINGS, ...FLASH },
        lights: true,
        vertexShader: PARTICLE_VERTEX,
        fragmentShader: PARTICLE_FRAGMENT,
        transparent: true,
        depthWrite: false,
        // Premultiplied, so one draw call holds both what gives light and what takes it.
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
  }

  /** A `vital` particle may use the reserved room. Without room it is dropped. */
  spawn(s: Seed, vital = false): void {
    if (this.count >= (vital ? this.capacity : this.capacity - RESERVED)) return;
    const d = this.data;
    const o = this.count++ * STRIDE;
    const color = this.color.set(s.color);
    if (s.glow > 0) {
      // Deepened and brought to one strength, so that every colour glows as much and stays itself.
      const top = Math.max(color.r, color.g, color.b, 1e-3);
      color.r = (color.r / top) ** 1.4 * s.glow;
      color.g = (color.g / top) ** 1.4 * s.glow;
      color.b = (color.b / top) ** 1.4 * s.glow;
    }
    d[o + F.x] = s.x; d[o + F.y] = s.y; d[o + F.z] = s.z;
    d[o + F.vx] = s.vx; d[o + F.vy] = s.vy; d[o + F.vz] = s.vz;
    d[o + F.age] = -s.delay; d[o + F.life] = s.life;
    d[o + F.size0] = s.size0; d[o + F.size1] = s.size1; d[o + F.thin] = s.thin;
    d[o + F.rotation] = s.rotation; d[o + F.spin] = s.spin;
    d[o + F.shape] = s.shape; d[o + F.orient] = s.orient;
    d[o + F.r] = color.r; d[o + F.g] = color.g; d[o + F.b] = color.b;
    d[o + F.glow] = s.glow; d[o + F.drag] = s.drag; d[o + F.gravity] = s.gravity;
    d[o + F.alpha] = s.alpha; d[o + F.floor] = s.floor;
    d[o + F.seed] = (this.spawned++ * 0.61803) % 1;
  }

  update(dt: number): void {
    const d = this.data;
    let kept = 0;
    let shown = 0;
    for (let i = 0; i < this.count; i++) {
      const from = i * STRIDE;
      const age = d[from + F.age]! + dt;
      if (age >= d[from + F.life]!) continue;
      // Closed up in order: what was thrown first stays behind.
      const o = kept++ * STRIDE;
      if (o !== from) d.copyWithin(o, from, from + STRIDE);
      d[o + F.age] = age;
      if (age < 0) continue;

      const keep = Math.exp(-d[o + F.drag]! * dt);
      d[o + F.vx]! *= keep;
      d[o + F.vy] = d[o + F.vy]! * keep - d[o + F.gravity]! * dt;
      d[o + F.vz]! *= keep;
      d[o + F.x]! += d[o + F.vx]! * dt;
      d[o + F.y]! += d[o + F.vy]! * dt;
      d[o + F.z]! += d[o + F.vz]! * dt;
      d[o + F.rotation]! += d[o + F.orient] === Orient.page ? 0 : d[o + F.spin]! * dt;

      const t = clamp01(age / d[o + F.life]!);
      let size = d[o + F.size0]! + (d[o + F.size1]! - d[o + F.size0]!) * easeOutCubic(t);
      let thin = d[o + F.thin]!;
      const shape = d[o + F.shape]!;
      const floor = d[o + F.floor]!;
      if (floor !== Floor.through) {
        const low = floor === Floor.rest ? size * 0.6 : 0.012;
        if (d[o + F.y]! < low) {
          if (floor === Floor.die && d[o + F.vy]! < 0) d[o + F.age] = d[o + F.life]!;
          d[o + F.y] = low;
          if (floor === Floor.bounce) {
            const down = d[o + F.vy]!;
            d[o + F.vy] = down < -0.8 ? -down * 0.42 : 0;
            const slide = down < -0.8 ? 0.7 : Math.exp(-4 * dt);
            d[o + F.vx]! *= slide;
            d[o + F.vz]! *= slide;
          }
        }
      }
      if (shape === Shape.streak || shape === Shape.drop) {
        // The faster it goes, the longer it is drawn, at the same width.
        // A slow drop is still a round bead, not a flattened one.
        const stretch = clamp(Math.hypot(d[o + F.vx]!, d[o + F.vy]!, d[o + F.vz]!) / 7, shape === Shape.drop ? 1 : 0.4, 1.9);
        size *= stretch;
        thin /= stretch;
      }
      this.place.setXYZ(shown, d[o + F.x]!, d[o + F.y]!, d[o + F.z]!);
      this.axis.setXYZ(shown, d[o + F.vx]!, d[o + F.vy]!, d[o + F.vz]!);
      this.form.setXYZW(shown, size, thin, d[o + F.rotation]!, shape);
      this.paint.setXYZW(shown, d[o + F.r]!, d[o + F.g]!, d[o + F.b]!, d[o + F.alpha]! * (1 - clamp01((t - 0.7) / 0.3)));
      this.extra.setXYZW(shown, t, d[o + F.seed]!, d[o + F.orient]!, d[o + F.glow]!);
      shown++;
    }
    this.count = kept;
    this.mesh.geometry.instanceCount = shown;
    this.mesh.visible = shown > 0;
    if (shown === 0) return;
    this.place.needsUpdate = this.axis.needsUpdate = this.form.needsUpdate = true;
    this.paint.needsUpdate = this.extra.needsUpdate = true;
  }

  clear(): void {
    this.count = 0;
    this.mesh.geometry.instanceCount = 0;
    this.mesh.visible = false;
  }
}
