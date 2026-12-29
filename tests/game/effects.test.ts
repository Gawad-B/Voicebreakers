import { Vector3 } from 'three';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import type { ArenaView, Fx, FxKind, SfxId } from '../../src/core/contracts';
import type { GameEvent, HitStrength, MatchState, MoveSlot } from '../../src/core/types';
import { createEffects } from '../../src/game/effects';
import { ROSTER } from '../../src/game/roster';
import type { Sound } from '../../src/game/sound';
import { createCallouts } from '../../src/ui/hud/callouts';
import { newMatch } from '../sim/helpers';
import { fakeCast } from './fakeCast';

interface Burst { kind: FxKind; at: number[]; dir: number[]; scale: number; color: number | undefined }

/** Tamsin at (-1, 0, 0) against Juno at (1, 0, 0), on a floor that is wet or dry. */
function setUp(wet = 0) {
  const log: string[] = [];
  const bursts: Burst[] = [];
  const sounds: [SfxId, number][] = [];
  const shakes: number[] = [];
  const ripples: number[][] = [];
  const shaken: number[] = [];
  const fx = {
    burst: (kind: FxKind, at: Vector3, opts?: { dir?: Vector3; scale?: number; color?: number }) => {
      log.push(`burst ${kind}`);
      bursts.push({ kind, at: at.toArray(), dir: opts?.dir?.toArray() ?? [], scale: opts?.scale ?? 1, color: opts?.color });
    },
  };
  const actor = (id: string) => ({ model: { leaveAfterimage: (seconds: number) => { log.push(`afterimage ${id} ${seconds}`); } } });
  const effects = createEffects({
    fx: fx as unknown as Fx,
    sound: { play: (id: SfxId, rate = 1) => { sounds.push([id, rate]); } } as unknown as Sound,
    arena: { wetness: () => wet, ripple: (x: number, z: number, strength: number) => { ripples.push([x, z, strength]); } } as unknown as ArenaView,
    cast: fakeCast({ tamsin: actor('tamsin'), juno: actor('juno') }),
    tremble: (who) => shaken.push(who),
  });
  const s: MatchState = newMatch();
  Object.assign(s.fighters[0], { x: -1, z: 0 });
  Object.assign(s.fighters[1], { x: 1, z: 0 });
  const play = Object.assign((e: GameEvent): void => effects.play(e, s, (strength) => shakes.push(strength)), {
    watch: (shake: (strength: number) => void) => effects.watch(s, shake),
    reset: () => effects.reset(),
  });
  return { s, play, log, bursts, sounds, shakes, ripples, shaken };
}

const hit = (strength: HitStrength, move: MoveSlot = 'light1', by: 0 | 1 = 0, counter = false): GameEvent =>
  ({ type: 'hit', by, on: by === 0 ? 1 : 0, move, strength, damage: 1, counter, x: 0, y: 1, z: 0 });
const kinds = (bursts: readonly Burst[]): FxKind[] => bursts.map((b) => b.kind);

