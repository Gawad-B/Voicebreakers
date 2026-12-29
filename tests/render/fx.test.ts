import { InstancedMesh, Matrix4, Scene, Vector3, type BufferGeometry, type InstancedBufferGeometry, type Mesh } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FxKind } from '../../src/core/contracts';
import { createFx } from '../../src/render/fx';
import { RESERVED } from '../../src/render/fx/particles';
import { FX_COLOR } from '../../src/render/fx/recipes';
import { FLASH } from '../../src/render/shared';

const KINDS = Object.keys(FX_COLOR) as FxKind[];
const DT = 1 / 60;

function rig() {
  const scene = new Scene();
  const fx = createFx(scene);
  const [particles, gears, chips] = scene.children as [Mesh<InstancedBufferGeometry>, InstancedMesh, InstancedMesh];
  const run = (seconds: number): void => {
    for (let i = 0; i < Math.round(seconds / DT); i++) fx.update(DT);
  };
  return { fx, scene, particles, gears, chips, run };
}

const at = new Vector3(0, 1.2, 0);
const light = (): number => FLASH.uFlashColor.value.r + FLASH.uFlashColor.value.g + FLASH.uFlashColor.value.b;

/** How many particles one burst leaves, delayed ones included, counted when all have set off. */
function thrown(kind: FxKind, few: boolean): { flat: number; gears: number; chips: number } {
  const { fx, particles, gears, chips } = rig();
  fx.setAmount(few ? 'few' : 'many');
  let flat = 0;
  fx.burst(kind, at);
  for (let i = 0; i < 12; i++) {
    fx.update(DT);
    flat = Math.max(flat, particles.geometry.instanceCount);
  }
  return { flat, gears: gears.count, chips: chips.count };
}

/** The lowest corner of any piece. */
function lowest(mesh: InstancedMesh): number {
  const corners = mesh.geometry.getAttribute('position');
  const matrix = new Matrix4();
  const corner = new Vector3();
  const centre = new Vector3();
  let low = Infinity;
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    centre.setFromMatrixPosition(matrix);
    let top = -Infinity;
    for (let k = 0; k < corners.count; k++) top = Math.max(top, corner.fromBufferAttribute(corners, k).applyMatrix4(matrix).y);
    low = Math.min(low, centre.y, top);
  }
  return low;
}

afterEach(() => FLASH.uFlashColor.value.setRGB(0, 0, 0));

describe('effects', () => {
  it.each(KINDS)('%s draws something, then nothing', (kind) => {
    const { fx, scene, run } = rig();
    fx.burst(kind, at);
    run(DT * 2);
    expect(scene.children.some((mesh) => mesh.visible)).toBe(true);
    run(2.5);
    expect(scene.children.every((mesh) => !mesh.visible)).toBe(true);
  });

  it('keeps blows, dust and steam short', () => {
    const limits: [FxKind, number][] = [['impactLight', 0.25], ['guard', 0.25], ['impactHeavy', 0.4], ['dust', 0.9], ['steam', 0.9]];
    for (const [kind, seconds] of limits) {
      const { fx, particles, run } = rig();
      for (let i = 0; i < 20; i++) fx.burst(kind, at);
      run(seconds + DT);
      expect(particles.visible, kind).toBe(false);
    }
  });

  it('allocates nothing for a burst and never overflows', () => {
    const { fx, scene, particles, gears, chips, run } = rig();
    const meshes = [...scene.children] as Mesh<BufferGeometry>[];
    const arrays = (): unknown[] => meshes.flatMap((mesh) => [mesh.geometry, ...Object.values(mesh.geometry.attributes).map((a) => a.array)]);
    const before = arrays();
    const room = particles.geometry.getAttribute('iPlace').count;
    for (let i = 0; i < 60; i++) for (const kind of KINDS) fx.burst(kind, at, { dir: new Vector3(1, 0.2, 0), scale: 2 });
    run(DT);
    expect(particles.geometry.instanceCount).toBeLessThanOrEqual(room);
    expect(gears.count).toBeLessThanOrEqual(gears.instanceMatrix.count);
    expect(chips.count).toBe(chips.instanceMatrix.count);
    run(0.5);
    expect(scene.children).toEqual(meshes);
    const after = arrays();
    expect(after).toHaveLength(before.length);
    after.forEach((item, i) => expect(item).toBe(before[i]));
  });

  it('keeps room for the flash of a blow when the buffer is full', () => {
    const { fx, particles, run } = rig();
    for (let i = 0; i < 100; i++) fx.burst('ember', at);
    run(0.2);
    const full = particles.geometry.instanceCount;
    expect(full).toBe(particles.geometry.getAttribute('iPlace').count - RESERVED);
    fx.burst('impactLight', at);
    fx.update(DT);
    expect(particles.geometry.instanceCount).toBeGreaterThan(full);
  });

  it.each(KINDS)('%s throws about half as much when few, and nothing is missing', (kind) => {
    const many = thrown(kind, false);
    const few = thrown(kind, true);
    for (const part of ['flat', 'gears', 'chips'] as const) {
      expect(few[part] > 0).toBe(many[part] > 0);
      expect(few[part]).toBeLessThanOrEqual(many[part]);
    }
    const sum = (n: ReturnType<typeof thrown>): number => n.flat + n.gears + n.chips;
    // Single shapes such as the flash and its ring stay, so small kinds lose less than half.
    if (sum(many) >= 10) expect(sum(few)).toBeLessThanOrEqual(sum(many) * 0.7);
  });

  it('never has more than six gears or chips when few', () => {
    const { fx, gears, chips } = rig();
    fx.setAmount('few');
    for (let i = 0; i < 5; i++) {
      fx.burst('gears', at);
      fx.burst('chips', at);
    }
    fx.update(DT);
    expect(gears.count).toBe(6);
    expect(chips.count).toBe(6);
  });

  it('keeps chips, gears and sparks above the floor until they are gone', () => {
    const { fx, particles, gears, chips } = rig();
    const low = new Vector3(0, 0.05, 0);
    fx.burst('chips', low, { dir: new Vector3(0, -1, 0) });
    fx.burst('gears', low);
    fx.burst('spark', low, { dir: new Vector3(0, -1, 0) });
    const place = particles.geometry.getAttribute('iPlace');
    const form = particles.geometry.getAttribute('iForm');
    for (let i = 0; i < 150; i++) {
      fx.update(DT);
      expect(lowest(chips)).toBeGreaterThan(0);
      expect(lowest(gears)).toBeGreaterThan(0);
      for (let k = 0; k < particles.geometry.instanceCount; k++) {
        // The star and the shapes around the point of contact are not thrown.
        if (form.getW(k) !== 0) expect(place.getY(k)).toBeGreaterThan(0);
      }
    }
  });
});

