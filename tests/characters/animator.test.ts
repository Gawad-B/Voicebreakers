import { Group, Object3D, Quaternion } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createStyledAnimator, moveClock } from '../../src/characters/animator';
import type { MotionLibrary } from '../../src/characters/motion';
import type { PoseBuffer } from '../../src/characters/solver';
import type { FighterStyle, Variant } from '../../src/characters/style';
import type { FighterModel } from '../../src/core/contracts';
import { angleDelta } from '../../src/core/math';
import type { FighterAction, MoveSlot } from '../../src/core/types';
import { OVERHEAT_SPEED } from '../../src/sim/constants';
import { FIGHTERS } from '../../src/sim/fighters';
import type { SimFighter } from '../../src/sim/state';
import { TRAITS } from '../../src/sim/traits';
import { fight, input, step } from '../sim/helpers';
import { before, made } from '../sim/made';

const DT = 1 / 60;
/** How far each action turns every bone in the poses below. */
const TURN: Partial<Record<FighterAction | Variant, number>> = { idle: 0, run: 0.6, lose: 1.2, intro: -0.4, jump: 0.3, chase: 1.5, stagger: 0.2, dropped: 1.4 };

/** The animator alone: poses are one turn per action, and `ticks` is what it asked them for. */
const parts = vi.hoisted(() => ({ bones: [] as Object3D[], ticks: [] as number[], blows: 0, drops: 0, floor: [] as (readonly [rest: number, feet: boolean])[] }));

vi.mock('../../src/characters/model', () => ({ rigOf: () => ({ rig: { bones: parts.bones }, setPoseHidesWeapon: () => {}, setStanding: () => {} }) }));
vi.mock('../../src/characters/ground', () => ({
  keepOnFloor: (...[, , , , rest, feet]: [unknown, unknown, unknown, number, number, boolean]) => { parts.floor.push([rest, feet]); },
  layTip: () => {}, Carry: class { hold(): void {} note(): void {} },
  Footing: class { leave(): void {} drop(): void {} step(): void {} },
}));
vi.mock('../../src/characters/solver', async (original) => ({ ...(await original<object>()), Solver: class {} }));
vi.mock('../../src/characters/bodyPose', async (original) => ({
  ...(await original<object>()),
  BodyPoser: class {
    weaponHidden = false;
    reaches = [{ weight: 0 }, { weight: 0 }];
    air = { blow(): void { parts.blows++; }, bounce(): void {}, drop(): void { parts.drops++; }, clear(): void {}, write(): void {} };
    nextHit(): void {}
    aloft(): void {}
    state(action: FighterAction | Variant, _move: MoveSlot | null, tick: number, out: PoseBuffer): void {
      parts.ticks.push(tick);
      for (let i = 0; i < parts.bones.length; i++) turned(action).toArray(out.q, i * 4);
    }
  },
}));

const turned = (action: FighterAction | Variant): Quaternion => new Quaternion().setFromAxisAngle(new Object3D().up, TURN[action] ?? 0);
const weaponTip = new Object3D();
new Object3D().add(weaponTip);
const animate = (root = new Group(), style: Partial<FighterStyle> = {}) => createStyledAnimator({ id: 'juno', root, weaponTip, setExpression: () => {} } as unknown as FighterModel, {} as MotionLibrary, style as FighterStyle);

beforeEach(() => {
  parts.bones.splice(0, Infinity, ...Array.from({ length: 52 }, () => new Object3D()));
  parts.ticks.length = parts.floor.length = 0;
  parts.blows = 0;
  parts.drops = 0;
});

describe('a change of pose', () => {
  function enter(action: FighterAction): number {
    const animator = animate();
    const before = { ...fight().fighters[0], action: 'lose' as FighterAction, actionTick: 80 };
    const now = { ...before, action, actionTick: 0 };
    animator.update(before, before, 1, DT);
    animator.update(before, now, 0.5, DT);
    return parts.bones[0]!.quaternion.angleTo(turned(action));
  }

  it('has nothing of the last round in it when the next one starts', () => {
    expect(enter('intro')).toBeLessThan(1e-3);
  });

  it('is blended in otherwise', () => {
    expect(enter('run')).toBeGreaterThan(0.3);
  });
});

/** How far the body is from this pose. */
const off = (action: FighterAction | Variant) => parts.bones[0]!.quaternion.angleTo(turned(action));

