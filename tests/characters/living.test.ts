/** The standing poses of the first three: uneven, on their feet, nothing through the floor or the trunk, and the base under them. */
import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { BodyPoser } from '../../src/characters/bodyPose';
import { B, fingerBone, SIDES } from '../../src/characters/bones';
import { LAYOUT, makePose, PARAMS } from '../../src/characters/poseParams';
import { createPose } from '../../src/characters/solver';
import type { PoseBuffer, Solver } from '../../src/characters/solver';
import type { FighterStyle, Idle } from '../../src/characters/style';
import type { FighterId } from '../../src/core/types';
import { FIGHTING, fighterBody } from './fighterBody';

/** How thick each one's trunk is about the spine, as far as a hand or a weapon has to stay from its middle. */
const TRUNK: Partial<Record<FighterId, number>> = { tamsin: 0.085, juno: 0.12, ibo: 0.2 };
const THREE = FIGHTING.filter(([id]) => id in TRUNK);
const SPINE = [B.hips, B.spine1, B.spine2, B.spine3, B.neck];

function posed(style: FighterStyle, design: (typeof FIGHTING)[number][2]) {
  const { rig, solver, lib } = fighterBody(style, design);
  const out = createPose();
  const p = new Float32Array(PARAMS);
  const at = (seconds: number): Solver => {
    p.set(style.idle!.pose);
    style.idle!.alive?.(seconds, p);
    solver.solve(p, out);
    solver.fk(out);
    return solver;
  };
  return { rig, solver, lib, at, p };
}

/** Metres from `point` to the line of the spine. */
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
    const { at } = posed(style, design);
    const solver = at(0);
    const { pos } = solver;
    const over = (foot: number): number => Math.hypot(pos[B.hips]!.x - pos[foot]!.x, pos[B.hips]!.z - pos[foot]!.z);
    const [left, right] = [over(B.footL), over(B.footR)];
    expect(Math.max(left, right) / Math.min(left, right)).toBeGreaterThan(1.5);
    const pelvis = pos[B.thighL]!.y - pos[B.thighR]!.y;
    const shoulders = pos[B.upperArmL]!.y - pos[B.upperArmR]!.y;
    expect(Math.abs(pelvis)).toBeGreaterThan(0.008);
    expect(Math.abs(shoulders)).toBeGreaterThan(0.02);
    expect(pelvis * shoulders).toBeLessThan(0);
    // The leg that does not carry is the other side's lower one.
    expect(Math.sign(pelvis)).toBe(left < right ? 1 : -1);
    const mirrored = pos[B.handL]!.clone().setX(-pos[B.handL]!.x);
    expect(mirrored.distanceTo(pos[B.handR]!)).toBeGreaterThan(0.15);
  });

  it('keeps the feet where they are for 20 s of being alive', () => {
    const { at } = posed(style, design);
    const rest = [B.footL, B.footR].map((bone) => at(0).pos[bone]!.clone());
    let moved = 0;
    const first = at(0).pos[B.hips]!.clone();
    for (let frame = 0; frame <= 20 * 60; frame++) {
      const solver = at(frame / 60);
      expect(solver.pos[B.footL]!.distanceTo(rest[0]!)).toBeLessThan(0.003);
      expect(solver.pos[B.footR]!.distanceTo(rest[1]!)).toBeLessThan(0.003);
      moved = Math.max(moved, solver.pos[B.hips]!.distanceTo(first));
    }
    expect(moved).toBeGreaterThan(0.01);
    // Alive, not dancing.
    expect(moved).toBeLessThan(0.08);
  });

  it('holds hands and weapon above the floor and out of the trunk', () => {
    const { rig, at } = posed(style, design);
    const point = new Vector3();
    const turn = new Quaternion();
    const axis = new Vector3();
    for (let frame = 0; frame <= 20 * 60; frame += 6) {
      const solver = at(frame / 60);
      for (const side of SIDES) {
        const hand = side === 'L' ? B.handL : B.handR;
        for (const bone of [hand, fingerBone(side, 1, 2), fingerBone(side, 2, 2), fingerBone(side, 4, 2)]) {
          expect(solver.pos[bone]!.y, `${side} hand`).toBeGreaterThan(0.2);
          expect(fromTrunk(solver, solver.pos[bone]!), `${side} hand bone ${bone}`).toBeGreaterThan(TRUNK[id]!);
        }
      }
      if (!design.weapon) continue;
      turn.copy(solver.world[B.handR]!).multiply(rig.restQuat[B.handR]!.clone().invert());
      axis.set(0, 0, 1).applyQuaternion(turn);
      const grip = point.set(-0.07, 0, 0).applyQuaternion(turn).add(solver.pos[B.handR]!).clone();
      // Butt to blade, and the blade is 0.19 m round its middle.
      for (let along = -0.2; along <= 1.1; along += 0.05) {
        point.copy(grip).addScaledVector(axis, along);
        expect(point.y, `weapon at ${along}`).toBeGreaterThan(along > 0.75 ? 0.3 : 0.1);
        expect(fromTrunk(solver, point), `weapon at ${along}`).toBeGreaterThan(TRUNK[id]!);
        for (const [a, z] of [[B.thighL, B.shinL], [B.shinL, B.footL], [B.thighR, B.shinR], [B.shinR, B.footR]] as const) {
          const leg = solver.pos[z]!.clone().sub(solver.pos[a]!);
          const t = Math.min(1, Math.max(0, point.clone().sub(solver.pos[a]!).dot(leg) / leg.lengthSq()));
          expect(leg.multiplyScalar(t).add(solver.pos[a]!).distanceTo(point), `weapon at ${along}`).toBeGreaterThan(0.07);
        }
      }
    }
  });
});

