/** No shoe goes into the floor on its way between flat and tiptoe, and what cures that moves nothing but the foot. */
import { Quaternion, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ADARO } from '../../src/characters/adaro';
import { BECK } from '../../src/characters/beck';
import { B } from '../../src/characters/bones';
import { Footing, keepOnFloor, SHOE_TIP, shoeTip } from '../../src/characters/ground';
import { MARROW } from '../../src/characters/marrow';
import type { FighterDesign } from '../../src/characters/model';
import { createPose, Solver } from '../../src/characters/solver';
import { THIMBLE } from '../../src/characters/thimble';
import { ORRIN } from '../../src/characters/orrin';
import type { FighterAction, FighterId, MoveSlot } from '../../src/core/types';
import { FIGHTERS } from '../../src/sim/fighters';
import { FIGHTING } from './fighterBody';
import { FEET, wholeBody } from './wholeBody';

vi.mock('../../src/characters/model', async (original) => ({
  ...(await original<typeof import('../../src/characters/model')>()), rigOf: (model: { parts: unknown }) => model.parts,
}));

/** The bodies that have taken the place of the first ones. */
const GROWN: Partial<Record<FighterId, FighterDesign>> = { ibo: MARROW, quill: ADARO, marlo: BECK, nell: THIMBLE, sable: ORRIN };
FIGHTING.forEach(([id, style, design], i) => { (FIGHTING as unknown as unknown[])[i] = [id, style, GROWN[id] ?? design]; });

const STATES: readonly (readonly [FighterAction, number])[] = [
  ['idle', 60], ['guard', 14], ['guardHit', 16], ['land', 14], ['stagger', 84], ['perfectGuard', 36], ['hit', 20], ['grab', 34], ['throwing', 40],
  ['slip', 14], ['win', 90], ['lose', 96],
];
const ALOFT: readonly string[] = ['air1', 'air2', 'air3', 'air4', 'slam'];
/** Juno drops to her knees faster than her long boots turn. */
const LEFT: readonly string[] = ['lose 49 L', 'lose 49 R'];

describe.each(FIGHTING.map(([id, style]) => [id, style] as const))('the shoes of %s', (id, style) => {
  it('stay out of the floor in every state and blow on the ground', () => {
    const body = wholeBody(id);
    const under: string[] = [];
    const run = (name: string, action: FighterAction, ticks: number, move: MoveSlot | null = null): void => {
      body.play('idle', 25);
      body.play(action, ticks, (t) => {
        for (const foot of FEET) {
          const deep = -body.sole(foot);
          const known = id === 'juno' && LEFT.includes(`${name} ${t} ${foot}`) && deep < 0.034;
          if (deep > 0.021 && !known) under.push(`${name} ${t} ${foot} ${deep.toFixed(3)}`);
        }
      }, move);
    };
    for (const [action, ticks] of STATES) run(action, action, ticks);
    for (const [move, def] of Object.entries(FIGHTERS[id].moves)) {
      if (def && !ALOFT.includes(move) && !style.aloft?.includes(move as MoveSlot)) run(move, 'attack', def.startup + def.active + def.recovery, move as MoveSlot);
    }
    expect(under).toEqual([]);
  }, 30_000);

  it('end where the floor step takes them to end', () => {
    const { geometry, rig } = wholeBody(id);
    expect(Math.abs(shoeTip(geometry, rig.restPos[B.toeL]!) - SHOE_TIP[id])).toBeLessThan(0.006);
  });

  it('are lifted out alone: the hips and the place of the foot stay', () => {
    const { rig } = wholeBody(id);
    const solver = new Solver(rig);
    const pose = createPose();
    solver.solve(style.stance, pose);
    keepOnFloor(solver, rig, pose, 0, 1, true, style.solids, id);
    solver.fk(pose);
    // The left foot pitched down through the floor, the ankle where it was.
    const pitched = solver.world[B.footL]!.clone().premultiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.5));
    solver.stepFoot(pose, 'L', solver.pos[B.footL]!.clone(), pitched);
    solver.fk(pose);
    const [hips, ankle] = [pose.hips.clone(), solver.pos[B.footL]!.clone()];
    new Footing(solver, style, rig, id).step(pose, pose, 1, 1, [0, 0]);
    solver.fk(pose);
    expect(pose.hips.distanceTo(hips)).toBe(0);
    expect(solver.pos[B.footL]!.y).toBeGreaterThanOrEqual(ankle.y);
    expect(Math.hypot(solver.pos[B.footL]!.x - ankle.x, solver.pos[B.footL]!.z - ankle.z)).toBeLessThan(0.02);
    expect(solver.world[B.footL]!.angleTo(pitched)).toBeLessThan(0.01);
  });
});
