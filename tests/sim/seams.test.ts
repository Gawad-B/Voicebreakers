/** The places where a fighter's own rule hooks in, each tried with a made-up fighter in Juno's seat. */
import { describe, expect, it } from 'vitest';
import type { InputFrame } from '../../src/core/types';
import { enter, startAttack } from '../../src/sim/actions';
import { resolveMelee } from '../../src/sim/combat';
import { airDash, airJump } from '../../src/sim/control';
import { FIGHTERS } from '../../src/sim/fighters';
import { copyMatch, stepMatch } from '../../src/sim/match';
import { circleTouches, landShot, lineTouches, sendShot } from '../../src/sim/projectiles';
import { blankProjectile, resetFighter } from '../../src/sim/state';
import type { Trait } from '../../src/sim/traits/trait';
import { fight, input, newMatch, of, run, step, until } from './helpers';
import { before, def, made, MADE } from './made';

const match = (gap = 1.5) => fight(MADE, gap);
const special = input({ special: true });

const beam: Trait = {
  shot: 'beam',
  release(s, i, slot) {
    if (slot !== 'special') return false;
    sendShot(s, i, 'beam', 0, 0.3).reach = 11;
    return true;
  },
  fly(s, p) {
    const move = def.moves.special!;
    if (p.hits < 3 && p.tick % 10 === 1 && lineTouches(s, p.owner === 0 ? 1 : 0, p, move)) {
      p.hits++;
      landShot(s, p.owner, 'special', move, 20, p.x, p.z);
    }
    return p.tick < 40;
  },
};

describe('shots', () => {
  it('announces what is sent out, stands where it is and hits up to three times', () => {
    made(beam);
    const s = match(8);
    const events = [...step(s, special), ...run(s, 100)];
    expect(of(events, 'shot')).toMatchObject([{ who: 0, kind: 'beam' }]);
    expect(of(events, 'hit').length).toBeGreaterThan(1);
    expect(of(events, 'hit').length).toBeLessThanOrEqual(3);
    expect(s.projectiles).toHaveLength(0);
  });

  it('stops what is thrown into a beam', () => {
    made(beam);
    const s = match(8);
    const events = [...step(s, special, special), ...run(s, 20)];
    expect(of(events, 'shot').map((e) => e.kind)).toEqual(['beam', 'pendulum']);
    expect(of(events, 'shotClash')).toMatchObject([{ winner: null }]);
    expect(s.projectiles.map((p) => p.kind)).toEqual(['beam']);
  });

  it('is guarded, and perfectly guarded, like any blow', () => {
    made(beam);
    const s = match(8);
    step(s, special);
    run(s, 10);
    const events = [...run(s, 5, input(), input({ guard: true })), ...run(s, 20, input(), input({ guard: true }))];
    expect(of(events, 'perfectGuard')).toHaveLength(1);
    expect(of(events, 'hit')).toHaveLength(0);
  });

  it('touches no one who is safe, and a circle only what is inside it', () => {
    const s = match(3);
    const move = def.moves.special!;
    const d = s.fighters[1];
    expect(circleTouches(s, 1, d.x, 1.1, d.z - 0.9, 0.5, move)).toBe(true);
    expect(circleTouches(s, 1, d.x, 1.1, d.z - 1, 0.5, move)).toBe(false);
    d.invulnerable = 5;
    expect(circleTouches(s, 1, d.x, 1.1, d.z, 0.5, move)).toBe(false);
    d.invulnerable = 0;
    enter(d, 'roll');
    d.actionTick = 5;
    expect(circleTouches(s, 1, d.x, 1.1, d.z, 0.5, move)).toBe(false);
  });
});

describe('what the definition says', () => {
  it('holds as many slips as it says and fills them as fast', () => {
    made({}, { slips: 3 });
    const s = match();
    expect(s.fighters.map((f) => f.slips)).toEqual([3, 4]);
    s.fighters[0].slips = 2;
    run(s, 480);
    expect(s.fighters[0].slips).toBe(3);
  });

  it('throws as far and as hard as it says', () => {
    made({}, { grab: { reach: 1.8, damage: 120 } });
    const s = match(1.6);
    const events = until(s, 'thrown', 60, input({ guard: true, attack: true }));
    expect(of(events, 'thrown')).toMatchObject([{ by: 0, damage: 120 }]);
  });

  it.each<true | undefined>([true, undefined])('lets a move made against the air (%s) be missed from up there', (antiAir) => {
    made({}, { moves: { ...before.moves, heavy1: { ...before.moves.heavy1!, antiAir } } });
    const s = match(1.2);
    const [d, a] = s.fighters;
    startAttack(d, 'heavy1');
    d.actionTick = def.moves.heavy1!.startup;
    startAttack(a, 'air1');
    a.y = 1;
    a.actionTick = FIGHTERS.tamsin.moves.air1!.startup;
    resolveMelee(s);
    expect(d.hp < d.maxHp).toBe(antiAir !== true);
    expect(a.hp).toBeLessThan(a.maxHp);
  });
});