describe('the base under them', () => {
  const [id, style, design] = FIGHTING[1]!;
  const stance = style.stance;
  const still = makePose(stance, { hip: [0.03, stance[LAYOUT.hip[0] + 1]! - 0.04, 0] });
  const TILT = [0.15, 0.2, 0.25] as const;

  function standing(idle: Idle) {
    const { rig, solver, lib } = fighterBody(style, design);
    const poser = new BodyPoser(id, rig, lib, solver, { ...style, idle });
    const out = createPose();
    return (tick: number) => {
      poser.state('idle', null, tick, out);
      const pose: PoseBuffer = { q: out.q.slice(), hips: out.hips.clone() };
      solver.fk(pose);
      return { pose, pos: solver.pos.map((p) => p.clone()), world: solver.world.map((q) => q.clone()), lifts: [...poser.lifts] };
    };
  }

  it('changes nothing without a tilt, to the last number', () => {
    const plain = standing({ pose: still });
    const level = standing({ pose: still, head: undefined });
    for (const tick of [0, 8, 16, 24, 90]) expect(level(tick).pose).toEqual(plain(tick).pose);
  });

  it('tilts the head on top of the gaze, the neck taking two fifths', () => {
    const plain = standing({ pose: still });
    const tilted = standing({ pose: still, head: TILT });
    expect(tilted(8).pose).toEqual(plain(8).pose);
    for (const [tick, share] of [[16, 0.5], [60, 1]] as const) {
      const [a, b] = [plain(tick), tilted(tick)];
      const whole = new Quaternion().angleTo(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), TILT[1])
        .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), TILT[0]))
        .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), TILT[2])));
      expect(a.world[B.head]!.angleTo(b.world[B.head]!)).toBeCloseTo(whole * share, 1);
      expect(a.world[B.neck]!.angleTo(b.world[B.neck]!)).toBeCloseTo(whole * share * 0.4, 1);
      expect(a.world[B.spine3]!.angleTo(b.world[B.spine3]!)).toBeLessThan(1e-3);
    }
  });

  it('takes a foot that stands elsewhere there, and says how high it is to be lifted once the floor step is done', () => {
    const x = LAYOUT.footL[0];
    const moved = makePose(still, { footL: [stance[x]! + 0.14, stance[x + 1]!, stance[x + 2]! + 0.16] });
    const at = standing({ pose: moved });
    const stays = standing({ pose: still });
    const [from, to] = [stays(8).pos[B.footL]!, at(24).pos[B.footL]!];
    expect(to.distanceTo(from)).toBeGreaterThan(0.2);
    const half = at(16).pos[B.footL]!;
    expect(half.x).toBeCloseTo((from.x + to.x) / 2, 3);
    expect(half.z).toBeCloseTo((from.z + to.z) / 2, 3);
    // In the pose itself it is down, or the floor step would take it for a gap and close it.
    expect(half.y).toBeCloseTo((from.y + to.y) / 2, 3);
    expect(at(16).lifts[0]).toBeCloseTo(0.03, 3);
    for (const tick of [0, 8, 24, 60]) expect(at(tick).lifts[0]).toBeCloseTo(0, 6);
    // The other foot stays down.
    expect(at(16).pos[B.footR]!.distanceTo(stays(8).pos[B.footR]!)).toBeLessThan(1e-3);
    expect(at(16).lifts[1]).toBe(0);
    let last = at(8).pos[B.footL]!;
    for (let tick = 9; tick <= 24; tick++) {
      const now = at(tick).pos[B.footL]!;
      expect(now.distanceTo(last)).toBeLessThan(0.06);
      last = now;
    }
  });

  it('steps with one foot after the other where both stand elsewhere, first with the one that will bear the weight', () => {
    const [l, r] = [LAYOUT.footL[0], LAYOUT.footR[0]];
    const moved = makePose(still, {
      hip: [0.08, still[LAYOUT.hip[0] + 1]! - 0.04, 0], footL: [stance[l]! + 0.06, stance[l + 1]!, stance[l + 2]! - 0.06], footR: [stance[r]! - 0.1, stance[r + 1]!, stance[r + 2]! + 0.1],
    });
    const at = standing({ pose: moved });
    expect(at(12).lifts[0]).toBeGreaterThan(0.02);
    expect(at(12).lifts[1]).toBe(0);
    expect(at(20).lifts[0]).toBeCloseTo(0, 6);
    expect(at(20).lifts[1]).toBeGreaterThan(0.02);
    expect(at(12).pos[B.footR]!.distanceTo(at(8).pos[B.footR]!)).toBeLessThan(1e-3);
    expect(at(20).pos[B.footL]!.distanceTo(at(24).pos[B.footL]!)).toBeLessThan(1e-3);
  });
});
