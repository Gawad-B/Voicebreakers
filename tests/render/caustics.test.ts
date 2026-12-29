import { describe, expect, it } from 'vitest';
import { causticPicture, CAUSTIC_SIZE, DARKER_MEAN, driftCaustics, THROWN_FROM } from '../../src/render/arena/caustics';
import { SUN_DIR } from '../../src/render/sun';
import { Vector4 } from 'three';

const picture = causticPicture();
const at = (x: number, y: number): number => picture[((y + CAUSTIC_SIZE) % CAUSTIC_SIZE) * CAUSTIC_SIZE + ((x + CAUSTIC_SIZE) % CAUSTIC_SIZE)]!;

describe('caustic picture', () => {
  it('averages a quarter of full, which stands for the sun as it is without water', () => {
    const mean = picture.reduce((sum, v) => sum + v, 0) / picture.length / 255;
    expect(mean).toBeCloseTo(0.25, 2);
  });

  it('has thin bright lines and large dark cells between them', () => {
    const share = (test: (v: number) => boolean): number => picture.filter(test).length / picture.length;
    expect(share((v) => v > 128)).toBeGreaterThan(0.03);
    expect(share((v) => v > 128)).toBeLessThan(0.2);
    expect(share((v) => v < 48)).toBeGreaterThan(0.5);
  });

  it('repeats without a seam: across the edge it changes no faster than inside', () => {
    let seam = 0;
    let inside = 0;
    for (let i = 0; i < CAUSTIC_SIZE; i++) {
      seam += Math.abs(at(CAUSTIC_SIZE - 1, i) - at(0, i)) + Math.abs(at(i, CAUSTIC_SIZE - 1) - at(i, 0));
      inside += Math.abs(at(99, i) - at(100, i)) + Math.abs(at(i, 99) - at(i, 100));
    }
    expect(seam).toBeLessThan(inside * 1.6);
  });

  it('is the same every time', () => {
    expect(causticPicture()).toEqual(picture);
  });

  it('gives the darker of two layers the mean the shader divides by', () => {
    let sum = 0;
    for (let y = 0; y < CAUSTIC_SIZE; y++) {
      for (let x = 0; x < CAUSTIC_SIZE; x++) sum += Math.min(at(x, y), at(x * 5 + y * 2 + 33, y * 3 - x + 71));
    }
    expect(sum / picture.length / (255 / 4)).toBeCloseTo(DARKER_MEAN, 1);
  });

  it('keeps its drift within one repeat', () => {
    const drift = new Vector4();
    driftCaustics(drift, 3600);
    for (const v of [drift.x, drift.y, drift.z, drift.w]) expect(Math.abs(v)).toBeLessThan(1);
  });
});

describe('light thrown up by the water', () => {
  it('comes from where the sun is, mirrored in the water', () => {
    // A place a metre up is lit from the spot on the water where the sun's ray, turned upward, reaches it.
    const place = { x: -3, y: 1, z: 4 };
    const water = { x: place.x + (SUN_DIR.x * place.y) / SUN_DIR.y, z: place.z + (SUN_DIR.z * place.y) / SUN_DIR.y };
    const way = { x: water.x - place.x, y: -place.y, z: water.z - place.z };
    const length = Math.hypot(way.x, way.y, way.z);
    expect(way.x / length).toBeCloseTo(THROWN_FROM.x, 2);
    expect(way.y / length).toBeCloseTo(THROWN_FROM.y, 2);
    expect(way.z / length).toBeCloseTo(THROWN_FROM.z, 2);
    // The ray that goes on from the water to the place is the sun's with its fall turned into a rise.
    const onward = { x: -way.x / length, y: -way.y / length, z: -way.z / length };
    expect(onward.y).toBeCloseTo(SUN_DIR.y, 2);
    expect(onward.x).toBeCloseTo(-SUN_DIR.x, 2);
  });

  it('lights the wall that looks toward the sun, across the court from it, and nothing that looks up', () => {
    const facing = (x: number, y: number, z: number): number => x * THROWN_FROM.x + y * THROWN_FROM.y + z * THROWN_FROM.z;
    const level = Math.hypot(SUN_DIR.x, SUN_DIR.z);
    // The inner face of the wall on the far side from the sun looks back toward it.
    expect(facing(SUN_DIR.x / level, 0, SUN_DIR.z / level)).toBeGreaterThan(0.5);
    expect(facing(-SUN_DIR.x / level, 0, -SUN_DIR.z / level)).toBeLessThan(0);
    expect(facing(0, 1, 0)).toBeLessThan(0);
  });
});