describe('a move made against the air', () => {
  it('does nothing against what is thrown from up there', () => {
    made({}, { moves: { ...before.moves, heavy1: { ...before.moves.heavy1!, antiAir: true } } });
    const s = match(6);
    const [d, a] = s.fighters;
    startAttack(d, 'heavy1');
    d.actionTick = def.moves.heavy1!.startup;
    a.y = 1;
    enter(a, 'fall');
    s.projectiles.push({ ...blankProjectile(), owner: 1, y: 1.1, z: d.z + 0.9, dirZ: -1 });
    expect(of(step(s), 'hit')).toMatchObject([{ by: 1, on: 0 }]);
  });
});

describe('rooted feet', () => {
  const rooted = () => {
    const s = match(3);
    s.fighters[0].rooted = 120;
    return s;
  };

  it.each<[string, Partial<InputFrame>]>([
    ['walk', { moveX: 1 }], ['dash', { dash: true, moveX: 1 }], ['jump', { jump: true }],
  ])('does not %s', (_name, patch) => {
    const s = rooted();
    run(s, 8, input(patch));
    expect(s.fighters[0]).toMatchObject({ action: 'idle', x: 0, y: 0, z: -1.5 });
  });

  it('neither sidesteps nor rolls, and counts down', () => {
    const s = rooted();
    run(s, 2, input({ guard: true }));
    const events = run(s, 8, input({ guard: true, moveX: 1 }));
    expect(of(events, 'sidestep')).toHaveLength(0);
    expect(s.fighters[0]).toMatchObject({ action: 'guard', rooted: 110 });
  });

  it('attacks without the lunge and still throws', () => {
    const s = rooted();
    step(s, input({ attack: true }));
    run(s, 10);
    expect(s.fighters[0].z).toBe(-1.5);
    run(s, 40);
    expect(of(run(s, 1, input({ guard: true, attack: true })), 'grab')).toHaveLength(1);
  });

  it('stays through a blow and is gone with the round', () => {
    const s = rooted();
    s.fighters[1].z = s.fighters[0].z + 1.5;
    until(s, 'hit', 60, input(), input({ attack: true }));
    expect(s.fighters[0].rooted).toBeGreaterThan(90);
    resetFighter(s.fighters[0], 0);
    expect(s.fighters[0].rooted).toBe(0);
  });
});

const flier: Trait = {
  control(s, i, input_, x, z) {
    const f = s.fighters[i];
    if (f.y === 0) return false;
    if (f.own === 0 && s.clock - f.jumpAt <= 12) {
      f.own = 1;
      airJump(s, i);
      return true;
    }
    if (f.action !== 'dash' && f.dashCooldown === 0 && s.clock - f.dashAt <= 12) {
      airDash(s, i, x, z);
      return true;
    }
    if (f.action === 'glide' && !input_.jump) enter(f, 'fall');
    else if (f.action === 'glide' || (f.action === 'fall' && input_.jump)) {
      if (f.action === 'fall') enter(f, 'glide');
      f.vy = -1;
    }
    return false;
  },
};

describe('in the air', () => {
  const jump = input({ jump: true });
  const up = () => {
    made(flier);
    const s = match(8);
    run(s, 10, jump);
    return s;
  };

  it('jumps a second time', () => {
    const s = up();
    step(s);
    const events = step(s, jump);
    expect(of(events, 'airJump')).toHaveLength(1);
    expect(s.fighters[0]).toMatchObject({ action: 'jump', own: 1 });
    expect(s.fighters[0].vy).toBeGreaterThan(7);
  });

  it('dashes level, ends falling and lands', () => {
    const s = up();
    const events = step(s, input({ dash: true }));
    const { y } = s.fighters[0];
    expect(of(events, 'airJump')).toHaveLength(1);
    run(s, 8);
    expect(s.fighters[0]).toMatchObject({ action: 'dash', y });
    run(s, 8);
    expect(s.fighters[0].action).toBe('fall');
    expect(of(run(s, 60), 'land')).toHaveLength(1);
  });

  it.each(['glide', 'hover'] as const)('keeps the fall it sets in a %s, takes an air attack from it and lands', (action) => {
    const s = up();
    const f = s.fighters[0];
    f.own = 1;
    enter(f, action);
    f.vy = 0;
    const { y } = f;
    if (action === 'hover') {
      run(s, 30);
      expect(f).toMatchObject({ action, y });
    }
    step(s, input({ attack: true }));
    expect(f).toMatchObject({ action: 'attack', move: 'air1' });
    enter(f, action);
    f.vy = -2;
    expect(of(run(s, 120, action === 'glide' ? jump : input()), 'land')).toHaveLength(1);
    expect(f.y).toBe(0);
  });

  it('is ended by a blow', () => {
    const s = up();
    const f = s.fighters[0];
    enter(f, 'hover');
    f.vy = 0;
    s.fighters[1].z = f.z + 1;
    startAttack(s.fighters[1], 'heavy1');
    s.fighters[1].actionTick = FIGHTERS.tamsin.moves.heavy1!.startup;
    resolveMelee(s);
    expect(f.action).toBe('launched');
  });
});

