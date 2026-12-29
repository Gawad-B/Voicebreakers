import {
  Color, DynamicDrawUsage, Euler, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, ShaderMaterial,
  UniformsLib, UniformsUtils, Vector3, type BufferGeometry,
} from 'three';
import { damp } from '../../core/math';
import { FLASH, FLASH_GLSL, SURROUNDINGS } from '../shared';
import { SUN_DIR } from '../sun';
import { PLACE_LIGHT_GLSL } from './placeLight';

/** Lit like the place they are in: two tones of the sun, ambient from above and below, the flash, and brass mirrors. */
export function solidMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...UniformsUtils.clone(UniformsLib.lights), ...SURROUNDINGS, ...FLASH },
    lights: true,
    vertexShader: /* glsl */ `
      /** Colour and how much of a metal it is, or less than 0 for a scrap. */
      attribute vec4 aTint;
      /** In the mesh of the chips: 0 the stone, 1 a scrap's face, 2 its paler back. Each piece shows only its own. */
      attribute float aPart;
      varying vec3 vWorld;
      varying vec4 vTint;
      /** 1 on the faces round a gear's edge. */
      varying float vSide;
      void main() {
        float scrap = step(aTint.a, -0.5);
        vec3 shown = position * (1.0 - abs(step(0.5, aPart) - scrap));
        vTint = vec4(mix(aTint.rgb, vec3(0.78, 0.8, 0.6), 0.35 * step(1.5, aPart)), max(aTint.a, 0.0));
        vSide = 1.0 - abs(normal.z);
        vec4 world = modelMatrix * instanceMatrix * vec4(shown, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      ${FLASH_GLSL}
      ${PLACE_LIGHT_GLSL}
      varying vec3 vWorld;
      varying vec4 vTint;
      varying float vSide;
      const vec3 SUN = normalize(vec3(${SUN_DIR.x}, ${SUN_DIR.y}, ${SUN_DIR.z}));
      void main() {
        // Flat faces, whatever the piece has been stretched to.
        vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
        vec3 above;
        vec3 below;
        vec3 sun;
        placeLight(above, below, sun);
        float lit = smoothstep(0.0, 0.1, dot(n, SUN));
        vec3 col = vTint.rgb * (mix(below, above, n.y * 0.5 + 0.5) * 1.6 + sun * (0.12 + lit * 0.55) + flashLight(vWorld, n));
        if (vTint.a > 0.0 && uSurroundingsLod > 0.0) {
          vec3 ray = reflect(normalize(vWorld - cameraPosition), n);
          // Metal is darker than paint where it mirrors something dim, and flares where it catches the sun.
          col *= 1.0 - 0.3 * vTint.a;
          col += vTint.rgb * textureLod(uSurroundings, ray, uSurroundingsLod * 0.35).rgb * vTint.a * 1.2;
          col += mix(vTint.rgb, vec3(1.0), 0.4) * sun * pow(max(dot(ray, SUN), 0.0), 6.0) * vTint.a * 0.6;
        }
        float hot = hotPlace(above);
        vec3 glint = vec3(0.0);
        if (hot > 0.0) {
          // Orange on orange: a cool shade side, an inked edge, and for brass a flash as a face comes round.
          vec3 eye = normalize(cameraPosition - vWorld);
          float key = smoothstep(0.1, 0.7, dot(n, normalize(SUN + vec3(0.0, 1.0, 0.0))));
          // Stone goes cool and dark out of the light. Brass goes to a deep bronze there and pale gold in it.
          vec3 shade = mix(vec3(0.4, 0.45, 0.85), vec3(0.3, 0.52, 0.6), vTint.a);
          col = mix(col, col * shade + vec3(0.015, 0.016, 0.05) * (1.0 - vTint.a), hot * (1.0 - key));
          col = mix(col, vec3(0.95, 0.82, 0.42), hot * key * vTint.a);
          // Never darker than deep bronze on a wheel's faces: black ones would look cut out of the picture.
          col = max(col, vec3(0.17, 0.095, 0.045) * hot * vTint.a);
          // A gear is inked round its edge, a chip where its faces turn away.
          float ink = mix(1.0 - smoothstep(0.2, 0.5, abs(dot(n, eye))), vSide, vTint.a);
          col = mix(col, vec3(0.035, 0.018, 0.065), ink * hot);
          float flare = pow(max(dot(n, normalize(eye + vec3(0.3, 0.9, 0.2))), 0.0), 6.0);
          glint = vec3(1.3, 1.1, 0.6) * flare * (1.0 - vSide) * vTint.a * hot;
        }
        gl_FragColor = vec4(min(col, vec3(0.96)) + glint, 1.0);
      }`,
  });
}