describe('a hit', () => {
  it.each<[HitStrength, FxKind[], SfxId, number]>([
    ['light', ['impactLight'], 'cutLight', 0.22],
    ['heavy', ['impactHeavy', 'spark'], 'cutHeavy', 0.55],
    ['launch', ['impactHeavy', 'ring', 'chips'], 'hitLaunch', 1],
  ])('of strength %s bursts and sounds by it', (strength, bursts, sfx, shake) => {
    const t = setUp();
    t.play(hit(strength));
    expect(kinds(t.bursts)).toEqual(bursts);
    expect(t.sounds).toEqual([[sfx, 1]]);
    expect(t.shakes).toEqual([shake]);
  });

  it('that is heavy or launches makes the one hit tremble, a light one does not', () => {
    const t = setUp();
    t.play(hit('light'));
    expect(t.shaken).toEqual([]);
    t.play(hit('heavy'));
    t.play(hit('launch'));
    expect(t.shaken).toEqual([1, 1]);
  });

  it.each<[HitStrength, SfxId]>([['light', 'hitLight'], ['heavy', 'hitHeavy'], ['launch', 'hitLaunch']])(
    'of a fist, %s, sounds as one', (strength, sfx) => {
      const t = setUp();
      t.play(hit(strength, 'light1', 1));
      expect(t.sounds[0]![0]).toBe(sfx);
    });

  it('that counters sounds on top, shakes a third more, at most 1, and rings at the point of contact', () => {
    const t = setUp();
    t.play(hit('light', 'light1', 0, true));
    expect(t.sounds).toEqual([['cutLight', 1], ['counter', 1]]);
    expect(t.shakes[0]).toBeCloseTo(0.22 * 4 / 3, 6);
    expect(kinds(t.bursts)).toEqual(['impactLight', 'ring']);
    expect(t.bursts[1]!.at).toEqual([0, 1, 0]);
    t.bursts.length = 0;
    t.play(hit('launch', 'light4', 0, true));
    expect(t.shakes[1]).toBe(1);
    expect(t.bursts.filter((b) => b.kind === 'ring').map((b) => b.at)).toEqual([[0, 1, 0], [0, 1, 0]]);
  });

  it('sounds higher with every hit of a combo, 12% in all', () => {
    const t = setUp();
    for (const hits of [1, 2, 5, 12, 20]) {
      t.s.fighters[0].comboHits = hits;
      t.play(hit('light'));
    }
    [1, 1.012, 1.048, 1.12, 1.12].forEach((rate, i) => expect(t.sounds[i]![1]).toBeCloseTo(rate, 6));
  });

  it('bursts smaller from the fifth hit, down to 0.7', () => {
    const t = setUp();
    for (const hits of [4, 5, 7, 20]) {
      t.s.fighters[0].comboHits = hits;
      t.play(hit('light'));
    }
    [0.9, 0.9 * 0.925, 0.9 * 0.775, 0.9 * 0.7].forEach((scale, i) => expect(t.bursts[i]!.scale).toBeCloseTo(scale, 6));
  });

  it('breaks chips from the floor when it launches or slams someone low on it', () => {
    const t = setUp();
    t.play(hit('launch'));
    t.play(hit('heavy', 'slam'));
    expect(kinds(t.bursts).filter((k) => k === 'chips')).toHaveLength(2);
    t.bursts.length = 0;
    t.s.fighters[1].y = 2;
    t.play(hit('heavy', 'slam'));
    t.play(hit('heavy'));
    expect(kinds(t.bursts)).not.toContain('chips');
  });

  it('of the blast goes off as a blast at the one who fired it', () => {
    const t = setUp();
    t.play(hit('launch', 'blast', 1));
    expect(t.bursts[0]).toMatchObject({ kind: 'blast', at: [1, 1, 0] });
    expect(kinds(t.bursts)).not.toContain('impactHeavy');
  });
});

