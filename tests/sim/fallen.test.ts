/** Nothing touches someone who has lost a round, from the fall until they stand and their safe ticks are over. */
import { describe, expect, it } from 'vitest';
import type { Controller, GameEvent, InputFrame, PlayerIndex, UltSignal } from '../../src/core/types';
import { enter, isDowned, isTouchable } from '../../src/sim/actions';
import {
  ARENA_RADIUS, BUFFER_TICKS, DASH_SAFE_FROM, DASH_SAFE_TO, FIGHTER_RADIUS, GETUP_TICKS, RISE_SAFE_TICKS, TICKS_PER_SECOND,
  TOUCH_DISTANCE,
} from '../../src/sim/constants';
import { FIGHTERS } from '../../src/sim/fighters';
import { copyMatch } from '../../src/sim/match';
import { other, type SimFighter, type SimMatch } from '../../src/sim/state';
import { fight, input, of, run, step, type Options } from './helpers';

const SEATS = [0, 1] as const;
const LIMIT = ARENA_RADIUS - FIGHTER_RADIUS;
/** Both asked for at once and at full loudness: the window is over on the tick after it opens. */
const SHOWN: UltSignal = { sign: true, shout: true, shoutPower: 1 };

const bars = (options: Options = {}, gap = 3): SimMatch => fight({ healthBars: 2, ...options }, gap);
const go = (s: SimMatch, i: PlayerIndex, frame: InputFrame, rest = input(), signal: UltSignal | null = null): GameEvent[] =>
  step(s, ...(i === 0 ? [frame, rest] as const : [rest, frame] as const), signal);
const gap = (s: SimMatch): number => Math.hypot(s.fighters[0].x - s.fighters[1].x, s.fighters[0].z - s.fighters[1].z);

/** Takes `i` out of health and steps once. */
function drop(s: SimMatch, i: PlayerIndex): GameEvent[] {
  s.fighters[i].hp = 0;
  return step(s);
}

/** Whether they are still out of reach by a lost round. */
const spared = (f: SimFighter): boolean => isDowned(f) || f.invulnerable > 0;

/** Steps until they stand, on the first of their safe ticks. */
function stand(s: SimMatch, i: PlayerIndex): SimFighter {
  const f = s.fighters[i];
  for (let k = 0; k < 400 && isDowned(f); k++) step(s);
  expect([f.action, f.invulnerable]).toEqual(['idle', RISE_SAFE_TICKS]);
  return f;
}

describe('an ultimate and someone who has lost the round', () => {
  it.each<Controller>(['human', 'cpu'])('opens nothing, costs nothing and hurts nobody for a %s, at any moment until their safety is over', (who) => {
    const options: Options = { controllers: [who, who] };
    for (const i of SEATS) {
      const s = bars(options);
      const t = bars(options);
      drop(s, other(i));
      s.fighters[i].meter = 100;
      let moments = 0;
      for (; spared(s.fighters[other(i)]); moments++) {
        copyMatch(s, t);
        const events = go(t, i, input({ ult: true }), input(), SHOWN);
        // Nor does the press wait for the safety to be over.
        for (let k = 0; k < 15; k++) events.push(...go(t, i, input(), input(), SHOWN));
        const [me, foe] = [t.fighters[i], t.fighters[other(i)]];
        const label = `seat ${i}, ${moments} ticks after the fall`;
        expect(events.filter((e) => e.type.startsWith('ult')), label).toEqual([]);
        expect([t.phase, t.ult, me.meter, foe.hp], label).toEqual(['fight', null, 100, foe.maxHp]);
        step(s);
      }
      expect(moments).toBeGreaterThan(120);
      // And from then on it is there again.
      go(s, i, input({ ult: true }));
      expect(s.phase).toBe(who === 'cpu' ? 'ultOpener' : 'ultWindow');
    }
  });

  it('ends the wind-up when the other falls, and leaves the meter full', () => {
    for (const i of SEATS) {
      for (const both of [false, true]) {
        const s = bars({ controllers: ['cpu', 'cpu'] }, 6);
        const [me, foe] = [s.fighters[i], s.fighters[other(i)]];
        me.meter = 100;
        go(s, i, input({ ult: true }));
        run(s, 5);
        expect(s.phase).toBe('ultOpener');
        expect(me.meter).toBeLessThan(1);
        if (both) me.hp = 0;
        const events = drop(s, other(i));
        expect(of(events, 'roundLost')).toMatchObject([{ who: both ? null : other(i) }]);
        expect(s).toMatchObject({ phase: 'fight', ult: null });
        expect([me.action, me.meter]).toEqual([both ? 'launched' : 'idle', 100]);
        events.push(...run(s, 60));
        expect(events.filter((e) => e.type.startsWith('ult') || e.type === 'meterFull'), `seat ${i}`).toEqual([]);
        expect([me.meter, foe.hp]).toEqual([100, foe.maxHp]);
      }
    }
  });

  it('is spent when its owner falls while winding it up', () => {
    for (const i of SEATS) {
      const s = bars({ controllers: ['cpu', 'cpu'] }, 6);
      s.fighters[i].meter = 100;
      go(s, i, input({ ult: true }));
      drop(s, i);
      expect(s).toMatchObject({ phase: 'fight', ult: null });
      expect(s.fighters[i].meter).toBeLessThan(1);
    }
  });
});