/** One piece to throw. The caller reuses a single instance. */
export interface Piece {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  size: number;
  /** Height over width when lying. */
  flat: number;
  life: number;
  color: number;
  /** `SCRAP` for one of the flat ones. */
  metal: number;
  /** Times the colour: lighter or darker than the rest. */
  shade: number;
  /** How soon the air stops it, per second. 0 for what is heavy and bounces. */
  drag: number;
}

/** The `metal` of a flat scrap, which shows the other shape of the chips' mesh. */
export const SCRAP = -1;

const F = {
  x: 0, y: 1, z: 2, vx: 3, vy: 4, vz: 5, ax: 6, ay: 7, az: 8, sx: 9, sy: 10, sz: 11, age: 12, life: 13, size: 14, flat: 15, drag: 16,
} as const;
const STRIDE = 17;
const GRAVITY = 14;
/** What is left of it for something the air holds up, and how it rocks on the way down. */
const SCRAP_GRAVITY = 6;
const ROCK = 9;

/** Small hard things that tumble, bounce, slide, lie flat and at last shrink away. */
export class Solids {
  readonly mesh: InstancedMesh;
  private readonly data: Float32Array;
  private readonly tint: InstancedBufferAttribute;
  private readonly matrix = new Matrix4();
  private readonly turn = new Quaternion();
  private readonly euler = new Euler();
  private readonly at = new Vector3();
  private readonly size = new Vector3();
  private readonly color = new Color();
  private readonly capacity: number;
  private readonly squash: number;
  private readonly rest: number;
  private count = 0;
  /** No more than this many at once. */
  limit: number;

  /** `rest` is the turn about x of a piece lying flat, `squash` the scale of its height. */
  constructor(geometry: BufferGeometry, material: ShaderMaterial, capacity: number, rest: number, squash: number) {
    this.capacity = capacity;
    this.limit = capacity;
    this.rest = rest;
    this.squash = squash;
    this.data = new Float32Array(capacity * STRIDE);
    this.tint = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    this.tint.setUsage(DynamicDrawUsage);
    geometry.setAttribute('aTint', this.tint);
    this.mesh = new InstancedMesh(geometry, material, capacity);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }

  spawn(p: Piece): void {
    if (this.count >= this.limit || this.count === this.capacity) return;
    const i = this.count++;
    const d = this.data;
    const o = i * STRIDE;
    d[o + F.x] = p.x; d[o + F.y] = p.y; d[o + F.z] = p.z;
    d[o + F.vx] = p.vx; d[o + F.vy] = p.vy; d[o + F.vz] = p.vz;
    d[o + F.ax] = p.vx; d[o + F.ay] = p.vz; d[o + F.az] = p.vy;
    d[o + F.sx] = p.vz * 3.5; d[o + F.sy] = p.vx * 2; d[o + F.sz] = -p.vx * 3.5;
    d[o + F.age] = 0; d[o + F.life] = p.life;
    d[o + F.size] = p.size; d[o + F.flat] = p.flat; d[o + F.drag] = p.drag;
    const c = this.color.set(p.color).multiplyScalar(p.shade);
    this.tint.setXYZW(i, c.r, c.g, c.b, p.metal);
    this.tint.needsUpdate = true;
    this.compose(i);
    this.mesh.count = this.count;
    this.mesh.visible = true;
  }