describe('the other events', () => {
  it.each<[GameEvent, SfxId]>([
    [{ type: 'land', who: 0, hard: false }, 'land'],
    [{ type: 'land', who: 0, hard: true }, 'fall'],
    [{ type: 'roundStart', round: 1 }, 'announce'],
    [{ type: 'fightStart' }, 'fight'],
  ])('%o sounds as %s', (e, sfx) => {
    const t = setUp();
    t.play(e);
    expect(t.sounds).toEqual([[sfx, 1]]);
  });

  it.each<[0 | 1 | null, boolean, number[], SfxId]>([
    [1, false, [1], 'ko'], [0, true, [-1], 'bell'], [null, false, [-1, 1], 'ko'],
  ])('a round lost by %s, on time %s: a burst at the feet of the fallen, a shake and its sound', (who, onTime, at, sfx) => {
    const t = setUp();
    t.play({ type: 'roundLost', who, round: 2, onTime });
    expect(t.bursts.map((b) => [b.kind, b.at])).toEqual(at.map((x) => ['impactHeavy', [x, 0.1, 0]]));
    expect(t.sounds).toEqual([[sfx, 1]]);
    expect(t.shakes).toEqual([1]);
  });

  it('chase: its sound, dust and a thin ring at the floor', () => {
    const t = setUp();
    t.play({ type: 'chase', who: 0 });
    expect(kinds(t.bursts)).toEqual(['dust', 'ring']);
    expect(t.bursts[1]!.scale).toBeLessThan(1);
    expect(t.bursts[1]!.at).toEqual([-1, 0.05, 0]);
    expect(t.sounds).toEqual([['chase', 1]]);
  });

  it('a body falling: dust at both sides of it and none over it, whichever way it lies', () => {
    for (const facing of [0, 1, Math.PI / 2, 4]) {
      const t = setUp();
      t.s.fighters[0].facing = facing;
      t.play({ type: 'land', who: 0, hard: true });
      expect(kinds(t.bursts)).toEqual(['dust', 'dust']);
      const aside = t.bursts.map((b) => (b.at[0]! + 1) * Math.cos(facing) - b.at[2]! * Math.sin(facing));
      const along = t.bursts.map((b) => (b.at[0]! + 1) * Math.sin(facing) + b.at[2]! * Math.cos(facing));
      expect(Math.min(...aside)).toBeLessThan(-0.6);
      expect(Math.max(...aside)).toBeGreaterThan(0.6);
      for (const x of along) expect(x).toBeCloseTo(0, 6);
    }
  });

  it('bounce: its sound, dust and chips under the body, and a shake', () => {
    const t = setUp();
    t.play({ type: 'bounce', who: 1 });
    expect(kinds(t.bursts)).toEqual(['dust', 'chips']);
    expect(t.bursts[1]!.at[0]).toBe(1);
    expect(t.sounds).toEqual([['bounce', 1]]);
    expect(t.shakes).toEqual([0.6]);
  });

  it('splat: its sound, chips and dust at the wall, below the face and at both sides of the body', () => {
    const t = setUp();
    t.play({ type: 'splat', who: 1, x: 17, y: 2.1, z: 0 });
    expect(kinds(t.bursts).toSorted()).toEqual(['chips', 'dust', 'dust']);
    for (const b of t.bursts) {
      expect(b.at[0]!).toBeCloseTo(17, 6);
      expect(b.dir[0]!).toBeLessThan(-0.9);
      expect(b.at[1]!).toBeLessThanOrEqual(2.1 - 0.5);
      expect(b.scale).toBeLessThan(1.2);
    }
    const aside = t.bursts.filter((b) => b.kind === 'dust').map((b) => b.at[2]!);
    expect(aside[0]! * aside[1]!).toBeLessThan(-0.2);
    expect(t.sounds).toEqual([['splat', 1]]);
    expect(t.shakes).toEqual([0.95]);
  });

  it('slip: the afterimage first, then the burst in the fighter\'s colour at the old place', () => {
    const t = setUp();
    t.play({ type: 'slip', who: 1, x: 3, y: 0, z: 2 });
    expect(t.log).toEqual(['afterimage juno 0.35', 'burst slip']);
    expect(t.bursts[0]).toMatchObject({ at: [3, 1, 2], color: ROSTER.juno.colour });
    expect(t.sounds).toEqual([['slip', 1]]);
  });

  it.each<[MoveSlot, SfxId, boolean]>([
    ['light1', 'swingLight', false], ['heavy1', 'swingHeavy', false], ['air1', 'swingLight', true], ['slam', 'swingLight', true],
    ['special', 'pendulum', false],
  ])('swing %s', (move, sfx, higher) => {
    const t = setUp();
    t.play({ type: 'swing', who: 0, move });
    expect(t.sounds[0]![0]).toBe(sfx);
    expect(t.sounds[0]![1] > 1).toBe(higher);
  });

  it('a swing of the special that does not throw, and of the blast, have their own sounds', () => {
    const t = setUp();
    t.play({ type: 'swing', who: 1, move: 'special' });
    t.play({ type: 'swing', who: 1, move: 'blast' });
    expect(t.sounds.map(([id]) => id)).toEqual(['steamCharge', 'blast']);
  });

  it('a blast that is not of steam looks and sounds as its fighter says', () => {
    const t = setUp();
    const { juno } = ROSTER;
    ROSTER.juno = { ...juno, blast: { fx: 'ring', sfx: 'fullChord', color: 0x123456 } };
    onTestFinished(() => { ROSTER.juno = juno; });
    t.play({ type: 'swing', who: 1, move: 'blast' });
    t.play(hit('launch', 'blast', 1));
    expect(t.sounds.map(([id]) => id)).toContain('fullChord');
    expect(t.sounds.map(([id]) => id)).not.toContain('blast');
    expect(kinds(t.bursts)).not.toContain('blast');
    expect(t.bursts[0]).toMatchObject({ kind: 'ring', at: [1, 1, 0], color: 0x123456 });
  });

  it('a perfect guard shows what the parry gives back', () => {
    const t = setUp();
    t.play({ type: 'perfectGuard', who: 0, against: 1, healed: 1, x: 0, y: 1, z: 0 });
    t.play({ type: 'perfectGuard', who: 1, against: 0, healed: 0, x: 0, y: 1, z: 0 });
    expect(kinds(t.bursts)).toEqual(['perfect', 'gears', 'perfect', 'steam']);
  });

  it('and in the fighter\'s own colour where they have one', () => {
    const t = setUp();
    const { juno } = ROSTER;
    ROSTER.juno = { ...juno, perfect: { ...juno.perfect, color: 0x123456 } };
    onTestFinished(() => { ROSTER.juno = juno; });
    t.play({ type: 'perfectGuard', who: 0, against: 1, healed: 1, x: 0, y: 1, z: 0 });
    t.play({ type: 'perfectGuard', who: 1, against: 0, healed: 0, x: 0, y: 1, z: 0 });
    expect(t.bursts.map((b) => b.color)).toEqual([undefined, undefined, undefined, 0x123456]);
  });
});

