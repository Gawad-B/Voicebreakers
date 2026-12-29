/** The standing poses of Quill, Marlo and Nell, as shown: the idle pose, its movement and what `adjust` lays over it. */
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { B, fingerBone, SIDES } from '../../src/characters/bones';
import { PARAMS } from '../../src/characters/poseParams';
import { createPose } from '../../src/characters/solver';
import type { Solver } from '../../src/characters/solver';
import type { FighterStyle } from '../../src/characters/style';
import type { FighterId } from '../../src/core/types';
import { FIGHTING, fighterBody } from './fighterBody';

/** How near the middle of the trunk a hand may come. */
const TRUNK: Partial<Record<FighterId, number>> = { quill: 0.09, marlo: 0.17, nell: 0.085 };
const THREE = FIGHTING.filter(([id]) => id in TRUNK);
const SPINE = [B.hips, B.spine1, B.spine2, B.spine3, B.neck];

function posed(style: FighterStyle, design: (typeof FIGHTING)[number][2]) {
  const { solver } = fighterBody(style, design);
  const out = createPose();
  const p = new Float32Array(PARAMS);
  return (seconds: number): Solver => {
    p.set(style.idle!.pose);
    style.idle!.alive?.(seconds, p);
    style.adjust?.('idle', seconds, p);
    solver.solve(p, out);
    solver.fk(out);
    return solver;
  };
}

function fromTrunk(solver: Solver, point: Vector3): number {
  let least = Infinity;
  const along = new Vector3();
  const off = new Vector3();
  for (let i = 1; i < SPINE.length; i++) {
    const from = solver.pos[SPINE[i - 1]!]!;
    along.copy(solver.pos[SPINE[i]!]!).sub(from);
    const t = Math.min(1, Math.max(0, off.copy(point).sub(from).dot(along) / along.lengthSq()));
    least = Math.min(least, off.copy(from).addScaledVector(along, t).distanceTo(point));
  }
  return least;
}

describe.each(THREE)('%s standing', (id, style, design) => {
  it('stands unevenly, on one leg more than the other, with hands that do not mirror each other', () => {
    const { pos } = posed(style, design)(0);
    const over = (foot: number): number => Math.hypot(pos[B.hips]!.x - pos[foot]!.x, pos[B.hips]!.z - pos[foot]!.z);
    const [left, right] = [over(B.footL), over(B.footR)];
    expect(Math.max(left, right) / Math.min(left, right)).toBeGreaterThan(1.5);
    const pelvis = pos[B.thighL]!.y - pos[B.thighR]!.y;
    const shoulders = pos[B.upperArmL]!.y - pos[B.upperArmR]!.y;
    expect(Math.abs(pelvis)).toBeGreaterThan(0.008);
    expect(Math.abs(shoulders)).toBeGreaterThan(0.02);
    expect(pelvis * shoulders).toBeLessThan(0);
    expect(Math.sign(pelvis)).toBe(left < right ? 1 : -1);
    const mirrored = pos[B.handL]!.clone().setX(-pos[B.handL]!.x);
    expect(mirrored.distanceTo(pos[B.handR]!)).toBeGreaterThan(0.15);
  });

  it('keeps the feet where they are for 20 s of being alive', () => {
    const at = posed(style, design);
    const rest = [B.footL, B.footR].map((bone) => at(0).pos[bone]!.clone());
    const first = at(0).pos[B.hips]!.clone();
    let moved = 0;
    for (let frame = 0; frame <= 20 * 60; frame++) {
      const solver = at(frame / 60);
      expect(solver.pos[B.footL]!.distanceTo(rest[0]!)).toBeLessThan(0.003);
      expect(solver.pos[B.footR]!.distanceTo(rest[1]!)).toBeLessThan(0.003);
      moved = Math.max(moved, solver.pos[B.hips]!.distanceTo(first));
    }
    expect(moved).toBeGreaterThan(0.01);
    expect(moved).toBeLessThan(0.08);
  });

  it('holds its hands above the floor and out of the trunk', () => {
    const at = posed(style, design);
    for (let frame = 0; frame <= 20 * 60; frame += 6) {
      const solver = at(frame / 60);
      for (const side of SIDES) {
        for (const bone of [side === 'L' ? B.handL : B.handR, fingerBone(side, 1, 2), fingerBone(side, 2, 2), fingerBone(side, 4, 2)]) {
          expect(solver.pos[bone]!.y, `${side} hand`).toBeGreaterThan(0.2);
          expect(fromTrunk(solver, solver.pos[bone]!), `${side} hand bone ${bone} at ${frame / 60}`).toBeGreaterThan(TRUNK[id]!);
        }
      }
    }
  });
});

describe('what Nell and Marlo do of their own', () => {
  const found = (id: FighterId) => FIGHTING.find((f) => f[0] === id)!;

  it('holds the two puppets at different heights, clear of her head and trunk', () => {
    const [, style, design] = found('nell');
    const at = posed(style, design);
    const card = new Vector3();
    expect(at(0).pos[B.handL]!.y - at(0).pos[B.handR]!.y).toBeGreaterThan(0.25);
    for (let frame = 0; frame <= 20 * 60; frame += 6) {
      const solver = at(frame / 60);
      for (const hand of [B.handL, B.handR]) {
        // Each stands upright above its fist, its animal from 0.23 m up.
        for (let up = 0.23; up <= 0.46; up += 0.05) {
          card.copy(solver.pos[hand]!).y += up;
          expect(fromTrunk(solver, card), `puppet at ${frame / 60}`).toBeGreaterThan(0.09);
        }
      }
    }
  });

  it('lets the heron bow before the dog answers', () => {
    const [, style] = found('nell');
    const p = new Float32Array(PARAMS);
    const low = (hand: number): number => {
      let at = 0;
      let least = Infinity;
      for (let t = 0.8; t < 2.6; t += 1 / 60) {
        p.set(style.idle!.pose);
        style.idle!.alive!(t, p);
        const off = p[hand]! - style.idle!.pose[hand]!;
        if (off < least) [at, least] = [t, off];
      }
      return at;
    };
    expect(low(19) - low(13)).toBeGreaterThan(0.5);
  });
});