  update(dt: number): void {
    const d = this.data;
    const tints = this.tint.array;
    let kept = 0;
    for (let i = 0; i < this.count; i++) {
      const from = i * STRIDE;
      const age = d[from + F.age]! + dt;
      if (age >= d[from + F.life]!) continue;
      const slot = kept++;
      const o = slot * STRIDE;
      if (o !== from) {
        d.copyWithin(o, from, from + STRIDE);
        tints.copyWithin(slot * 4, i * 4, i * 4 + 4);
        this.tint.needsUpdate = true;
      }
      d[o + F.age] = age;
      if (d[o + F.drag]! > 0) {
        this.flutter(o, age, dt);
        this.compose(slot);
        continue;
      }
      d[o + F.vy]! -= GRAVITY * dt;
      d[o + F.x]! += d[o + F.vx]! * dt;
      d[o + F.y]! += d[o + F.vy]! * dt;
      d[o + F.z]! += d[o + F.vz]! * dt;
      const low = d[o + F.size]! * d[o + F.flat]!;
      const down = d[o + F.vy]!;
      if (d[o + F.y]! <= low && down <= 0) {
        d[o + F.y] = low;
        const hard = down < -1.2;
        d[o + F.vy] = hard ? -down * 0.38 : 0;
        const keep = hard ? 0.65 : Math.exp(-6 * dt);
        d[o + F.vx]! *= keep;
        d[o + F.vz]! *= keep;
        d[o + F.sx]! *= keep;
        d[o + F.sy]! *= keep;
        d[o + F.sz]! *= keep;
        if (!hard) {
          // Falls onto a flat side.
          d[o + F.ax] = damp(d[o + F.ax]!, this.rest + Math.round((d[o + F.ax]! - this.rest) / Math.PI) * Math.PI, 14, dt);
          d[o + F.az] = damp(d[o + F.az]!, Math.round(d[o + F.az]! / Math.PI) * Math.PI, 14, dt);
        }
      }
      d[o + F.ax]! += d[o + F.sx]! * dt;
      d[o + F.ay]! += d[o + F.sy]! * dt;
      d[o + F.az]! += d[o + F.sz]! * dt;
      this.compose(slot);
    }
    this.count = kept;
    this.mesh.count = kept;
    this.mesh.visible = kept > 0;
    if (kept > 0) this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Slows quickly, rocks its way down and lies flat where it lands. */
  private flutter(o: number, age: number, dt: number): void {
    const d = this.data;
    const low = d[o + F.size]! * d[o + F.flat]!;
    if (d[o + F.y]! <= low && d[o + F.vy]! <= 0) {
      d[o + F.y] = low;
      d[o + F.ax] = damp(d[o + F.ax]!, 0, 14, dt);
      d[o + F.az] = damp(d[o + F.az]!, 0, 14, dt);
      return;
    }
    const keep = Math.exp(-d[o + F.drag]! * dt);
    d[o + F.vx]! *= keep;
    d[o + F.vz]! *= keep;
    d[o + F.vy] = d[o + F.vy]! * keep - SCRAP_GRAVITY * dt;
    // Each from its own place in the swing, by where it began to turn.
    const swing = Math.sin(age * ROCK + d[o + F.sy]!);
    d[o + F.x]! += (d[o + F.vx]! + swing * 0.35) * dt;
    d[o + F.y] = Math.max(low, d[o + F.y]! + d[o + F.vy]! * dt);
    d[o + F.z]! += d[o + F.vz]! * dt;
    d[o + F.sx]! *= keep;
    d[o + F.sy] = d[o + F.sy]! * (1 - dt);
    d[o + F.ax] = damp(d[o + F.ax]!, swing * 0.7, 3, dt) + d[o + F.sx]! * dt;
    d[o + F.ay]! += d[o + F.sy]! * dt;
    d[o + F.az] = damp(d[o + F.az]!, Math.cos(age * ROCK * 0.8 + d[o + F.sy]!) * 0.8, 3, dt);
  }

  private compose(i: number): void {
    const d = this.data;
    const o = i * STRIDE;
    const size = d[o + F.size]! * Math.min(1, (d[o + F.life]! - d[o + F.age]!) * 4);
    this.at.set(d[o + F.x]!, d[o + F.y]!, d[o + F.z]!);
    this.size.set(size, size * this.squash, size);
    // Yaw last, so a piece lying flat stays flat however it is turned.
    this.turn.setFromEuler(this.euler.set(d[o + F.ax]!, d[o + F.ay]!, d[o + F.az]!, 'YXZ'));
    this.mesh.setMatrixAt(i, this.matrix.compose(this.at, this.turn, this.size));
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear(): void {
    this.count = 0;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }
}