describe('a wet floor', () => {
  const falls: [string, GameEvent][] = [
    ['landing', { type: 'land', who: 0, hard: false }],
    ['a body falling', { type: 'land', who: 0, hard: true }],
    ['dashing', { type: 'dash', who: 0 }],
    ['a jump', { type: 'jump', who: 0 }],
    ['a bounce', { type: 'bounce', who: 0 }],
    ['a launch from it', hit('launch', 'light4', 1)],
    ['a slam onto it', hit('heavy', 'slam', 1)],
  ];
  /** What a dry floor throws up. */
  const STONE: readonly FxKind[] = ['dust', 'chips'];

  it.each(falls)('splashes and ripples for %s', (_name, e) => {
    const t = setUp(0.8);
    t.play(e);
    expect(kinds(t.bursts)).toContain('splash');
    for (const stone of STONE) expect(kinds(t.bursts)).not.toContain(stone);
    expect(t.ripples.map(([x, z]) => [x, z])).toEqual([[-1, 0]]);
  });

  it.each(falls)('throws up a little water and less stone for %s at the edge of a puddle', (_name, e) => {
    const [dry, edge] = [setUp(0), setUp(0.5)];
    dry.play(e);
    edge.play(e);
    const stones = (t: typeof dry): Burst[] => t.bursts.filter((b) => STONE.includes(b.kind));
    expect(kinds(stones(edge))).toEqual(kinds(stones(dry)));
    expect(stones(edge).length).toBeGreaterThan(0);
    stones(edge).forEach((b, i) => expect(b.scale).toBeLessThan(stones(dry)[i]!.scale));
    expect(kinds(edge.bursts)).toContain('splash');
    expect(kinds(dry.bursts)).not.toContain('splash');
    expect(edge.ripples).toEqual([]);
  });
});

