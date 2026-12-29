import { describe, expect, it } from 'vitest';
import { BodyPoser } from '../../src/characters/bodyPose';
import { B, RIG_BONES } from '../../src/characters/bones';
import { breathe, shiftWeight, sway } from '../../src/characters/idle';
import { LAYOUT, makePose, PARAMS } from '../../src/characters/poseParams';
import { createPose } from '../../src/characters/solver';
import type { PoseBuffer } from '../../src/characters/solver';
import type { FighterStyle, Idle } from '../../src/characters/style';
import type { FighterAction, MoveSlot } from '../../src/core/types';
import { FIGHTING, fighterBody } from './fighterBody';

const [id, style, design] = FIGHTING[1]!;
const stance = style.stance;
/** A pose plainly apart from the stance: hands, hips and chest moved, the feet left where they were. */
const POSE = makePose(stance, {
  hip: [0.04, stance[LAYOUT.hip[0] + 1]! - 0.04, 0], spine: [0.2, 0.2, 0.05], handL: [0.3, 0.9, 0.2], handR: [-0.3, 0.95, 0.15],
});
const ALIVE: Idle['alive'] = (seconds, p) => { p[LAYOUT.handR[0] + 1]! += Math.sin(seconds * 3) * 0.02; };

function posing(idle: Idle | undefined) {
  const { rig, solver, lib } = fighterBody(style, design);
  const fighter: FighterStyle = { ...style, idle };
  const poser = new BodyPoser(id, rig, lib, solver, fighter);
  const out = createPose();
  const at = (action: FighterAction, tick: number, move: MoveSlot | null = null): PoseBuffer => {
    poser.state(action, move, tick, out);
    return { q: out.q.slice(), hips: out.hips.clone() };
  };
  return { poser, solver, at };
}

/** The angle between one bone's two rotations. */
function apart(a: PoseBuffer, b: PoseBuffer, bone: number): number {
  let dot = 0;
  for (let i = bone * 4; i < bone * 4 + 4; i++) dot += a.q[i]! * b.q[i]!;
  return 2 * Math.acos(Math.min(1, Math.abs(dot)));
}

describe('a fighter with an idle pose of their own', () => {
  const plain = posing(undefined);
  const live = posing({ pose: POSE, alive: ALIVE });
  /** The pose of their own as it must look at `tick`, gaze and all. */
  const own = (tick: number): PoseBuffer => {
    const { solver } = posing(undefined);
    const p = POSE.slice();
    ALIVE!(tick / 60, p);
    const out = createPose();
    solver.solve(p, out);
    solver.fk(out);
    solver.gaze(out, style.gaze + (style.glance?.(tick / 60) ?? 0));
    return out;
  };

  it.each([0, 8])('shows what they show today at tick %i of standing', (tick) => {
    expect(live.at('idle', tick)).toEqual(plain.at('idle', tick));
  });

  it('is half way over at tick 16', () => {
    const [before, after, half] = [plain.at('idle', 16), own(16), live.at('idle', 16)];
    expect(half.hips.distanceTo(before.hips.clone().lerp(after.hips, 0.5))).toBeLessThan(1e-6);
    expect(apart(before, after, B.handL)).toBeGreaterThan(0.1);
    for (const bone of [B.handL, B.upperArmL, B.thighL]) {
      expect(apart(before, half, bone) + apart(half, after, bone)).toBeCloseTo(apart(before, after, bone), 3);
    }
  });

  it.each([24, 25, 600])('stands in the pose, alive and watching, at tick %i', (tick) => {
    const [got, wanted] = [live.at('idle', tick), own(tick)];
    expect(got.hips.distanceTo(wanted.hips)).toBeLessThan(1e-6);
    for (let bone = 0; bone < RIG_BONES; bone++) expect(apart(got, wanted, bone)).toBeLessThan(1e-3);
  });

  it('never jumps from one tick to the next', () => {
    let last = live.at('idle', 0);
    for (let tick = 1; tick <= 60; tick++) {
      const now = live.at('idle', tick);
      for (let bone = 0; bone < RIG_BONES; bone++) expect(apart(last, now, bone), `tick ${tick} bone ${bone}`).toBeLessThan(0.25);
      expect(last.hips.distanceTo(now.hips)).toBeLessThan(0.02);
      last = now;
    }
  });

  it.each<[FighterAction, MoveSlot | null]>([['run', null], ['guard', null], ['jump', null], ['land', null], ['attack', 'light1'], ['win', null]])(
    'does %s as before', (action, move) => {
      for (const tick of [0, 16, 40]) expect(live.at(action, tick, move)).toEqual(plain.at(action, tick, move));
    });

  it('puts the weapon away once over, if the pose does', () => {
    const bare = posing({ pose: makePose(POSE, { weapon: [0] }) });
    bare.at('idle', 8);
    expect(bare.poser.weaponHidden).toBe(false);
    bare.at('idle', 24);
    expect(bare.poser.weaponHidden).toBe(true);
    expect(PARAMS).toBe(POSE.length);
  });
});

