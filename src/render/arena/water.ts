import { DataTexture, LinearFilter, RedFormat, Vector4, type IUniform } from 'three';
import { seeded } from './geometry';

const SIZE = 256;
/** The map covers a square this wide around the middle of the court. */
export const PUDDLE_SPAN = 36;
/** Share of the court that stands under water. */
const SHARE = 0.25;
/** Values of the map between which the water's edge lies. The shader uses the same two. */
export const WATER_FROM = 0.47;
export const WATER_TO = 0.56;

export const RIPPLES = 6;
const RIPPLE_SECONDS = 1.2;

/** Slow value noise over the court. */
function noiseField(seed: number): Float32Array {
  const field = new Float32Array(SIZE * SIZE);
  const random = seeded(seed);
  let amplitude = 1;
  for (let cells = 9; cells <= 36; cells *= 2, amplitude *= 0.38) {
    const grid = Float32Array.from({ length: (cells + 1) * (cells + 1) }, random);
    const at = (x: number, y: number): number => grid[y * (cells + 1) + x]!;
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const gx = ((x + 0.5) / SIZE) * cells;
        const gy = ((y + 0.5) / SIZE) * cells;
        const ix = Math.floor(gx);
        const iy = Math.floor(gy);
        const tx = (gx - ix) ** 2 * (3 - 2 * (gx - ix));
        const ty = (gy - iy) ** 2 * (3 - 2 * (gy - iy));
        const low = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * tx;
        const high = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * tx;
        field[y * SIZE + x]! += (low + (high - low) * ty) * amplitude;
      }
    }
  }
  return field;
}

/** Where the water stands, 0 to 255. Halfway up is the water's edge, so that `share` of the court lies above it. */
export function puddleMap(seed = 19, share = SHARE): Uint8Array {
  const field = noiseField(seed);
  const middle = (i: number): number => ((i + 0.5) / SIZE - 0.5) * PUDDLE_SPAN;
  const onCourt: number[] = [];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) if (Math.hypot(middle(x), middle(y)) < 17) onCourt.push(field[y * SIZE + x]!);
  }
  onCourt.sort((a, b) => a - b);
  const line = onCourt[Math.floor(onCourt.length * (1 - share))]!;
  const gain = 0.5 / (onCourt[onCourt.length - 1]! - line);
  return Uint8Array.from(field, (v) => Math.round(Math.min(1, Math.max(0, 0.5 + (v - line) * gain)) * 255));
}

const smooth = (from: number, to: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** 0 dry to 1 standing water, read the way the shader reads the map. */
export function waterAt(map: Uint8Array, x: number, z: number): number {
  const u = Math.min(SIZE - 1, Math.max(0, (x / PUDDLE_SPAN + 0.5) * SIZE - 0.5));
  const v = Math.min(SIZE - 1, Math.max(0, (z / PUDDLE_SPAN + 0.5) * SIZE - 0.5));
  const ix = Math.min(SIZE - 2, Math.floor(u));
  const iy = Math.min(SIZE - 2, Math.floor(v));
  const tx = u - ix;
  const ty = v - iy;
  const at = iy * SIZE + ix;
  const low = map[at]! + (map[at + 1]! - map[at]!) * tx;
  const high = map[at + SIZE]! + (map[at + SIZE + 1]! - map[at + SIZE]!) * tx;
  return smooth(WATER_FROM, WATER_TO, (low + (high - low) * ty) / 255);
}

export interface Water {
  wetness(x: number, z: number): number;
  ripple(x: number, z: number, strength: number): void;
  update(dt: number): void;
  uniforms: {
    uPuddle: IUniform<DataTexture>;
    /** x, z, age in seconds, strength. */
    uRipples: IUniform<Vector4[]>;
    /** 0 while no ring runs, so the floor can skip them all. */
    uRippling: IUniform<number>;
  };
}

export function createWater(seed?: number, share?: number): Water {
  const map = puddleMap(seed, share);
  const texture = new DataTexture(map, SIZE, SIZE, RedFormat);
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  const rings = Array.from({ length: RIPPLES }, () => new Vector4());
  const uniforms = { uPuddle: { value: texture }, uRipples: { value: rings }, uRippling: { value: 0 } };
  let next = 0;
  return {
    uniforms,
    wetness: (x, z) => waterAt(map, x, z),
    ripple(x, z, strength) {
      rings[next]!.set(x, z, 0, Math.min(1, Math.max(0, strength)));
      next = (next + 1) % RIPPLES;
      uniforms.uRippling.value = 1;
    },
    update(dt) {
      if (uniforms.uRippling.value === 0) return;
      let running = 0;
      for (let i = 0; i < RIPPLES; i++) {
        const ring = rings[i]!;
        if (ring.w === 0) continue;
        ring.z += dt;
        if (ring.z >= RIPPLE_SECONDS) ring.w = 0;
        else running = 1;
      }
      uniforms.uRippling.value = running;
    },
  };
}