describe('a double', () => {
  it('takes the swing that comes to it first, and the swing is held 14 ticks', () => {
    const told: number[] = [];
    made({
      met(s, owner, by) {
        told.push(by);
        s.fighters[by].caught = 14;
        s.fighters[owner].doubleTicks = 0;
      },
    });
    const s = match(8);
    const [d, a] = s.fighters;
    d.doubleTicks = 100;
    d.doubleX = 0;
    d.doubleZ = a.z - 1.2;
    step(s, input(), input({ attack: true }));
    run(s, FIGHTERS.tamsin.moves.light1!.startup);
    expect(told).toEqual([1]);
    const tick = a.actionTick;
    run(s, 14);
    expect(a.actionTick).toBe(tick);
    run(s, 1);
    expect(a.actionTick).toBe(tick + 1);
    expect(d.hp).toBe(d.maxHp);
  });
});

describe('the beat and the weighing of a blow', () => {
  const onBeat: Trait = {
    weigh(s, _by, _slot, _def, out) {
      if (Math.abs(s.beat) > 4) return;
      out.factor = 1.2;
      out.hold = 4;
      out.accent = 'beat';
    },
  };

  const jab = (beat: number) => {
    made(onBeat);
    const s = match(1.2);
    for (let k = 0; k < 40; k++) {
      const events = [...stepMatch(s, [input({ attack: k === 0 }), input()], null, beat)];
      const hit = of(events, 'hit')[0];
      if (hit) return { hit, stun: s.fighters[1].stun };
    }
    throw new Error('missed');
  };

  it('knows how far off the beat a blow lands', () => {
    const on = jab(-3);
    const off = jab(20);
    expect(on.hit).toMatchObject({ accent: 'beat', damage: Math.round(def.moves.light1!.damage * 1.2) });
    expect(off.hit.accent).toBeUndefined();
    expect(on.stun).toBe(off.stun + 4);
  });

  it('gives the same match from the same inputs and beats', () => {
    made(onBeat);
    const play = () => {
      const s = match(1.2);
      for (let k = 0; k < 300; k++) stepMatch(s, [input({ attack: k % 7 === 0 }), input()], null, (k % 23) - 11);
      return [s.fighters[0].hp, s.fighters[1].hp, s.fighters[1].x, s.fighters[1].z];
    };
    expect(play()).toEqual(play());
  });
});

describe('a fighter\'s own things', () => {
  it('starts with what reset sets, and with none without it', () => {
    made({ reset: (f) => { f.own = 100; } });
    const s = match();
    expect(s.fighters.map((f) => f.own)).toEqual([100, 0]);
  });

  it('are all copied with the match', () => {
    made(beam);
    const s = match(8);
    step(s, special);
    run(s, 14);
    Object.assign(s.fighters[0], { own: 3, seeds: 2, rooted: 9, caught: 4, doubleX: 1, doubleZ: 2, doubleFacing: 3, doubleTicks: 4 });
    s.beat = 5;
    const to = newMatch(MADE);
    copyMatch(s, to);
    expect(to.fighters[0]).toMatchObject({ own: 3, seeds: 2, rooted: 9, caught: 4, doubleX: 1, doubleZ: 2, doubleFacing: 3, doubleTicks: 4 });
    expect(to.projectiles).toEqual(s.projectiles);
    expect(to.projectiles[0]).not.toBe(s.projectiles[0]);
    expect(to.beat).toBe(5);
  });

  it('says when the special may start', () => {
    made({ ready: (s, i) => s.fighters[i].own > 0 });
    const s = match();
    step(s, special);
    expect(s.fighters[0].action).toBe('idle');
    s.fighters[0].own = 1;
    s.fighters[0].specialCooldown = 100;
    step(s);
    step(s, special);
    expect(s.fighters[0]).toMatchObject({ action: 'attack', move: 'special' });
  });

  it('rolls at its own length and price, and out of it into an attack', () => {
    made({ roll: { ticks: 22, cost: 0, attackFrom: 18 } });
    const s = match(3);
    const [f] = s.fighters;
    f.guardStamina = 0;
    f.guardBroken = true;
    run(s, 2, input({ guard: true }));
    step(s, input({ guard: true, moveZ: 1 }));
    expect(f.action).toBe('roll');
    run(s, 15, input({ guard: true }));
    step(s, input({ attack: true }));
    expect(f.action).toBe('roll');
    run(s, 2);
    expect(f).toMatchObject({ action: 'attack', move: 'light1' });
  });
});
