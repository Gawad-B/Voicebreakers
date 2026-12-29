import { DataTexture, LinearFilter, RepeatWrapping, RGBAFormat } from 'three';
import { seeded } from './geometry';

const SIZE = 256;

/** `cloudNoise` of sky.ts never gets this high, so where only more would show nothing has to be read. */
export const NOISE_BELOW = 0.85;

/** Tileable value noise: two independent fractal fields in red and green. */
export function createNoise(): DataTexture {
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let channel = 0; channel < 2; channel++) {
    const field = new Float32Array(SIZE * SIZE);
    const random = seeded(71 + channel);
    let amplitude = 0.5;
    for (let cells = 8; cells <= 64; cells *= 2, amplitude *= 0.5) {
      const grid = Float32Array.from({ length: cells * cells }, random);
      const at = (x: number, y: number): number => grid[(y % cells) * cells + (x % cells)]!;
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          const gx = (x / SIZE) * cells;
          const gy = (y / SIZE) * cells;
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
    for (let i = 0; i < field.length; i++) data[i * 4 + channel] = Math.min(255, Math.round((field[i]! / 0.9375) * 255));
  }
  const texture = new DataTexture(data, SIZE, SIZE, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  // No mipmaps: the sky wraps its angle, and a mip jump there would draw a seam.
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
