/** The standing poses of Sable, Odalys and Tavi, as shown: the idle pose and its movement. */
import { Bone, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { B, fingerBone, SIDES } from '../../src/characters/bones';
import { odalysGear } from '../../src/characters/odalys/standing';
import { BELLOWS_BONE } from '../../src/characters/odalys/organ';
import { PARAMS } from '../../src/characters/poseParams';
import { createPose } from '../../src/characters/solver';
import type { Solver } from '../../src/characters/solver';
import type { FighterStyle } from '../../src/characters/style';
import type { FighterId } from '../../src/core/types';
import { FIGHTING, fighterBody } from './fighterBody';

/** How near the middle of the trunk a hand may come. */
const TRUNK: Partial<Record<FighterId, number>> = { sable: 0.1, odalys: 0.17, tavi: 0.09 };
const THREE = FIGHTING.filter(([id]) => id in TRUNK);
const SPINE = [B.hips, B.spine1, B.spine2, B.spine3, B.neck];
const LEGS = [[B.thighL, B.shinL], [B.shinL, B.footL], [B.thighR, B.shinR], [B.shinR, B.footR]] as const;

function posed(style: FighterStyle, design: (typeof FIGHTING)[number][2]) {
  const { rig, solver } = fighterBody(style, design);
  const out = createPose();
  const p = new Float32Array(PARAMS);
  const at = (seconds: number): Solver => {
    p.set(style.idle!.pose);
    style.idle!.alive?.(seconds, p);
    solver.solve(p, out);
    solver.fk(out);
    return solver;
  };
  /** What a point of the body, given where it was built, has come to. */
  const turn = new Quaternion();
  const carried = (bone: number, point: Vector3): Vector3 => point.sub(rig.restPos[bone]!)
    .applyQuaternion(turn.copy(solver.world[bone]!).multiply(rig.restQuat[bone]!.clone().invert())).add(solver.pos[bone]!);
  return { rig, at, carried };
}

const off = new Vector3();
const along = new Vector3();
function fromSegment(point: Vector3, from: Vector3, to: Vector3): number {
  along.copy(to).sub(from);
  const t = Math.min(1, Math.max(0, off.copy(point).sub(from).dot(along) / along.lengthSq()));
  return off.copy(from).addScaledVector(along, t).distanceTo(point);
}
const fromTrunk = (solver: Solver, point: Vector3): number =>
  Math.min(...SPINE.slice(1).map((bone, i) => fromSegment(point, solver.pos[SPINE[i]!]!, solver.pos[bone]!)));

describe.each(THREE)('%s standing', (id, style, design) => {
  it('stands unevenly, on one leg more than the other, with hands that do not mirror each other', () => {
    const { pos } = posed(style, design).at(0);
    const over = (foot: number): number => Math.hypot(pos[B.hips]!.x - pos[foot]!.x, pos[B.hips]!.z - pos[foot]!.z);
    const [left, right] = [over(B.footL), over(B.footR)];
    expect(Math.max(left, right) / Math.min(left, right)).toBeGreaterThan(1.5);
    const pelvis = pos[B.thighL]!.y - pos[B.thighR]!.y;
    const shoulders = pos[B.upperArmL]!.y - pos[B.upperArmR]!.y;
    expect(Math.abs(pelvis)).toBeGreaterThan(0.008);
    expect(Math.abs(shoulders)).toBeGreaterThan(0.015);
    expect(pelvis * shoulders).toBeLessThan(0);
    expect(Math.sign(pelvis)).toBe(left < right ? 1 : -1);
    const mirrored = pos[B.handL]!.clone().setX(-pos[B.handL]!.x);
    expect(mirrored.distanceTo(pos[B.handR]!)).toBeGreaterThan(0.15);
  });

  it('keeps the feet on the floor and where they are for 20 s of being alive', () => {
    const { rig, at, carried } = posed(style, design);
    // The back heel of Tavi knocks on the floor: the tip of that shoe is what stays.
    const right = (solver: Solver): Vector3 => (id === 'tavi'
      ? carried(B.footR, new Vector3(rig.restPos[B.footR]!.x, 0, rig.restPos[B.footR]!.z + 0.145)) : solver.pos[B.footR]!.clone());
    const rest = [at(0).pos[B.footL]!.clone(), right(at(0))];
    const first = at(0).pos[B.hips]!.clone();
    let moved = 0;
    for (let frame = 0; frame <= 20 * 60; frame++) {
      const solver = at(frame / 60);
      expect(solver.pos[B.footL]!.distanceTo(rest[0]!)).toBeLessThan(0.003);
      expect(right(solver).distanceTo(rest[1]!)).toBeLessThan(0.003);
      for (const toe of [B.toeL, B.toeR]) expect(solver.pos[toe]!.y).toBeGreaterThan(0.01);
      moved = Math.max(moved, solver.pos[B.hips]!.distanceTo(first));
    }
    expect(moved).toBeGreaterThan(0.005);
    expect(moved).toBeLessThan(0.08);
  });

  it('holds its hands above the floor, out of the trunk and off its legs', () => {
    const { at } = posed(style, design);
    for (let frame = 0; frame <= 20 * 60; frame += 6) {
      const solver = at(frame / 60);
      for (const side of SIDES) {
        for (const bone of [side === 'L' ? B.handL : B.handR, fingerBone(side, 1, 2), fingerBone(side, 2, 2), fingerBone(side, 4, 2)]) {
          const point = solver.pos[bone]!;
          expect(point.y, `${side} hand`).toBeGreaterThan(0.2);
          expect(fromTrunk(solver, point), `${side} hand bone ${bone} at ${frame / 60}`).toBeGreaterThan(TRUNK[id]!);
          for (const [from, to] of LEGS) expect(fromSegment(point, solver.pos[from]!, solver.pos[to]!), `${side} hand on a leg`).toBeGreaterThan(0.07);
        }
      }
    }
  });
});

describe('what Sable and Odalys do of their own', () => {
  const found = (id: FighterId) => FIGHTING.find((f) => f[0] === id)!;

  it('keeps the point of Sable\'s umbrella just off the floor and clear of their legs', () => {
    const [, style, design] = found('sable');
    const { rig, at, carried } = posed(style, design);
    const point = new Vector3();
    const grip = rig.restPos[B.handR]!;
    for (let frame = 0; frame <= 20 * 60; frame += 6) {
      const solver = at(frame / 60);
      for (let z = 0.2; z <= 0.99; z += 0.079) {
        // The shaft was built straight on from the palm, and goes where the hand that holds it is turned.
        carried(B.handR, point.set(grip.x - 0.07, grip.y, grip.z + z));
        expect(point.y, `shaft at ${z}`).toBeGreaterThan(-0.02);
        expect(fromTrunk(solver, point)).toBeGreaterThan(0.14);
        for (const [from, to] of LEGS) expect(fromSegment(point, solver.pos[from]!, solver.pos[to]!), `shaft at ${z}`).toBeGreaterThan(0.1);
      }
    }
  });

  it('pumps the bellows only while Odalys stands', () => {
    const bone = new Bone();
    bone.name = BELLOWS_BONE;
    const gear = odalysGear([bone]);
    let least = 1;
    let most = 1;
    for (let tick = 0; tick <= 600; tick += 5) {
      gear('idle', null, tick, tick / 60);
      least = Math.min(least, bone.scale.x);
      most = Math.max(most, bone.scale.x);
    }
    expect(least).toBeGreaterThan(0.55);
    expect(most).toBeLessThan(1.15);
    expect(most - least).toBeGreaterThan(0.3);
    // It goes over to rest and does not jump there.
    let last = bone.scale.x;
    for (let tick = 0; tick <= 9; tick++) {
      gear('run', null, tick, 10 + (tick + 1) / 60);
      expect(Math.abs(bone.scale.x - last)).toBeLessThan(0.07);
      last = bone.scale.x;
    }
    expect(bone.scale.x).toBe(1);
  });
});