describe('the safe ticks after getting up from a lost round', () => {
  /** What to press, tick by tick: a step needs its guard first. */
  const ways: [string, InputFrame[]][] = [
    ['a dash', [input({ dash: true })]],
    ['a sidestep', [input({ guard: true }), input({ guard: true, moveX: 1 })]],
    ['a roll', [input({ guard: true }), input({ guard: true, moveZ: 1 })]],
  ];

  it.each(ways)('are no fewer for %s, whenever it comes', (_name, presses) => {
    for (const i of SEATS) {
      const s = bars();
      const t = bars();
      drop(s, i);
      stand(s, i);
      for (let at = 0; at < RISE_SAFE_TICKS - presses.length; at++) {
        copyMatch(s, t);
        const f = t.fighters[i];
        for (const press of presses) go(t, i, press);
        expect(['dash', 'sidestep', 'roll'], `${at}`).toContain(f.action);
        let safe = at + presses.length;
        for (; f.invulnerable > 0 && safe < 200; safe++) step(t);
        expect(safe, `seat ${i}, pressed after ${at}`).toBeGreaterThanOrEqual(RISE_SAFE_TICKS);
        step(s);
      }
    }
  });

  it('are the dash\'s own again for one begun at their very end', () => {
    const s = bars();
    drop(s, 0);
    const f = stand(s, 0);
    run(s, RISE_SAFE_TICKS - 1);
    go(s, 0, input({ dash: true }));
    let safe = 0;
    for (let k = 0; k < 30; k++) {
      if (f.invulnerable > 0) safe++;
      step(s);
    }
    expect(safe).toBe(DASH_SAFE_TO - DASH_SAFE_FROM + 1);
  });
});