describe('the small movements of standing', () => {
  const alive = (p: Float32Array, t: number): void => {
    breathe(p, t, 0.3, 0.015);
    shiftWeight(p, t, 0.12, 0.03);
  };

  it.each(FIGHTING)('keeps the feet of %s where the pose has them for 20 s', (_, fighter, built) => {
    const { solver } = fighterBody(fighter, built);
    const out = createPose();
    const p = new Float32Array(PARAMS);
    const feet = () => {
      solver.solve(p, out);
      solver.fk(out);
      return [B.footL, B.footR].map((bone) => solver.pos[bone]!.clone());
    };
    p.set(fighter.stance);
    const rest = feet();
    let drift = 0;
    for (let frame = 0; frame <= 20 * 60; frame++) {
      p.set(fighter.stance);
      alive(p, frame / 60);
      feet().forEach((at, i) => expect(at.distanceTo(rest[i]!)).toBeLessThan(0.002));
      const x = LAYOUT.hip[0];
      drift = Math.max(drift, Math.hypot(p[x]! - fighter.stance[x]!, p[x + 2]! - fighter.stance[x + 2]!));
    }
    expect(drift).toBeGreaterThan(0.025);
    expect(drift).toBeLessThanOrEqual(0.0301);
  });

  /** The second of the first breath at which a component is highest. */
  const peak = (at: number): number => {
    let best = -Infinity;
    let when = 0;
    for (let t = 0; t < 1 / 0.3; t += 0.01) {
      const p = stance.slice();
      breathe(p, t, 0.3, 0.015);
      if (p[at]! > best) [best, when] = [p[at]!, t];
    }
    return when;
  };

  it('raises the chest and the hands together, the hands a little later', () => {
    const chest = peak(LAYOUT.hip[0] + 1);
    for (const hand of [LAYOUT.handL[0] + 1, LAYOUT.handR[0] + 1]) {
      expect(peak(hand) - chest).toBeGreaterThan(0.1);
      expect(peak(hand) - chest).toBeLessThan(0.6);
    }
  });

  it('leans the trunk against the hips', () => {
    const square = new Float32Array(PARAMS);
    square.set([0.15, 0, 0], LAYOUT.footL[0]);
    square.set([-0.15, 0, 0], LAYOUT.footR[0]);
    const p = square.slice();
    shiftWeight(p, 0.25, 1, 0.03);
    expect(p[LAYOUT.hip[0]]!).toBeCloseTo(0.03, 6);
    // A positive roll tips the top of the trunk toward -x.
    expect(p[LAYOUT.spine[0] + 2]!).toBeGreaterThan(0.01);
    expect([...p.subarray(LAYOUT.footL[0], LAYOUT.fingerL[0])]).toEqual([...square.subarray(LAYOUT.footL[0], LAYOUT.fingerL[0])]);
  });

  it('sways slowly, within -1..1, never the same round again, and by its phase', () => {
    let most = 0;
    let off = 0;
    for (let t = 0; t < 60; t += 1 / 60) {
      most = Math.max(most, Math.abs(sway(t, 0.2, 1)));
      off = Math.max(off, Math.abs(sway(t, 0.2, 1) - sway(t + 5, 0.2, 1)));
      expect(Math.abs(sway(t + 1 / 60, 0.2, 1) - sway(t, 0.2, 1))).toBeLessThan(0.05);
    }
    expect(most).toBeGreaterThan(0.8);
    expect(most).toBeLessThanOrEqual(1);
    expect(off).toBeGreaterThan(0.5);
    expect(sway(3, 0.2, 1)).not.toBeCloseTo(sway(3, 0.2, 2), 2);
  });
});