describe('the leap after someone launched', () => {
  it('is blended in over a few ticks and out again, though the action stays jump', () => {
    const animator = animate();
    const jumping = { ...fight().fighters[0] as SimFighter, action: 'jump' as FighterAction, actionTick: 0, chaseLeft: 0 };
    const at = (actionTick: number, chaseLeft: number): SimFighter => ({ ...jumping, actionTick, chaseLeft });
    const chasing = at(1, 12);
    animator.update(jumping, jumping, 1, DT);
    animator.update(jumping, chasing, 0.5, DT);
    expect(off('chase')).toBeGreaterThan(0.1);
    animator.update(chasing, at(3, 10), 1, DT);
    animator.update(chasing, at(4, 9), 1, DT);
    animator.update(chasing, at(5, 8), 1, DT);
    expect(off('chase')).toBeLessThan(0.05);
    const done = at(13, 0);
    animator.update(chasing, done, 0.5, DT);
    expect(off('jump')).toBeGreaterThan(0.1);
    for (let i = 0; i < 8; i++) animator.update(done, { ...done, actionTick: 14 + i }, 1, DT);
    expect(off('jump')).toBeLessThan(0.05);
  });
});

describe('a guard broken in the air', () => {
  it('falls, and stands and sways only once there is floor under it', () => {
    const animator = animate();
    const start = { ...fight().fighters[0] as SimFighter, action: 'stagger' as FighterAction, actionTick: 0, y: 1.2 };
    const at = (actionTick: number, y: number): SimFighter => ({ ...start, actionTick, y });
    animator.update(start, start, 1, DT);
    for (let k = 0; k < 20; k++) animator.update(at(k, 1.2 - k * 0.06), at(k + 1, 1.14 - k * 0.06), 1, DT);
    // Down since the last of these ticks, and already on the way to standing.
    expect(off('dropped')).toBeLessThan(0.3);
    animator.update(at(20, 0), at(21, 0), 1, DT);
    expect(off('stagger')).toBeGreaterThan(0.3);
    for (let k = 21; k < 28; k++) animator.update(at(k, 0), at(k + 1, 0), 1, DT);
    expect(off('stagger')).toBeLessThan(0.01);
  });
});

describe('a fighter whom the fight turns round at once', () => {
  /** How far the body is from its facing after every tick, from the one on which that turns by `by`. */
  function turning(by: number, next: Partial<SimFighter>): number[] {
    const root = new Group();
    const animator = animate(root);
    const start = { ...fight().fighters[0] as SimFighter, action: 'idle' as FighterAction, actionTick: 9, facing: 2.5 };
    animator.update(start, start, 1, DT);
    const off: number[] = [];
    let prev: SimFighter = start;
    for (let k = 0; k < 10; k++) {
      const now: SimFighter = { ...start, facing: 2.5 + by, ...next, actionTick: k };
      animator.update(prev, now, 1, DT);
      off.push(Math.abs(angleDelta(root.rotation.y, now.facing)));
      prev = now;
    }
    return off;
  }

  it.each([Math.PI, -2, 1.9])('is seen to turn by %f over three to five ticks, never far in one', (by) => {
    const off = turning(by, { action: 'dash' });
    const done = off.findIndex((far) => far < 1e-6) + 1;
    expect(done).toBeGreaterThanOrEqual(3);
    expect(done).toBeLessThanOrEqual(5);
    [Math.abs(by), ...off].reduce((before, far) => {
      expect(before - far).toBeLessThan(0.7);
      expect(far).toBeLessThanOrEqual(before + 1e-9);
      return far;
    });
  });

  it.each([30, 60, 75, 144, 240])('is round on the first picture of the tick on which a blow can hit, at %i pictures a second', (rate) => {
    const { startup } = FIGHTERS.juno.moves.air1!;
    const contact = Math.round(startup / OVERHEAT_SPEED);
    const ticks = 60 / rate;
    // The first picture of a tick comes anywhere in it.
    for (let phase = 0; phase < 1; phase += 0.125) {
      const root = new Group();
      const animator = animate(root);
      const start = { ...fight({ fighters: ['juno', 'tamsin'] }).fighters[0], action: 'idle' as FighterAction, actionTick: 9, facing: 2.5 };
      const blow = (actionTick: number): SimFighter => ({ ...start, action: 'attack', move: 'air1', haste: OVERHEAT_SPEED, facing: 2.5 + Math.PI, actionTick });
      animator.update(start, start, 1, DT);
      let off = Infinity;
      for (let time = phase * ticks; ; time += ticks) {
        const tick = Math.floor(time);
        animator.update(tick === 0 ? start : blow(tick - 1), blow(tick), time - tick, ticks / 60);
        off = Math.abs(angleDelta(root.rotation.y, blow(tick).facing));
        if (tick >= contact) break;
      }
      expect(off, `phase ${phase}`).toBeLessThan(1e-6);
    }
  });

  it.each<FighterAction>(['slip', 'intro'])('stands there turned at once in %s', (action) => {
    expect(turning(Math.PI, { action })[0]).toBeLessThan(1e-6);
  });
});

