import { Color, Texture, type Mesh, type ShaderMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import type { ArenaMood } from '../../src/core/contracts';
import { BACKCLOTHS, createBackcloth } from '../../src/render/arena/backcloth';
import { BANDS, STONE_TILE } from '../../src/render/arena/layout';
import { createMidnight } from '../../src/render/arena/midnight';
import { createMoods, MOODS } from '../../src/render/arena/moods';
import { createReveal } from '../../src/render/arena/reveal';
import type { Surfaces } from '../../src/render/arena/surfaces';
import { createWater, puddleMap, RIPPLES, waterAt } from '../../src/render/arena/water';
import { SUN_LIGHT } from '../../src/render/sun';

/** A stage that only records what it was asked, and what was shown when it was asked. */
function recorder() {
  const calls: string[] = [];
  let shown = '';
  const moods = createMoods(
    {
      captureSurroundings: (mood: ArenaMood) => calls.push(`capture ${mood} showing ${shown}`),
      setSurroundings: (mood: ArenaMood) => calls.push(`set ${mood}`),
    },
    (mood, blend) => {
      shown = `${mood} ${blend}`;
    },
  );
  return { moods, calls, shown: () => shown };
}

describe('arena moods', () => {
  it('photographs every mood fully on and puts back what was on', () => {
    const { moods, calls, shown } = recorder();
    moods.set('midnight', 0.2);
    calls.length = 0;
    moods.photograph();
    expect(calls).toEqual(['capture dusk showing dusk 0', ...MOODS.slice(1).map((m) => `capture ${m} showing ${m} 1`)]);
    expect(shown()).toBe('midnight 0.2');
  });

  it('hands over the surroundings once per change, when the circle has passed the fighters', () => {
    const { moods, calls } = recorder();
    for (const blend of [0, 0.1, 0.3]) moods.set('boiler', blend);
    expect(calls).toEqual(['set dusk']);
    for (const blend of [0.31, 0.7, 1, 0.5]) moods.set('boiler', blend);
    expect(calls).toEqual(['set dusk', 'set boiler']);
    for (const blend of [0.2, 0]) moods.set('boiler', blend);
    moods.set('dusk', 0);
    expect(calls).toEqual(['set dusk', 'set boiler', 'set dusk']);
  });
});

describe('the painted world', () => {
  const build = () => {
    const pictures = Object.fromEntries(['stone', 'bumps', 'marble', 'brass'].map((name) => [name, new Texture()]));
    const surfaces = { ...pictures, means: {} } as unknown as Surfaces;
    const reveal = createReveal(-1, { value: 1 }, { value: 0 }, { value: new Color() });
    return createBackcloth(reveal, { surfaces, water: createWater(), time: { value: 0 } }, new Texture());
  };

  it('has a look for every mood that has no world of its own, and every mood its light', () => {
    expect([...MOODS].sort()).toEqual(['dusk', 'midnight', 'boiler', ...Object.keys(BACKCLOTHS)].sort());
    expect(Object.keys(SUN_LIGHT).sort()).toEqual([...MOODS].sort());
    for (const mood of ['dusk', 'midnight', 'boiler'] as const) expect(SUN_LIGHT[mood].sky).toBe(1.1);
  });

  it('is one sky, one floor and one wall, repainted through uniforms alone', () => {
    const { group, set } = build();
    const materials = group.children.map((o) => (o as Mesh).material as ShaderMaterial);
    expect(materials).toHaveLength(3);
    const [sky, floor] = materials;
    set('orchard');
    const before = materials.map((m) => [m.vertexShader, m.fragmentShader, m.version]);
    expect(floor!.uniforms['uKind']!.value).toBe(BACKCLOTHS.orchard.kind);
    set('storm');
    expect(materials.map((m) => [m.vertexShader, m.fragmentShader, m.version])).toEqual(before);
    expect(floor!.uniforms['uKind']!.value).toBe(BACKCLOTHS.storm.kind);
    expect(floor!.uniforms['uMirrorAmount']!.value).toBe(BACKCLOTHS.storm.mirror);
    expect((sky!.uniforms['uTop']!.value as Color).getHex()).toBe(BACKCLOTHS.storm.top);
  });
});

describe('midnight', () => {
  it('has both pendulums hang straight at the clock\'s zero, where the photographs are taken, and swing apart later', () => {
    const pictures = Object.fromEntries(['stone', 'bumps', 'marble', 'brass'].map((name) => [name, new Texture()]));
    const surfaces = { ...pictures, means: {} } as unknown as Surfaces;
    const reveal = createReveal(-1, { value: 1 }, { value: 0 }, { value: new Color() });
    const { group, update } = createMidnight(reveal, { surfaces, water: createWater(), time: { value: 0 } }, new Texture());
    const pendulums = group.children.filter((o) => o.position.y > 80);
    expect(pendulums).toHaveLength(2);
    update?.(5);
    const [one, other] = pendulums.map((o) => o.rotation.z);
    expect(Math.abs(Math.abs(one!) - Math.abs(other!))).toBeGreaterThan(0.05);
    update?.(0);
    for (const pendulum of pendulums) expect(pendulum.rotation.z).toBeCloseTo(0);
  });
});

describe('arena floor', () => {
  it('repeats the stone a whole number of times in every band, close to its real width', () => {
    for (const { inner, width, repeats } of BANDS) {
      expect(Number.isInteger(repeats)).toBe(true);
      expect((Math.PI * 2 * (inner + width / 2)) / repeats / STONE_TILE).toBeCloseTo(1, 1);
    }
  });

  it('has water on about a quarter of the court', () => {
    const map = puddleMap();
    let wet = 0;
    let all = 0;
    for (let x = -17; x <= 17; x += 0.25) {
      for (let z = -17; z <= 17; z += 0.25) {
        if (Math.hypot(x, z) > 17) continue;
        all++;
        if (waterAt(map, x, z) > 0.5) wet++;
      }
    }
    expect(wet / all).toBeGreaterThan(0.18);
    expect(wet / all).toBeLessThan(0.3);
  });

  it('runs at most six rings, a new one taking the oldest one\'s place, until they die', () => {
    const water = createWater();
    const rings = water.uniforms.uRipples.value;
    for (let i = 0; i <= RIPPLES; i++) {
      water.ripple(i, 0, 1);
      water.update(0.05);
    }
    expect(rings.map((ring) => ring.x)).toEqual([6, 1, 2, 3, 4, 5]);
    expect(water.uniforms.uRippling.value).toBe(1);
    water.update(2);
    expect(rings.every((ring) => ring.w === 0)).toBe(true);
    expect(water.uniforms.uRippling.value).toBe(0);
  });
});