describe('a firework', () => {
  /** Where the points of one burst are after `seconds`, and how many there still are. */
  function points(scale: number, seconds: number, chance: number): { out: number[]; y: number[] } {
    const roll = vi.spyOn(Math, 'random').mockReturnValue(chance);
    const { fx, particles, run } = rig();
    fx.burst('firework', at, { scale });
    roll.mockRestore();
    run(seconds);
    const place = particles.geometry.getAttribute('iPlace');
    const form = particles.geometry.getAttribute('iForm');
    const out: number[] = [];
    const y: number[] = [];
    for (let i = 0; i < particles.geometry.instanceCount; i++) {
      // The streaks: the flash is not one.
      if (form.getW(i) !== 2) continue;
      out.push(Math.hypot(place.getX(i) - at.x, place.getZ(i) - at.z));
      y.push(place.getY(i) - at.y);
    }
    return { out, y };
  }

  it.each([0, 0.999999])('has thirty to fifty points in a ball 3 m wide, and none over 8 m (chance %f)', (chance) => {
    const one = points(1, 0.6, chance);
    expect(one.out.length).toBeGreaterThanOrEqual(30);
    expect(one.out.length).toBeLessThanOrEqual(50);
    expect(Math.max(...one.out)).toBeGreaterThan(1.2);
    expect(Math.max(...one.out)).toBeLessThan(1.6);
    expect(Math.max(...points(9, 0.6, chance).out)).toBeLessThanOrEqual(4);
  });

  it('hangs, sinks and is gone within two seconds, whatever the chance', () => {
    for (const chance of [0, 0.999999]) {
      const early = points(1, 0.4, chance);
      const late = points(1, 0.8, chance);
      const mean = (all: number[]): number => all.reduce((a, b) => a + b, 0) / all.length;
      expect(mean(late.y)).toBeLessThan(mean(early.y));
      expect(points(1, 1.8, chance).out).toHaveLength(0);
    }
  });

  it('leaves a heavy blow its sparks with eight of them about, many or few', () => {
    for (const amount of ['many', 'few'] as const) {
      const { fx, particles, run } = rig();
      fx.setAmount(amount);
      for (let i = 0; i < 8; i++) fx.burst('firework', at, { scale: 2 });
      run(DT);
      const before = particles.geometry.instanceCount;
      fx.burst('impactHeavy', at);
      run(DT);
      const alone = rig();
      alone.fx.setAmount(amount);
      alone.fx.burst('impactHeavy', at);
      alone.run(DT);
      expect(particles.geometry.instanceCount - before).toBe(alone.particles.geometry.instanceCount);
    }
  });
});