describe('what is pressed on the floor after a lost round', () => {
  const buttons: [string, InputFrame, string][] = [
    ['attack', input({ attack: true }), 'attack'],
    ['heavy', input({ heavy: true }), 'attack'],
    ['special', input({ special: true }), 'attack'],
    ['throw', input({ attack: true, guard: true }), 'grab'],
  ];

  it.each(buttons)('is forgotten, and counts at once when they stand: %s', (_name, press, action) => {
    for (const i of SEATS) {
      const s = bars();
      const t = bars();
      drop(s, i);
      const f = s.fighters[i];
      while (f.action !== 'getup' || f.actionTick < GETUP_TICKS - BUFFER_TICKS - 2) step(s);
      for (; isDowned(f); step(s)) {
        copyMatch(s, t);
        const g = t.fighters[i];
        go(t, i, press);
        while (isDowned(g)) step(t);
        const label = `seat ${i}, on tick ${f.actionTick} of getting up`;
        expect(g.invulnerable, label).toBe(RISE_SAFE_TICKS);
        for (let k = 0; k < RISE_SAFE_TICKS; k++) {
          expect(['attack', 'grab'], label).not.toContain(g.action);
          expect(isTouchable(g), label).toBe(false);
          step(t);
        }
      }
      go(s, i, press);
      expect([f.action, f.invulnerable]).toEqual([action, 0]);
    }
  });

  it('counts for the ultimate, as after an ordinary knock-down', () => {
    for (const i of SEATS) {
      for (let at = GETUP_TICKS - 12; at < GETUP_TICKS; at++) {
        // How long after the press the window opens, -1 if it does not.
        const [lost, ordinary] = [true, false].map((out) => {
          const s = bars();
          const f = s.fighters[i];
          if (out) drop(s, i);
          else enter(f, 'down');
          while (f.action !== 'getup' || f.actionTick < at) step(s);
          f.meter = 100;
          go(s, i, input({ ult: true }));
          for (let k = 1; k <= 15; k++) {
            step(s);
            if (s.phase === 'ultWindow') return k;
          }
          return -1;
        });
        const label = `seat ${i}, on tick ${at} of getting up`;
        expect(lost, label).toBe(ordinary);
        if (at >= GETUP_TICKS - 10) expect(lost, label).toBe(GETUP_TICKS - at);
      }
    }
  });

  it('is still remembered after an ordinary knock-down', () => {
    const s = bars();
    const f = s.fighters[0];
    enter(f, 'getup');
    f.actionTick = GETUP_TICKS - 5;
    go(s, 0, input({ attack: true }));
    run(s, 4);
    expect(f.action).toBe('attack');
  });
});

