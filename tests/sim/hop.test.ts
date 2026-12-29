import { describe, expect, it } from 'vitest';
import type { InputFrame } from '../../src/core/types';
import { startAttack } from '../../src/sim/actions';
import { startChase } from '../../src/sim/chase';
import { DT, GRAVITY, JUMP_SPEED, SHORT_HOP_HEIGHT } from '../../src/sim/constants';
import { createCpu, cpuInput } from '../../src/sim/cpu';
import { fight, input, run, step } from './helpers';

const jump = input({ jump: true });

/** Heights of player 0 over a jump, with the button held for the first `held` ticks. */
function heights(held: number, press: Partial<InputFrame> = {}): number[] {
  const s = fight({}, 10);
  const out: number[] = [];
  for (let t = 0; t < 60; t++) {
    step(s, t < held ? input({ jump: true, ...press }) : input());
    out.push(s.fighters[0].y);
  }
  return out;
}

describe('short hop', () => {
  it('is the full jump, tick for tick, while jump is held past the fifth tick', () => {
    let y = 0;
    let vy = JUMP_SPEED;
    const full = heights(60);
    for (const at of full.slice(0, 30)) {
      vy -= GRAVITY * DT;
      y = Math.max(0, y + vy * DT);
      expect(at).toBeCloseTo(y, 10);
    }
    expect(Math.max(...full)).toBeGreaterThan(1.4);
    // Held on the press tick and the five after it.
    expect(heights(6)).toEqual(full);
    expect(heights(7)).toEqual(full);
  });

  it('tops out at 0.75 m when let go within 5 ticks', () => {
    for (let held = 1; held <= 5; held++) expect(Math.max(...heights(held))).toBeCloseTo(SHORT_HOP_HEIGHT, 1);
  });

  it('spends about two thirds of the time in the air', () => {
    const air = (list: number[]): number => list.filter((y) => y > 0).length;
    expect(air(heights(1)) / air(heights(60))).toBeGreaterThan(0.6);
    expect(air(heights(1)) / air(heights(60))).toBeLessThan(0.8);
  });

  it('hops when a remembered press starts the jump after the button is up', () => {
    const s = fight({}, 10);
    const [me] = s.fighters;
    startAttack(me, 'light1');
    me.actionTick = 20;
    step(s, jump);
    let top = 0;
    for (let t = 0; t < 60; t++) {
      step(s);
      top = Math.max(top, me.y);
    }
    expect(top).toBeCloseTo(SHORT_HOP_HEIGHT, 1);
  });

  it('keeps the air attack and stays low when one is thrown on the way', () => {
    const s = fight({}, 10);
    const [me] = s.fighters;
    step(s, jump);
    step(s, input({ jump: true, attack: true }));
    expect(me.move).toBe('air1');
    let top = 0;
    for (let t = 0; t < 60; t++) {
      step(s);
      top = Math.max(top, me.y);
    }
    expect(top).toBeCloseTo(SHORT_HOP_HEIGHT, 1);
  });

  it('never cuts a chase', () => {
    const s = fight({}, 2);
    const [me, foe] = s.fighters;
    foe.action = 'launched';
    foe.y = 2;
    startChase(s, 0);
    const vy = me.vy;
    step(s);
    expect(me.vy).toBeCloseTo(vy - GRAVITY * DT, 10);
  });

  it('is not what the computer does when its remembered jump comes late', () => {
    const s = fight({ controllers: ['cpu', 'human'] }, 10);
    const [me] = s.fighters;
    const brain = createCpu('hard', 3);
    const out = input();
    startAttack(me, 'light1');
    me.actionTick = 20;
    brain.heldJump = true;
    me.jumpAt = s.clock;
    let top = 0;
    for (let t = 0; t < 60; t++) {
      cpuInput(brain, s, 0, out);
      // Only the jump button is looked at.
      step(s, input({ jump: out.jump }));
      top = Math.max(top, me.y);
    }
    expect(top).toBeGreaterThan(1.4);
    run(s, 1);
  });
});