describe('the light of a blow', () => {
  it('is set by kind and scale and fades to black', () => {
    const { fx, run } = rig();
    fx.burst('impactLight', at);
    const soft = light();
    fx.clear();
    fx.burst('impactHeavy', at, { color: FX_COLOR.impactLight });
    expect(soft).toBeGreaterThan(0);
    expect(light()).toBeCloseTo(soft * 2.5, 5);
    expect(FLASH.uFlashPlace.value).toEqual(at);
    run(DT * 2);
    expect(light()).toBeLessThan(soft * 2.5);
    run(0.25);
    expect(light()).toBe(0);
  });

  it('is black after clear', () => {
    const { fx } = rig();
    fx.burst('blast', at);
    fx.clear();
    expect(light()).toBe(0);
    fx.update(DT);
    expect(light()).toBe(0);
  });

  it('is not replaced by a weaker one', () => {
    const { fx, run } = rig();
    fx.burst('blast', at);
    const strong = light();
    fx.burst('impactLight', new Vector3(3, 1, 0));
    expect(light()).toBe(strong);
    expect(FLASH.uFlashPlace.value.x).toBe(0);
    run(0.2);
    fx.burst('impactLight', new Vector3(3, 1, 0));
    expect(FLASH.uFlashPlace.value.x).toBe(3);
  });

  it('does not come with dust, steam, water or stone', () => {
    const { fx } = rig();
    for (const kind of ['dust', 'steam', 'splash', 'chips', 'ember'] as const) fx.burst(kind, at);
    expect(light()).toBe(0);
  });
});

describe('scraps', () => {
  /** What each piece of the chips' mesh is: flat scraps carry a metal below nothing. */
  const tints = (chips: InstancedMesh): number[][] => {
    const tint = chips.geometry.getAttribute('aTint');
    return Array.from({ length: chips.count }, (_, i) => [tint.getX(i), tint.getY(i), tint.getZ(i), tint.getW(i)]);
  };
  const places = (chips: InstancedMesh): Vector3[] => {
    const matrix = new Matrix4();
    return Array.from({ length: chips.count }, (_, i) => {
      chips.getMatrixAt(i, matrix);
      return new Vector3().setFromMatrixPosition(matrix);
    });
  };

  it('are a handful of flat pieces in the chips mesh, no new draw, each a shade of the one colour', () => {
    const { fx, scene, chips } = rig();
    const meshes = scene.children.length;
    fx.burst('scraps', at, { color: 0xc08040 });
    expect(scene.children).toHaveLength(meshes);
    expect(chips.count).toBeGreaterThanOrEqual(6);
    const all = tints(chips);
    expect(all.every(([, , , metal]) => metal === -1)).toBe(true);
    expect(new Set(all.map(([r]) => r)).size).toBeGreaterThan(3);
    // Red stays the most and blue the least: lighter or darker, not another colour.
    expect(all.every(([r, g, b]) => r! > g! && g! > b!)).toBe(true);
    expect(chips.geometry.getAttribute('aPart').count).toBe(chips.geometry.getAttribute('position').count);
  });

  /** No scrap thrown from `at` is above this 1.2 seconds later. */
  const HIGHEST = 1;

  it('are leaf green without a colour, fly out, then flutter to the floor over about a second and stay above it', () => {
    const { fx, chips, run } = rig();
    fx.burst('scraps', at);
    expect(tints(chips).every(([r, g, b]) => g! > r! && g! > b!)).toBe(true);
    const start = places(chips);
    run(0.3);
    const early = places(chips);
    run(0.3);
    const later = places(chips);
    const moved = (a: Vector3[], b: Vector3[]): number => a.reduce((sum, p, i) => sum + Math.hypot(p.x - b[i]!.x, p.z - b[i]!.z), 0) / a.length;
    expect(moved(start, early)).toBeGreaterThan(moved(early, later) * 1.5);
    run(0.6);
    const heights = places(chips).map((p) => p.y);
    expect(Math.min(...heights)).toBeGreaterThan(0);
    expect(Math.max(...heights)).toBeLessThan(HIGHEST);
    run(1);
    expect(chips.visible).toBe(false);
  });

  it('are nearly down after 1.2 seconds even when thrown as high and held up as long as can be', () => {
    const chance = vi.spyOn(Math, 'random').mockReturnValue(0.999999);
    const { fx, chips, run } = rig();
    fx.burst('scraps', at);
    chance.mockRestore();
    run(1.2);
    const [highest] = places(chips);
    expect(highest!.y).toBeGreaterThan(0.7);
    expect(highest!.y).toBeLessThan(HIGHEST);
  });

  it('are about a hand across, and stone and gears keep their own shape and weight beside them', () => {
    const { fx, chips, run } = rig();
    fx.burst('scraps', at);
    const matrix = new Matrix4();
    chips.getMatrixAt(0, matrix);
    const size = new Vector3().setFromMatrixScale(matrix).x;
    expect(size * 1.24).toBeGreaterThan(0.07);
    expect(size * 1.24).toBeLessThan(0.14);
    fx.clear();
    fx.burst('chips', at);
    expect(tints(chips).every(([, , , metal]) => metal === 0)).toBe(true);
    run(1.4);
    expect(places(chips).every((p) => p.y < 0.2)).toBe(true);
  });
});
