import { Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { Trail } from '../../src/render/fx/trail';

const RATES = [30, 60, 120];

function rig() {
  const trail = new Trail();
  const blade = new Object3D();
  const tip = new Object3D();
  const base = new Object3D();
  tip.position.set(0, 1, 0);
  base.position.set(0, 0.35, 0);
  blade.add(tip, base);

  /** Moves the blade sideways for some frames, the trail switched on or off. */
  function run(frames: number, dt: number, speed: number, on = true): void {
    for (let i = 0; i < frames; i++) {
      blade.position.x += speed * dt;
      trail.set(tip, base, on, 0xffffff);
      trail.update(dt);
    }
  }
  return { trail, run };
}

/** Ribbon widths from the newest end to the tail. */
function widths(trail: Trail): number[] {
  const { geometry } = trail.mesh;
  const position = geometry.getAttribute('position');
  const points = geometry.drawRange.count / 6 + 1;
  return Array.from({ length: points }, (_, p) =>
    Math.hypot(
      position.getX(p * 2) - position.getX(p * 2 + 1),
      position.getY(p * 2) - position.getY(p * 2 + 1),
      position.getZ(p * 2) - position.getZ(p * 2 + 1),
    ),
  );
}

describe.each(RATES)('swing trail at %i frames a second', (rate) => {
  const dt = 1 / rate;
  const frames = Math.ceil(0.2 * rate);

  it.each([0, 3.9])('shows nothing for a tip at %f m/s', (speed) => {
    const { trail, run } = rig();
    run(frames, dt, speed);
    expect(trail.mesh.visible).toBe(false);
  });

  it('shows a full ribbon behind a fast sweep, closed at the tail', () => {
    const { trail, run } = rig();
    run(frames, dt, 20);
    expect(trail.mesh.visible).toBe(true);
    const all = widths(trail);
    expect(all[0]).toBeCloseTo(0.65, 3);
    expect(all.at(-1)).toBeCloseTo(0, 3);
  });

  it('leaves no width at a blade that has stopped', () => {
    const { trail, run } = rig();
    run(frames, dt, 20);
    run(2, dt, 0);
    expect(widths(trail)[0]).toBeCloseTo(0, 5);
    run(frames, dt, 0);
    expect(trail.mesh.visible).toBe(false);
  });

  it('is gone within 0.07 s of being switched off', () => {
    const { trail, run } = rig();
    run(frames, dt, 20);
    run(Math.floor(0.07 / dt + 1e-9), dt, 20, false);
    expect(trail.mesh.visible).toBe(false);
  });
});

describe('swing trail', () => {
  it('closes from the newest end while switched off', () => {
    const { trail, run } = rig();
    run(30, 1 / 120, 20);
    run(4, 1 / 120, 20, false);
    expect(trail.mesh.visible).toBe(true);
    const all = widths(trail);
    expect(all[0]).toBeCloseTo(0, 5);
    expect(Math.max(...all)).toBeGreaterThan(0.1);
  });

  it('is hidden at once by clear()', () => {
    const { trail, run } = rig();
    run(12, 1 / 60, 20);
    trail.clear();
    expect(trail.mesh.visible).toBe(false);
    run(1, 1 / 60, 20, false);
    expect(trail.mesh.visible).toBe(false);
  });

  it('changes nothing on a frame with no time in it', () => {
    const { trail, run } = rig();
    run(12, 1 / 60, 20);
    const before = widths(trail);
    run(3, 0, 20);
    expect(trail.mesh.visible).toBe(true);
    expect(widths(trail)).toEqual(before);
    expect(before.every(Number.isFinite)).toBe(true);
  });
});
