import { Group, Object3D, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ArenaView, CameraShot, Fx, GameUi } from '../../src/core/contracts';
import type { MatchState, UltTier } from '../../src/core/types';
import { resetActors } from '../../src/game/cast';
import { createDirector } from '../../src/game/director/director';
import type { Scenery } from '../../src/game/director/types';
import { ROSTER } from '../../src/game/roster';
import type { Sound } from '../../src/game/sound';
import { newMatch } from '../sim/helpers';
import { fakeCast } from './fakeCast';

const real = ROSTER.ibo;
/** A made-up fighter whose ultimates are the shortest timelines there can be. */
const line = (duration: number) => ({
  duration, cutIn: false, mood: 'orchard' as const, blend: [{ at: 0, value: 1 }], glow: [{ at: 0, value: 0 }],
  shots: [{ from: 0, to: duration, eye: [0, 3, 2] as const, look: [3, 0, 1] as const, fov: 40 }],
  attacker: [{ from: 0, to: 10, pose: 'charge' as const, t0: 0, t1: 1 }, { from: 10, to: duration, pose: 'finish' as const, t0: 0.5, t1: 0.5 }],
  victim: [{ from: 0, to: duration, pose: 'fall' as const, t0: 0, t1: 1 }],
  attackerPath: [{ at: 0, f: 0, r: 0, u: 0, yaw: 0 }], victimPath: [{ at: 0, f: 6, r: 0, u: 0, yaw: 0 }], beats: [],
});

beforeEach(() => {
  ROSTER.ibo = { ...real, ult: line(420), weakUlt: line(150) };
});
afterEach(() => {
  ROSTER.ibo = real;
});

function setUp() {
  const log: string[] = [];
  const root = new Group();
  root.visible = false;
  const scenery: Scenery = {
    root,
    update: (tick, dt) => log.push(`update ${tick} ${dt}`),
    reset: () => log.push('reset'),
    dispose: () => log.push('dispose'),
  };
  const actor = (name: string) => ({
    model: { root: new Object3D(), updateSprings: () => {}, setGlow: () => {}, setWeaponVisible: () => {} },
    animator: { update: () => {}, setCinematicPose: () => {} },
    before: {}, state: {},
    props: { reset: () => {}, cinematic: (pose: string, t: number, dt: number) => log.push(`${name} ${pose} ${t.toFixed(2)} ${dt}`) },
  });
  const cast = fakeCast({ ibo: { ...actor('ibo'), scenery }, juno: actor('juno') });
  const director = createDirector({
    cast,
    fx: { clear: () => {}, burst: () => {} } as unknown as Fx,
    sound: { play: () => {} } as unknown as Sound,
    arena: { setMood: () => {} } as unknown as ArenaView,
    ui: { cutIn: () => {} } as unknown as GameUi,
  });
  const shot: CameraShot = { position: new Vector3(), target: new Vector3(), fov: 0, roll: 0 };
  const match = (tier: UltTier): MatchState => {
    const s = newMatch();
    s.fighters[0].id = 'ibo';
    s.fighters[1].id = 'juno';
    Object.assign(s.fighters[0], { x: 1, z: 2 });
    Object.assign(s.fighters[1], { x: 1, z: -4 });
    s.phase = 'ultCinematic';
    s.phaseTick = 6;
    s.ult = { owner: 0, tier, signOk: true, shoutOk: true, shoutPower: 1, holdTicks: 0, duration: 420 };
    return s;
  };
  const draw = (s: MatchState, dt: number): void => {
    director.step(s, () => {});
    director.frame(s, 1, dt, shot);
  };
  return { log, root, cast, director, draw, match };
}

describe('the scenery of an ultimate', () => {
  it('stands at the attacker\'s place facing the victim, and is updated after posing each frame', () => {
    const { log, root, draw, match } = setUp();
    draw(match('full'), 0.02);
    expect(root.visible).toBe(true);
    expect(root.position.toArray()).toEqual([1, 0, 2]);
    // +Z toward the victim, who is at -z here, and +X to the attacker's left.
    const ahead = new Vector3(0, 0, 1).applyEuler(root.rotation);
    const left = new Vector3(1, 0, 0).applyEuler(root.rotation);
    expect([ahead.x, ahead.z]).toEqual([expect.closeTo(0), expect.closeTo(-1)]);
    expect([left.x, left.z]).toEqual([expect.closeTo(-1), expect.closeTo(0)]);
    expect(log.at(-1)).toBe('update 6 0.02');
    expect(log.indexOf('update 6 0.02')).toBeGreaterThan(log.findIndex((l) => l.startsWith('juno')));
  });

  it('stands still while the game is paused', () => {
    const { log, draw, match } = setUp();
    const s = match('full');
    draw(s, 0.02);
    draw(s, 0);
    expect(log.filter((l) => l.startsWith('update'))).toEqual(['update 6 0.02', 'update 6 0']);
  });

  it('is hidden and reset at the end, once, however the end comes', () => {
    const { log, root, director, draw, match } = setUp();
    draw(match('full'), 0.02);
    director.end();
    director.end();
    expect(root.visible).toBe(false);
    expect(log.filter((l) => l === 'reset')).toHaveLength(1);
    log.length = 0;
    // And it comes again with the next one.
    draw(match('full'), 0.02);
    expect(root.visible).toBe(true);
    expect(log.some((l) => l.startsWith('update'))).toBe(true);
  });

  it('never shows in the weak version', () => {
    const { log, root, director, draw, match } = setUp();
    draw(match('weak'), 0.02);
    director.end();
    expect(root.visible).toBe(false);
    expect(log.filter((l) => l.startsWith('update') || l === 'reset')).toEqual([]);
  });

  it('is hidden and reset with everything else when the actors are', () => {
    const { log, root, cast } = setUp();
    root.visible = true;
    Object.assign(cast.present[0]!.props!, { reset: () => {} });
    resetActors(cast);
    expect(root.visible).toBe(false);
    expect(log).toContain('reset');
  });
});

describe('props that are part of the body', () => {
  it('are moved for both fighters, with the pose and how far through it', () => {
    const { log, draw, match } = setUp();
    const s = match('full');
    s.phaseTick = 9;
    draw(s, 0.02);
    expect(log.filter((l) => !l.startsWith('update'))).toEqual(['ibo charge 1.00 0.02', 'juno fall 0.02 0.02']);
  });
});
