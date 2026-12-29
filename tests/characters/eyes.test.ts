import { describe, expect, it } from 'vitest';
import type { Look } from '../../src/characters/faceTexture';
import { EyeClock } from '../../src/characters/model';

const DT = 1 / 60;

/** Numbers that look like chance and are the same every time. */
function made(seed: number): () => number {
  let n = seed;
  return () => {
    n = (n * 48271) % 2147483647;
    return n / 2147483647;
  };
}

interface Span { from: number; to: number; look: number }

/** Ten minutes of eyes: when they were shut and when they looked aside. `side` is where the camera is. */
function watch(seed: number, darting: (seconds: number) => boolean, side: (seconds: number) => Look = () => 1) {
  const eyes = new EyeClock(made(seed));
  const shut: Span[] = [];
  const aside: Span[] = [];
  let wasShut = false;
  let was = 0;
  let changes = 0;
  let told = 0;
  for (let i = 1; i <= 600 * 60; i++) {
    const t = i * DT;
    if (eyes.update(DT, darting(t), side(t))) told++;
    if (eyes.blinking !== wasShut || eyes.look !== was) changes++;
    if (eyes.blinking && !wasShut) shut.push({ from: t, to: t, look: 0 });
    if (!eyes.blinking && wasShut) shut[shut.length - 1]!.to = t;
    if (eyes.look !== was) {
      if (was !== 0) aside[aside.length - 1]!.to = t;
      if (eyes.look !== 0) aside.push({ from: t, to: t, look: eyes.look });
    }
    expect(eyes.blinking && eyes.look !== 0).toBe(false);
    if (!darting(t)) expect(eyes.look).toBe(0);
    if (eyes.look !== 0 && side(t) !== 0) expect(eyes.look).toBe(side(t));
    wasShut = eyes.blinking;
    was = eyes.look;
  }
  expect(told).toBe(changes);
  return { shut, aside };
}

const gaps = (spans: readonly Span[]): number[] => spans.slice(1).map((s, i) => s.from - spans[i]!.from);

describe('the eyes of one who waits', () => {
  const { shut, aside } = watch(7, () => true);

  it('blink every 2.5 to 5 s, now and then twice in a row and never three times', () => {
    const all = gaps(shut);
    const second = all.filter((g) => g < 1);
    for (const g of all) {
      if (g >= 1) expect(g).toBeGreaterThan(2.5 - 2 * DT);
      if (g >= 1) expect(g).toBeLessThan(5 + 2 * DT);
      else expect(g).toBeLessThan(0.35);
    }
    expect(second.length).toBeGreaterThan(5);
    expect(second.length).toBeLessThan(all.length / 3);
    all.forEach((g, i) => expect(g < 1 && all[i + 1]! < 1).toBe(false));
    for (const s of shut) expect(s.to - s.from).toBeLessThan(0.15);
  });

  it('dart to the camera for 0.4 to 1.2 s every 2 to 6 s, and back', () => {
    expect(aside.length).toBeGreaterThan(80);
    for (const s of aside.slice(0, -1)) {
      expect(s.to - s.from).toBeGreaterThan(0.4 - 2 * DT);
      expect(s.to - s.from).toBeLessThan(1.2 + 2 * DT);
    }
    aside.slice(1).forEach((s, i) => {
      expect(s.from - aside[i]!.to).toBeGreaterThan(2 - 2 * DT);
      // A blink that is due goes first.
      expect(s.from - aside[i]!.to).toBeLessThan(6.8);
    });
    expect(aside.every((s) => s.look === 1)).toBe(true);
  });

  it('go to the side the camera is on, come back when it changes over, and wait while it is straight ahead', () => {
    const there = watch(7, () => true, (t) => (t % 40 < 20 ? -1 : 1)).aside;
    for (const side of [-1, 1]) expect(there.filter((s) => s.look === side).length).toBeGreaterThan(20);
    const passing = watch(7, () => true, (t) => (t % 40 < 20 ? 0 : 1)).aside;
    expect(passing.length).toBeGreaterThan(20);
    for (const s of passing) expect(s.from % 40).toBeGreaterThan(20 - DT);
    expect(watch(7, () => true, () => 0).aside).toEqual([]);
  });

  it('never dart while they may not, and take it up again after', () => {
    const fitful = watch(11, (t) => t % 20 < 10);
    expect(fitful.aside.length).toBeGreaterThan(20);
    expect(watch(11, () => false).aside).toEqual([]);
  });

  it('are the same for the same numbers', () => {
    expect(watch(3, () => true)).toEqual(watch(3, () => true));
  });
});