describe('the body of someone who has lost a round', () => {
  /** Lays `i` down at `x`, `z` with the other `off` metres to that side, after a lost round or an ordinary fall. */
  function lay(i: PlayerIndex, x: number, z: number, offX: number, offZ: number, lost = true): [SimMatch, SimFighter, SimFighter] {
    const s = bars();
    const [me, foe] = [s.fighters[i], s.fighters[other(i)]];
    if (lost) {
      drop(s, i);
      while (me.action === 'launched') step(s);
    } else enter(me, 'down');
    Object.assign(me, { x, z, vx: 0, vz: 0 });
    Object.assign(foe, { x: x + offX, z: z + offZ, vx: 0, vz: 0 });
    return [s, me, foe];
  }

  it('stays where it is, whoever walks, dashes or falls into it, and the other ends up beside it', () => {
    for (const i of SEATS) {
      for (let k = 0; k < 8; k++) {
        const [x, z] = [Math.sin((k * Math.PI) / 4), Math.cos((k * Math.PI) / 4)];
        for (const press of [input(), input({ dash: true }), input({ jump: true })]) {
          const [s, me, foe] = lay(i, 1, 2, -x * 1.5, -z * 1.5);
          const [atX, atZ] = [me.x, me.z];
          let nearest = Infinity;
          for (let t = 0; isDowned(me) && t < 200; t++) {
            go(s, other(i), { ...press, dash: press.dash && t % 40 === 0, moveX: x, moveZ: z });
            if (!isDowned(me)) break;
            expect(Math.hypot(me.x - atX, me.z - atZ), `seat ${i}, from ${k}`).toBeLessThan(1e-9);
            nearest = Math.min(nearest, gap(s));
          }
          expect(nearest).toBeGreaterThanOrEqual(TOUCH_DISTANCE - 1e-9);
          expect(nearest).toBeLessThan(TOUCH_DISTANCE + 0.2);
          expect(Math.hypot(foe.x, foe.z)).toBeLessThanOrEqual(LIMIT + 1e-9);
        }
      }
    }
  });

  it('lets go of whoever is inside it by no more than 0.2 m a tick, and leaves nobody in it or outside the court at the wall', () => {
    // Pressed outward as well, against the wall behind the body.
    for (const press of [input(), input({ moveX: 0.6, moveZ: 0.8 })]) {
      for (const i of SEATS) {
        for (const from of [0, 5, LIMIT, LIMIT - 0.3, LIMIT - TOUCH_DISTANCE]) {
          for (let k = 0; k < 24; k++) {
            for (const off of [0, 0.2, 0.6, 0.85]) {
              const turn = (k * Math.PI) / 12;
              const [s, me, foe] = lay(i, from * 0.6, from * 0.8, Math.sin(turn) * off, Math.cos(turn) * off);
              const [atX, atZ] = [me.x, me.z];
              const own = press.moveX === 0 ? 0 : FIGHTERS[foe.id].runSpeed / TICKS_PER_SECOND;
              const label = `seat ${i}, ${from.toFixed(2)} out, ${k}, ${off}`;
              // Put outside the court by this test, they are first brought back into it.
              const out = Math.max(1, Math.hypot(foe.x, foe.z) / LIMIT);
              let [x, z] = [foe.x / out, foe.z / out];
              for (let t = 1; t <= 10; t++) {
                go(s, other(i), press);
                expect(Math.hypot(me.x - atX, me.z - atZ), label).toBeLessThan(1e-9);
                expect(Math.hypot(foe.x - x, foe.z - z), `${label}, tick ${t}`).toBeLessThanOrEqual(0.2 + own + 1e-9);
                expect(Math.hypot(foe.x, foe.z), label).toBeLessThanOrEqual(LIMIT + 1e-9);
                if (t >= 6) expect(gap(s), `${label}, tick ${t}`).toBeGreaterThanOrEqual(TOUCH_DISTANCE - 1e-9);
                [x, z] = [foe.x, foe.z];
              }
            }
          }
        }
      }
    }
  });

  it('holds nobody whose roll ends on it, however near they are to standing', () => {
    let inside = 0;
    for (const i of SEATS) {
      for (const from of [2.6, 3, 3.4, 3.8, 4.2]) {
        // The roll is over from well before to just after they stand.
        for (let wait = 40; wait < 60; wait++) {
          const [s, me, foe] = lay(i, 0, 0, 0, -from);
          for (let t = 0; t < wait; t++) step(s);
          go(s, other(i), input({ guard: true }));
          go(s, other(i), input({ guard: true, moveZ: 1 }));
          expect(foe.action).toBe('roll');
          const label = `seat ${i}, from ${from}, after ${wait}`;
          for (let past = 0; past < 8;) {
            const { x, z } = foe;
            step(s);
            if (foe.action === 'roll') continue;
            past++;
            if (isDowned(me)) {
              expect(Math.hypot(me.x, me.z), label).toBeLessThan(1e-9);
              expect(Math.hypot(foe.x - x, foe.z - z), label).toBeLessThanOrEqual(0.2 + 1e-9);
              if (gap(s) < TOUCH_DISTANCE - 1e-9) inside++;
            } else expect(gap(s), label).toBeGreaterThanOrEqual(TOUCH_DISTANCE - 1e-9);
          }
          expect(gap(s), label).toBeGreaterThanOrEqual(TOUCH_DISTANCE - 1e-9);
        }
      }
    }
    expect(inside).toBeGreaterThan(0);
  });

  it('is parted by halves as ever after an ordinary knock-down, or when both have lost', () => {
    const [s, me] = lay(0, 1, 2, 0, 0.5, false);
    step(s);
    expect(me.z).toBeCloseTo(2 - (TOUCH_DISTANCE - 0.5) / 2, 3);

    const t = bars();
    const [a, b] = t.fighters;
    a.hp = b.hp = 0;
    step(t);
    while (a.action === 'launched' || b.action === 'launched') step(t);
    Object.assign(a, { x: 0, z: 0 });
    Object.assign(b, { x: 0, z: 0.5 });
    step(t);
    expect(gap(t)).toBeGreaterThanOrEqual(TOUCH_DISTANCE - 1e-9);
    expect(a.z).toBeCloseTo(-b.z + 0.5, 6);
  });
});