describe('a blow in the air', () => {
  it('is not what the wall does when it lets go', () => {
    const animator = animate();
    const stuck = { ...fight().fighters[0], action: 'splat' as FighterAction, actionTick: 34, y: 1 };
    animator.update(stuck, stuck, 1, DT);
    animator.update(stuck, { ...stuck, action: 'launched' as FighterAction, actionTick: 0 }, 1, DT);
    expect(parts.drops).toBe(1);
    expect(parts.blows).toBe(0);
  });

  it('starts a new reaction, the second as the first', () => {
    const animator = animate();
    const up = { ...fight().fighters[0], action: 'hit' as FighterAction, actionTick: 3, y: 1, vy: 2 };
    const launched = { ...up, action: 'launched' as FighterAction, actionTick: 0 };
    animator.update(up, launched, 1, DT);
    expect(parts.blows).toBe(1);
    const later = { ...launched, actionTick: 9 };
    animator.update(launched, later, 1, DT);
    expect(parts.blows).toBe(1);
    animator.update(later, { ...launched, hp: later.hp - 30 }, 1, DT);
    expect(parts.blows).toBe(2);
  });
});

describe('a blow from the air that comes down before it ends', () => {
  it.each<[MoveSlot, boolean]>([
    ['air1', true], ['air2', true], ['air3', true], ['air4', true], ['slam', true], ['light1', false], ['heavy1', false],
  ])('%s is left where it is: %s', (move, aloft) => {
    made(TRAITS.juno, { moves: { ...before.moves, air4: before.moves.air3! } });
    const animator = animate();
    const now = { ...fight({ fighters: ['juno', 'tamsin'] }).fighters[0], action: 'attack' as FighterAction, move, actionTick: 12, y: 0 };
    for (let k = 0; k < 12; k++) animator.update(now, now, 1, DT);
    expect(parts.floor.at(-1)).toEqual(aloft ? [0, false] : [1, true]);
  });
  it.each<[MoveSlot | 'intro', boolean]>([['light4', true], ['heavy1', false], ['intro', true]])('%s is left off the floor where its style says so: %s', (what, aloft) => {
    const animator = animate(new Group(), { aloft: ['light4', 'intro'] });
    const state = what === 'intro' ? { action: 'intro' as FighterAction, move: null } : { action: 'attack' as FighterAction, move: what };
    const now = { ...fight({ fighters: ['juno', 'tamsin'] }).fighters[0], ...state, actionTick: 12, y: 0 };
    for (let k = 0; k < 12; k++) animator.update(now, now, 1, DT);
    expect(parts.floor.at(-1)).toEqual(aloft ? [0, false] : [1, true]);
  });
});

describe('the clock a swing is posed by', () => {
  const { startup, active, recovery } = FIGHTERS.juno.moves.light4!;
  const swing = (haste: number, overheat: number): SimFighter =>
    Object.assign({ ...fight({ fighters: ['juno', 'tamsin'] }).fighters[0] }, { action: 'attack', move: 'light4', haste, overheat });

  it('meets the sim at the end of the startup, the active ticks and the recovery', () => {
    const f = swing(OVERHEAT_SPEED, 200);
    const hit = Math.round(startup / OVERHEAT_SPEED);
    const swung = hit + Math.round(active / OVERHEAT_SPEED);
    expect(moveClock(f, 0)).toBe(0);
    expect(moveClock(f, hit)).toBeCloseTo(startup, 9);
    expect(moveClock(f, swung)).toBeCloseTo(startup + active, 9);
    expect(moveClock(f, swung + recovery)).toBeCloseTo(startup + active + recovery, 9);
  });

  it('keeps the speed the swing began with when Overheat starts or ends', () => {
    for (let tick = 0; tick <= startup + active + recovery; tick++) {
      expect(moveClock(swing(1, 300), tick)).toBeCloseTo(tick, 9);
      expect(moveClock(swing(OVERHEAT_SPEED, 0), tick)).toBe(moveClock(swing(OVERHEAT_SPEED, 300), tick));
    }
  });

  it('runs without a skip through a real swing in which Overheat ends', () => {
    const s = fight({ fighters: ['juno', 'tamsin'] }, 4);
    const [f] = s.fighters;
    const animator = animate();
    f.overheat = 6;
    let before = { ...f };
    step(s, input({ attack: true }));
    while (f.action === 'attack') {
      animator.update(before, f, 1, DT);
      before = { ...f };
      step(s);
    }
    expect(f.overheat).toBe(0);
    const strides = parts.ticks.slice(1).map((tick, i) => tick - parts.ticks[i]!);
    expect(Math.min(...strides)).toBeGreaterThanOrEqual(0.8);
    expect(Math.max(...strides)).toBeLessThanOrEqual(1.3);
  });
});