describe('the call-out of a counter hit', () => {
  it('shows "Counter" for 600 ms and not again within 2 seconds', () => {
    const shown: string[] = [];
    let now = 0;
    let lasts = 0;
    let done = (): void => {};
    const element = () => ({
      textContent: '', style: {}, classList: { add: () => {} }, setAttribute: () => {},
      appendChild: <T>(child: T): T => child,
      replaceChildren(node?: { style: { animationDuration?: string } }) {
        if (node) shown.push(node.style.animationDuration!);
      },
    });
    vi.stubGlobal('document', { createElement: element });
    vi.stubGlobal('window', { setTimeout: (run: () => void, ms: number) => { done = run; lasts = ms; return 1; }, clearTimeout: () => {} });
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const calls = createCallouts();
    const s: MatchState = newMatch();
    const at = (ms: number, counter = true): void => {
      now = ms;
      calls.onEvents([hit('light', 'light1', 0, counter)], s);
      done();
    };
    at(0, false);
    expect(shown).toEqual([]);
    at(10);
    expect([shown, lasts]).toEqual([['600ms'], 600]);
    at(2000);
    expect(shown).toHaveLength(1);
    at(2010);
    expect(shown).toHaveLength(2);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
});

describe('the new moves', () => {
  const at = { x: 0, y: 1, z: 0 };

  it.each<[GameEvent, FxKind[], SfxId, number[]]>([
    [{ type: 'sidestep', who: 0, side: 1 }, ['dust'], 'sidestep', []],
    [{ type: 'roll', who: 0, side: 1 }, ['dust'], 'roll', []],
    [{ type: 'grab', who: 0 }, [], 'grab', []],
    [{ type: 'grabbed', by: 0, on: 1, ...at }, ['ring', 'spark'], 'hold', [0.15]],
    [{ type: 'throwBreak', ...at }, ['guard', 'ring'], 'throwBreak', [0.35]],
  ])('%o bursts, sounds and shakes as it should', (e, bursts, sfx, shake) => {
    const t = setUp();
    t.play(e);
    expect(kinds(t.bursts)).toEqual(bursts);
    expect(t.sounds).toEqual([[sfx, 1]]);
    expect(t.shakes).toEqual(shake);
  });

  it('a throw lands hard, with dust along the way the body goes', () => {
    const t = setUp();
    t.play({ type: 'thrown', by: 0, on: 1, damage: 1, ...at });
    expect(kinds(t.bursts)).toEqual(['impactHeavy', 'ring', 'dust', 'dust', 'dust']);
    const dust = t.bursts.slice(2).map((b) => b.at[0]!);
    expect(dust).toEqual([...dust].sort((a, b) => a - b));
    expect(dust[0]).toBeGreaterThan(1);
    expect(t.sounds).toEqual([['throwHit', 1]]);
    expect(t.shakes).toEqual([0.8]);
    expect(t.shaken).toEqual([1]);
  });

  it('the one caught trembles', () => {
    const t = setUp();
    t.play({ type: 'grabbed', by: 1, on: 0, ...at });
    expect(t.shaken).toEqual([0]);
  });

  it('a sidestep and a roll throw up water where the floor is under it, and a sidestep leaves a faint image', () => {
    const t = setUp(1);
    t.play({ type: 'sidestep', who: 0, side: -1 });
    t.play({ type: 'roll', who: 1, side: 1 });
    expect(kinds(t.bursts)).toEqual(['splash', 'splash']);
    expect(t.ripples).toHaveLength(2);
    expect(t.log).toContain('afterimage tamsin 0.15');
  });

  it('the same move again a few ticks on throws up nothing more, and later it does', () => {
    const t = setUp();
    t.play({ type: 'roll', who: 0, side: 1 });
    t.s.tick += 3;
    t.play({ type: 'roll', who: 0, side: 1 });
    expect(t.bursts).toHaveLength(1);
    expect(t.sounds).toHaveLength(2);
    t.play({ type: 'roll', who: 1, side: 1 });
    expect(t.bursts).toHaveLength(2);
    t.s.tick += 20;
    t.play({ type: 'roll', who: 0, side: 1 });
    expect(t.bursts).toHaveLength(3);
  });
});

describe('the cues of a fighter\'s own rule', () => {
  /** Seat 0 is a made-up fighter with a cue for everything, seat 1 another with one cue only. */
  const NAMES = [
    'shot', 'shotClash', 'airJump', 'seedPlanted', 'seedSprout', 'double', 'swap', 'doubleGone', 'doubleStruck',
    'ownFull', 'ownSpent', 'tip', 'beat', 'behind', 'hover', 'glide',
  ] as const;
  const cues = Object.fromEntries(NAMES.map((name, i) => [name, { sfx: 'seed', rate: 1 + i / 100, fx: [{ kind: 'gears', scale: 2, color: i }], shake: 0.1 }]));

  function made() {
    const { ibo, quill } = ROSTER;
    ROSTER.ibo = { ...ibo, cues };
    ROSTER.quill = { ...quill, cues: { shotClash: { sfx: 'kite' } } };
    onTestFinished(() => {
      Object.assign(ROSTER, { ibo, quill });
    });
    const t = setUp();
    t.s.fighters[0].id = 'ibo';
    t.s.fighters[1].id = 'quill';
    t.s.phase = 'fight';
    const watch = (): void => t.play.watch((strength) => t.shakes.push(strength));
    return { ...t, watch };
  }

  const place = { x: 3, y: 2, z: 1 };
  const rate = (name: (typeof NAMES)[number]): number => 1 + NAMES.indexOf(name) / 100;

  it.each<[(typeof NAMES)[number], GameEvent, number[]]>([
    ['shot', { type: 'shot', who: 0, kind: 'kite' }, [-1, 1, 0]],
    ['airJump', { type: 'airJump', who: 0 }, [-1, 1, 0]],
    ['shotClash', { type: 'shotClash', winner: 0, ...place }, [3, 2, 1]],
    // Seeds in the other one are this one's doing.
    ['seedPlanted', { type: 'seedPlanted', on: 1, count: 1 }, [1, 1, 0]],
    ['seedSprout', { type: 'seedSprout', on: 1, count: 1, damage: 30, ...place }, [3, 2, 1]],
    ['double', { type: 'double', who: 0, ...place }, [3, 2, 1]],
    ['swap', { type: 'swap', who: 0, ...place }, [3, 2, 1]],
    ['doubleGone', { type: 'doubleGone', who: 0, struck: false, ...place }, [3, 2, 1]],
    ['doubleStruck', { type: 'doubleGone', who: 0, struck: true, ...place }, [3, 2, 1]],
    ['ownFull', { type: 'ownFull', who: 0 }, [-1, 1, 0]],
    ['ownSpent', { type: 'ownSpent', who: 0 }, [-1, 1, 0]],
  ])('%s is thrown, heard and shaken at its place', (name, event, at) => {
    const t = made();
    t.play(event);
    expect(t.bursts).toMatchObject([{ kind: 'gears', at, scale: 2, color: NAMES.indexOf(name) }]);
    expect(t.sounds).toEqual([['seed', rate(name)]]);
    expect(t.shakes).toEqual([0.1]);
  });

  it('a clash nobody has won yet sounds as the first fighter\'s, a won one as the winner\'s', () => {
    const t = made();
    t.play({ type: 'shotClash', winner: null, ...place });
    t.play({ type: 'shotClash', winner: 1, ...place });
    expect(t.sounds.map(([id]) => id)).toEqual(['seed', 'kite']);
  });

  it('an accent comes on top of the ordinary hit, at the place of the blow', () => {
    const t = made();
    for (const accent of ['tip', 'beat', 'behind'] as const) {
      t.bursts.length = t.sounds.length = 0;
      t.play({ ...hit('launch'), accent, x: 3, y: 2, z: 1 } as GameEvent);
      expect(t.bursts.at(-1)).toMatchObject({ kind: 'gears', at: [3, 2, 1] });
      expect(t.sounds.map(([id]) => id)).toEqual([expect.any(String), 'seed']);
      expect(t.sounds[1]![1]).toBe(rate(accent));
    }
  });

  it('a gauge that fills with a blow is heard after it, and alone at once', () => {
    const t = made();
    t.s.tick = 100;
    t.play({ type: 'ownFull', who: 0 });
    expect(t.sounds).toHaveLength(1);
    t.sounds.length = t.bursts.length = 0;
    t.s.tick = 200;
    t.play(hit('light'));
    t.play({ type: 'ownSpent', who: 0 });
    expect(t.sounds).toHaveLength(1);
    // What is seen does not wait.
    expect(t.bursts.at(-1)!.kind).toBe('gears');
    for (t.s.tick = 201; t.sounds.length === 1; t.s.tick++) t.watch();
    expect(t.s.tick - 201).toBeGreaterThan(4);
    expect(t.s.tick - 201).toBeLessThan(15);
    expect(t.sounds[1]).toEqual(['seed', rate('ownSpent')]);
    t.watch();
    expect(t.sounds).toHaveLength(2);
  });

  it('hover and glide are told once, when a fighter goes into them from something else', () => {
    const t = made();
    const act = (action: 'jump' | 'hover' | 'glide'): void => {
      t.s.fighters[0].action = action;
      t.watch();
    };
    for (const action of ['jump', 'hover', 'hover', 'glide', 'jump', 'hover'] as const) act(action);
    expect(t.sounds.map(([, r]) => r)).toEqual([rate('hover'), rate('glide'), rate('hover')]);
    expect(t.bursts[0]!.at).toEqual([-1, 1, 0]);
  });

  it.each(['intro', 'ultCinematic'] as const)('nothing is told of what a fighter did before %s', (cut) => {
    const t = made();
    t.watch();
    t.s.phase = cut;
    t.s.fighters[0].action = 'hover';
    t.watch();
    t.s.phase = 'fight';
    t.watch();
    expect(t.sounds).toEqual([]);
  });

  it('after a reset the first look tells nothing either', () => {
    const t = made();
    t.watch();
    t.play.reset();
    t.s.fighters[0].action = 'glide';
    t.watch();
    expect(t.sounds).toEqual([]);
  });

  it('an event without a cue is silent', () => {
    const t = made();
    for (const e of [
      { type: 'shot', who: 1, kind: 'wave' }, { type: 'ownFull', who: 1 }, { type: 'seedPlanted', on: 0, count: 1 },
    ] as const) t.play(e);
    expect([t.sounds, t.bursts, t.shakes]).toEqual([[], [], []]);
  });
});
