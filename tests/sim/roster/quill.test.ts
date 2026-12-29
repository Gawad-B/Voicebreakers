/** Quill's own rules, and the computer that plays them. */
import { describe, expect, it } from 'vitest';
import type { FighterId, GameEvent, InputFrame, MoveSlot, PlayerIndex } from '../../../src/core/types';
import { enter, startAttack } from '../../../src/sim/actions';
import { ARENA_RADIUS, FIGHTER_RADIUS, JUMP_SPEED } from '../../../src/sim/constants';
import { createCpu, cpuInput } from '../../../src/sim/cpu';
import { FIGHTERS } from '../../../src/sim/fighters';
import { blankProjectile, type SimMatch } from '../../../src/sim/state';
import {
  AIR_DASH_LENGTH, AIR_JUMP_SPEED, BEHIND_HOLD, GLIDE_FALL, GLIDE_SPEED, KITE_BACK_TICKS, KITE_GAP, KITE_RADIUS, KITE_RANGE,
  KITE_SPEED, KITE_TURN,
} from '../../../src/sim/traits/quill';
import { fight, input, newMatch, of, run, step, until } from '../helpers';

const SEATS: readonly PlayerIndex[] = [0, 1];
const jump = input({ jump: true });
const dash = input({ dash: true });
const attack = input({ attack: true });
const special = input({ special: true });
const guard = input({ guard: true });
const slip = input({ slip: true });

interface Pair { s: SimMatch; me: SimMatch['fighters'][number]; foe: SimMatch['fighters'][number]; seat: PlayerIndex }

/** Quill in `seat`, facing Tamsin (or another) `gap` metres away. */
function match(gap = 8, seat: PlayerIndex = 0, other: FighterId = 'tamsin'): Pair {
  const s = fight({ fighters: seat === 0 ? ['quill', other] : [other, 'quill'] }, gap);
  return { s, me: s.fighters[seat], foe: s.fighters[seat === 0 ? 1 : 0], seat };
}

/** Steps with Quill's buttons and the foe's, whatever the seat. */
function act({ s, seat }: Pair, mine = input(), theirs = input()): GameEvent[] {
  return seat === 0 ? step(s, mine, theirs) : step(s, theirs, mine);
}

function hold(p: Pair, ticks: number, mine = input(), theirs = input()): GameEvent[] {
  const events: GameEvent[] = [];
  for (let k = 0; k < ticks; k++) events.push(...act(p, mine, theirs));
  return events;
}

/** A full jump, `ticks` ticks on, with the button let go again. */
function aloft(p: Pair, ticks = 14): void {
  hold(p, 8, jump);
  hold(p, ticks - 8);
}

/** Puts Quill in the air under no one's blow. */
function lift(p: Pair, y: number): void {
  enter(p.me, 'fall');
  p.me.y = y;
  p.me.vy = 0;
}

const kites = (s: SimMatch) => s.projectiles.filter((k) => k.kind === 'kite');

describe('the dancer', () => {
  it('has 880 health, runs at 7.4, reaches 2.0 and hits a little under Tamsin', () => {
    expect([FIGHTERS.quill.maxHp, FIGHTERS.quill.runSpeed, FIGHTERS.quill.moves.light1!.reach]).toEqual([880, 7.4, 2]);
    let mine = 0;
    let hers = 0;
    for (const [slot, def] of Object.entries(FIGHTERS.tamsin.moves)) {
      if (slot === 'special' || slot === 'ultOpener') continue;
      mine += FIGHTERS.quill.moves[slot as 'light1']!.damage;
      hers += def.damage;
    }
    expect(mine / hers).toBeGreaterThan(0.8);
    expect(mine / hers).toBeLessThan(0.97);
  });

  it('strikes a fourth time in the air, and then slams', () => {
    expect(FIGHTERS.quill.routes.air3!.light).toBe('air4');
    expect(FIGHTERS.quill.routes.air4).toEqual({ light: 'slam', heavy: 'slam' });
    expect(FIGHTERS.quill.moves.air4).toBeDefined();
  });

  it('has six combos under the names of the design, none of which needs a wall', () => {
    expect(FIGHTERS.quill.combos.map((c) => c.name))
      .toEqual(['Paper Cut', 'Updraft', 'Tail Wind', 'Loop the Loop', 'Crossed Lines', 'High Season']);
    expect(FIGHTERS.quill.combos.filter((c) => c.wall || c.hot)).toEqual([]);
  });
});

describe('the second jump', () => {
  it('comes once a flight, at about 0.8 of a full one, from either seat', () => {
    expect((AIR_JUMP_SPEED / JUMP_SPEED) ** 2).toBeCloseTo(0.8, 1);
    for (const seat of SEATS) {
      const p = match(8, seat);
      aloft(p);
      const events = act(p, jump);
      expect(of(events, 'airJump')).toEqual([{ type: 'airJump', who: seat }]);
      expect(p.me.action).toBe('jump');
      expect(p.me.vy).toBeGreaterThan(AIR_JUMP_SPEED - 0.5);
      expect(p.me.vy).toBeLessThanOrEqual(AIR_JUMP_SPEED);
      hold(p, 4);
      expect(of(act(p, jump), 'airJump')).toHaveLength(0);
    }
  });

  it('goes the way the stick says', () => {
    for (const moveX of [1, -1]) {
      const p = match();
      aloft(p);
      const x = p.me.x;
      act(p, input({ jump: true, moveX }));
      hold(p, 10, input({ moveX }));
      expect((p.me.x - x) * moveX).toBeGreaterThan(0.8);
    }
  });

  it('is given back by landing, and after a lost round', () => {
    const p = match();
    aloft(p);
    act(p, jump);
    until(p.s, 'land', 200);
    run(p.s, 6);
    aloft(p);
    expect(of(act(p, jump), 'airJump')).toHaveLength(1);
    p.me.hp = 0;
    run(p.s, 300);
    expect([p.me.memA, p.me.memB, p.me.memC, p.me.own]).toEqual([0, 0, 0, 2]);
    aloft(p);
    expect(of(act(p, jump), 'airJump')).toHaveLength(1);
  });

  it('is not had while reeling', () => {
    for (const action of ['hit', 'launched', 'stagger', 'held'] as const) {
      const p = match();
      enter(p.me, action, 40);
      p.me.y = 2;
      p.me.slips = 0;
      expect(of([...act(p, jump), ...hold(p, 2), ...act(p, dash)], 'airJump'), action).toHaveLength(0);
    }
  });

  it('is given back by a slip, which sets them on the floor', () => {
    const p = match(1.5);
    aloft(p);
    act(p, jump);
    enter(p.me, 'launched');
    p.me.y = 1.5;
    expect(of([...act(p, slip), ...hold(p, 14)], 'slip')).toHaveLength(1);
    run(p.s, 20);
    aloft(p);
    expect(of(act(p, jump), 'airJump')).toHaveLength(1);
  });
});

describe('the air dash', () => {
  it('runs 3 m level in 14 ticks, once a flight', () => {
    expect(AIR_DASH_LENGTH).toBe(3);
    for (const seat of SEATS) {
      const p = match(12, seat);
      aloft(p);
      const { x, y } = p.me;
      const events = act(p, input({ dash: true, moveX: 1 }));
      expect(of(events, 'airJump')).toHaveLength(1);
      let ticks = 1;
      let height = p.me.y;
      for (; ticks < 30 && p.me.action === 'dash'; ticks++) {
        height = p.me.y;
        act(p);
      }
      expect(ticks - 1).toBe(14);
      expect(height).toBeCloseTo(y, 1);
      expect(p.me.x - x).toBeGreaterThan(2.8);
      expect(p.me.x - x).toBeLessThan(3.2);
      p.me.dashCooldown = 0;
      expect(of(act(p, dash), 'airJump')).toHaveLength(0);
    }
  });

  it('stops at the wall', () => {
    const p = match(4);
    p.me.z = ARENA_RADIUS - FIGHTER_RADIUS - 0.5;
    p.me.x = 0;
    lift(p, 2);
    act(p, input({ dash: true, moveZ: 1 }));
    hold(p, 20);
    expect(Math.hypot(p.me.x, p.me.z)).toBeLessThanOrEqual(ARENA_RADIUS - FIGHTER_RADIUS + 1e-6);
  });

  it('does not wait for the second jump, nor the second jump for it', () => {
    const p = match(12);
    aloft(p);
    act(p, jump);
    hold(p, 3);
    expect(of(act(p, dash), 'airJump')).toHaveLength(1);
    const q = match(12);
    aloft(q);
    q.me.dashCooldown = 0;
    act(q, dash);
    hold(q, 16);
    expect(of(act(q, jump), 'airJump')).toHaveLength(1);
  });
});

describe('out of an air move', () => {
  /** An air1 that has landed, or met nothing, past its cancel tick. */
  function struck(gap: number): Pair {
    const p = match(gap);
    lift(p, 1.2);
    enter(p.foe, 'launched');
    p.foe.y = 1.2;
    startAttack(p.me, 'air1');
    hold(p, FIGHTERS.quill.moves.air1!.cancelFrom! + 6);
    return p;
  }

  it('jumps or dashes once it has landed', () => {
    for (const [button, action] of [[jump, 'jump'], [dash, 'dash']] as const) {
      const p = struck(1.2);
      expect([p.me.action, p.me.hitLanded]).toEqual(['attack', true]);
      expect(of(act(p, button), 'airJump')).toHaveLength(1);
      expect(p.me.action).toBe(action);
    }
  });

  it('does neither after one that met nothing', () => {
    for (const button of [jump, dash]) {
      const p = struck(8);
      expect([p.me.action, p.me.hitLanded]).toEqual(['attack', false]);
      expect(of(act(p, button), 'airJump')).toHaveLength(0);
    }
  });
});

describe('the glide', () => {
  /** Jumps and keeps the button down until the fall turns into a glide. */
  function gliding(p: Pair): void {
    for (let k = 0; k < 60 && p.me.action !== 'glide'; k++) act(p, jump);
    expect(p.me.action).toBe('glide');
  }

  it('comes of holding jump while falling and falls at 2.2 m/s, from either seat', () => {
    expect([GLIDE_FALL, GLIDE_SPEED]).toEqual([2.2, 5]);
    for (const seat of SEATS) {
      const p = match(8, seat);
      gliding(p);
      const y = p.me.y;
      hold(p, 20, jump);
      expect((y - p.me.y) * 3).toBeCloseTo(GLIDE_FALL, 1);
    }
  });

  it('falls at 2.2 m/s whatever its speed was a moment ago', () => {
    for (const vy of [6, 0, -9]) {
      const p = match(12);
      gliding(p);
      p.me.vy = vy;
      const { y } = p.me;
      act(p, jump);
      expect((y - p.me.y) * 60, `${vy}`).toBeCloseTo(2.2, 5);
    }
  });

  it('steers up to 5 m/s', () => {
    const p = match(12);
    gliding(p);
    hold(p, 24, input({ jump: true, moveX: 1 }));
    expect(p.me.action).toBe('glide');
    expect(p.me.vx).toBeCloseTo(GLIDE_SPEED, 5);
  });

  it('ends in a plain fall when the button is let go, and in a landing', () => {
    const p = match();
    gliding(p);
    act(p);
    expect(p.me.action).toBe('fall');
    gliding(p);
    expect(of(hold(p, 120, jump), 'land')).toHaveLength(1);
    expect([p.me.action, p.me.y]).toEqual(['idle', 0]);
  });

  it('has any air move and the air dash in it, and a swing from it is no slower', () => {
    for (const [button, move] of [[input({ jump: true, attack: true }), 'air1'], [input({ jump: true, heavy: true }), 'slam']] as const) {
      const p = match();
      gliding(p);
      act(p, button);
      expect([p.me.action, p.me.move, p.me.haste]).toEqual(['attack', move, 1]);
    }
    const p = match();
    gliding(p);
    expect(of(act(p, input({ jump: true, dash: true })), 'airJump')).toHaveLength(1);
    expect(p.me.action).toBe('dash');
  });

  it('is no help to one who reels', () => {
    const p = match();
    gliding(p);
    enter(p.me, 'launched');
    p.me.vy = 0;
    p.me.slips = 0;
    hold(p, 6, jump);
    expect(p.me.action).toBe('launched');
    expect(p.me.vy).toBeLessThan(-GLIDE_FALL);
  });
});

describe('kite dive', () => {
  /** Sends one and returns what happened up to the tick it left the hand. */
  function send(p: Pair): GameEvent[] {
    const events = [...act(p, special)];
    for (let k = 0; k < 20 && of(events, 'shot').length === 0; k++) events.push(...act(p));
    return events;
  }

  it('leaves the hand after 10 ticks from shoulder height and flies 9 m at 10 m/s', () => {
    expect([FIGHTERS.quill.moves.special!.startup, KITE_SPEED, KITE_RANGE, KITE_RADIUS]).toEqual([10, 10, 9, 0.45]);
    expect(FIGHTERS.quill.moves.special!.damage).toBe(40);
    for (const seat of SEATS) {
      const p = match(12, seat);
      const events = [...act(p, special), ...hold(p, 9)];
      expect(of(events, 'shot')).toHaveLength(0);
      expect(of(act(p), 'shot')).toEqual([{ type: 'shot', who: seat, kind: 'kite' }]);
      expect(kites(p.s)[0]!.y).toBeGreaterThan(1.25);
      let ticks = 0;
      let far = 0;
      for (; ticks < 200 && kites(p.s).length > 0; ticks++) {
        far = Math.max(far, kites(p.s)[0]!.reach);
        act(p);
      }
      expect(far).toBeGreaterThan(8.6);
      expect(far).toBeLessThanOrEqual(KITE_RANGE);
      expect(ticks).toBeGreaterThanOrEqual(52);
      expect(ticks).toBeLessThanOrEqual(56);
    }
  });

  it('turns after the foe by at most 90 degrees a second, sideways and up and down', () => {
    expect(KITE_TURN).toBeCloseTo(Math.PI / 2);
    for (const [x, y] of [[5, 0], [0, 6]] as const) {
      const p = match(12);
      send(p);
      const kite = kites(p.s)[0]!;
      p.foe.x = x;
      let turned = 0;
      for (let k = 0; k < 20; k++) {
        if (y > 0) {
          enter(p.foe, 'jump');
          p.foe.y = y;
          p.foe.vy = 0;
        }
        const from = [kite.x, kite.y, kite.z];
        act(p);
        const a = [kite.x - from[0]!, kite.y - from[1]!, kite.z - from[2]!] as const;
        act(p);
        const b = [kite.x - from[0]! - a[0], kite.y - from[1]! - a[1], kite.z - from[2]! - a[2]] as const;
        const angle = Math.acos(Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / Math.hypot(...a) / Math.hypot(...b)));
        expect(angle).toBeLessThanOrEqual(KITE_TURN / 60 + 1e-4);
        turned += angle;
      }
      expect(turned).toBeGreaterThan(0.2);
      expect(y > 0 ? kite.y : kite.x).toBeGreaterThan(y > 0 ? 2 : 0.3);
    }
  });

  it('knocks nobody down', () => {
    const p = match(4);
    send(p);
    until(p.s, 'hit', 60);
    expect([p.foe.action, p.foe.hp]).toEqual(['hit', p.foe.maxHp - 40]);
    expect(FIGHTERS.quill.moves.special!.strength).not.toBe('launch');
  });

  it('works in the air, and comes down at the foe', () => {
    for (const seat of SEATS) {
      const p = match(4, seat);
      aloft(p, 10);
      const events = send(p);
      expect(of(events, 'shot')).toHaveLength(1);
      expect(p.me.y).toBeGreaterThan(0);
      expect(of(hold(p, 60), 'hit')).toMatchObject([{ by: seat, move: 'special' }]);
    }
  });

  it('keeps two at hand: 20 ticks at least between them, none left after the second, each back 240 ticks after it left', () => {
    expect([KITE_BACK_TICKS, KITE_GAP]).toEqual([240, 20]);
    for (const seat of SEATS) {
      const p = match(12, seat);
      expect(p.me.own).toBe(2);
      const sent: number[] = [];
      const back: number[] = [];
      let full = -1;
      let most = 0;
      for (let k = 0; k < 330; k++) {
        const before = p.me.own;
        const events = act(p, k % 2 === 0 && k < 200 ? special : input());
        if (of(events, 'shot').length > 0) sent.push(k);
        if (p.me.own > before) back.push(k);
        if (of(events, 'ownFull').length > 0) full = k;
        most = Math.max(most, kites(p.s).length);
      }
      expect(sent).toHaveLength(2);
      expect(sent[1]! - sent[0]!).toBeGreaterThanOrEqual(KITE_GAP);
      expect(sent[1]! - sent[0]!).toBeLessThan(KITE_GAP + 14);
      expect(most).toBe(2);
      expect(back.map((t, n) => t - sent[n]!)).toEqual([KITE_BACK_TICKS, KITE_BACK_TICKS]);
      expect(full).toBe(back[1]);
    }
  });

  it('comes back whether it hit or not', () => {
    const p = match(4);
    send(p);
    until(p.s, 'hit', 60);
    expect(kites(p.s)).toHaveLength(0);
    expect(p.me.own).toBe(1);
    expect(of(hold(p, 260), 'ownFull')).toHaveLength(1);
  });

  it('goes on when Quill is hit', () => {
    const p = match(6);
    send(p);
    enter(p.me, 'hit', 30);
    hold(p, 10);
    expect(kites(p.s)).toHaveLength(1);
  });

  /** A kite that reaches the foe while they look `turn` radians away from where it comes from. */
  function caught(seat: PlayerIndex, turn: number) {
    const p = match(4, seat);
    send(p);
    const away = Math.atan2(p.foe.x - p.me.x, p.foe.z - p.me.z);
    let hit: GameEvent[] = [];
    for (let k = 0; k < 60 && of(hit, 'hit').length === 0; k++) {
      p.foe.facing = away + Math.PI + turn;
      // Held still: someone free would turn to face Quill.
      enter(p.foe, 'hit', 90);
      hit = act(p);
    }
    return { event: of(hit, 'hit')[0]!, stun: p.foe.stun, memory: p.me.memC };
  }

  it('holds 8 ticks longer and says so when it hits from behind, from either seat', () => {
    expect(BEHIND_HOLD).toBe(8);
    const base = FIGHTERS.quill.moves.special!.hitstun;
    for (const seat of SEATS) {
      for (const turn of [Math.PI, Math.PI - 0.9, Math.PI + 0.9]) {
        const behind = caught(seat, turn);
        expect(behind.event.accent, `${turn}`).toBe('behind');
        expect([behind.stun, behind.memory]).toEqual([base + 8, 0]);
      }
      for (const turn of [0, Math.PI - 1.2, Math.PI + 1.2]) {
        const front = caught(seat, turn);
        expect(front.event.accent, `${turn}`).toBeUndefined();
        expect(front.stun).toBe(base);
      }
    }
  });

  it('are both back at once after a perfect guard, and those in flight are ended', () => {
    for (const seat of SEATS) {
      const p = match(12, seat);
      send(p);
      hold(p, 14);
      send(p);
      expect([p.me.own, kites(p.s).length]).toEqual([0, 2]);
      p.foe.x = p.me.x + 1.5;
      p.foe.z = p.me.z;
      p.foe.facing = -Math.PI / 2;
      p.me.facing = Math.PI / 2;
      enter(p.me, 'idle');
      startAttack(p.foe, 'light1');
      p.foe.actionTick = 3;
      const events = hold(p, 10, guard);
      expect(of(events, 'perfectGuard')).toMatchObject([{ who: seat }]);
      expect(of(events, 'ownFull')).toEqual([{ type: 'ownFull', who: seat }]);
      expect([p.me.own, p.me.memA, p.me.memB, kites(p.s).length]).toEqual([2, 0, 0, 0]);
    }
  });

  it('are still on their way back after an ultimate, which clears the air', () => {
    const p = match(1.5);
    send(p);
    hold(p, 20);
    enter(p.me, 'idle');
    p.me.meter = 100;
    p.me.controller = 'cpu';
    act(p, input({ ult: true }));
    hold(p, 40);
    expect(p.s.phase).toBe('ultCinematic');
    expect(kites(p.s)).toHaveLength(0);
    hold(p, 900);
    expect([p.s.phase, p.me.own]).toEqual(['fight', 2]);
  });
});

describe('a kite that meets someone in the air', () => {
  type Begin = (p: Pair) => InputFrame;
  const begins: [string, Begin][] = [
    ['glides', (p) => { lift(p, 2.6); p.me.vx = 3; return jump; }],
    ['falls', (p) => { lift(p, 2.6); p.me.vx = 3; return input(); }],
    ['jumps', (p) => { enter(p.me, 'jump'); p.me.y = 1; p.me.vy = 6; return input(); }],
    ['swings', (p) => { lift(p, 2.6); startAttack(p.me, 'air1'); return input(); }],
    ['dashes', (p) => { lift(p, 2); act(p, input({ dash: true, moveX: 1 })); return input(); }],
  ];

  /** Quill's way on each tick of the clock, with a kite on the point of meeting the foe or without. */
  function flight(seat: PlayerIndex, begin: Begin, kite: boolean): { way: number[][]; hits: number; foe: number; p: Pair } {
    const p = match(7, seat);
    const held = begin(p);
    enter(p.foe, 'launched');
    p.foe.y = 2;
    p.foe.vy = 0;
    p.foe.slips = 0;
    const dirZ = seat === 0 ? 1 : -1;
    if (kite) p.s.projectiles.push({ ...blankProjectile(), kind: 'kite', owner: seat, y: 3.1, x: p.foe.x, z: p.foe.z - dirZ * 0.9, dirZ });
    const way: number[][] = [];
    let hits = 0;
    let foe = NaN;
    for (const until = p.s.clock + 16; p.s.clock < until;) {
      const { clock } = p.s;
      if (of(act(p, held), 'hit').length > 0) {
        hits++;
        foe = p.foe.vy;
      }
      if (p.s.clock > clock) way.push([p.me.x, p.me.y, p.me.z, p.me.vx, p.me.vy, p.me.vz]);
    }
    return { way, hits, foe, p };
  }

  it.each(begins)('does not touch the way of a Quill who %s, and throws the foe as from the floor', (_, begin) => {
    for (const seat of SEATS) {
      const [sent, none] = [flight(seat, begin, true), flight(seat, begin, false)];
      expect([sent.hits, none.hits]).toEqual([1, 0]);
      expect(sent.way).toEqual(none.way);
      expect(sent.foe).toBe(4.5);
    }
  });

  it('leaves the air dash its 3 m on the level', () => {
    for (const seat of SEATS) {
      const { way } = flight(seat, begins.find(([name]) => name === 'dashes')![1], true);
      const dash = way.slice(0, 13);
      expect(Math.max(...dash.map((at) => Math.abs(at[1]! - 2)))).toBeLessThan(1e-9);
      expect(dash.at(-1)![0]).toBeGreaterThan(2.8);
      expect(dash.at(-1)![0]).toBeLessThan(3.2);
    }
  });

  it('is no lift for one who holds jump all along: Quill comes down again', () => {
    for (const seat of SEATS) {
      const s = newMatch({ fighters: seat === 0 ? ['quill', 'tamsin'] : ['tamsin', 'quill'] });
      run(s, 90);
      const p: Pair = { s, seat, me: s.fighters[seat], foe: s.fighters[seat === 0 ? 1 : 0] };
      const events: GameEvent[] = [];
      let glided = false;
      let top = 0;
      let down = -1;
      for (let k = 1; k <= 240 && down < 0; k++) {
        const now = act(p, input({ jump: true, special: k === 4 }), input({ jump: k >= 10 && k < 18 }));
        events.push(...now);
        if (of(now, 'hit').length > 0) glided = p.me.action === 'glide' || p.me.action === 'attack';
        top = Math.max(top, p.me.y);
        if (of(now, 'land').some((e) => e.who === seat)) down = k;
      }
      expect(of(events, 'hit')).toMatchObject([{ by: seat, move: 'special' }]);
      expect(glided).toBe(true);
      expect(top).toBeLessThan(1.7);
      expect(down).toBeGreaterThan(0);
    }
  });
});

describe('after a kite sent in the air', () => {
  const heavy = input({ heavy: true });

  /** Up there with a kite just out of the hand, at the tick from which the throw leads on. */
  function thrown(seat: PlayerIndex, y = 3): Pair {
    const p = match(14, seat);
    lift(p, y);
    act(p, special);
    while (p.me.actionTick < FIGHTERS.quill.moves.special!.cancelFrom - 1) act(p);
    expect([p.me.action, p.me.move]).toEqual(['attack', 'special']);
    return p;
  }

  it('light leads to air1 and heavy to the slam, from either seat', () => {
    for (const seat of SEATS) {
      for (const [button, slot] of [[attack, 'air1'], [heavy, 'slam']] as const) {
        const p = thrown(seat);
        act(p, button);
        expect([p.me.action, p.me.move, p.me.airUsed]).toEqual(['attack', slot, true]);
      }
    }
  });

  it('goes on as an air string does, and has that once', () => {
    const p = thrown(0, 5);
    const moves: (MoveSlot | null)[] = [];
    for (let k = 0; k < 40; k++) {
      act(p, k % 2 === 0 ? attack : input());
      if (moves.at(-1) !== p.me.move) moves.push(p.me.move);
    }
    expect(moves.slice(0, 3)).toEqual(['air1', 'air2', 'air3']);
    for (const button of [attack, heavy]) {
      const q = thrown(0);
      q.me.airUsed = true;
      while (q.me.y > 0 && q.me.action === 'attack') {
        act(q, q.me.actionTick % 2 === 0 ? button : input());
        expect([null, 'special']).toContain(q.me.move);
      }
    }
  });

  it('has it again after the second jump', () => {
    const p = thrown(0, 4);
    p.me.airUsed = true;
    while (p.me.action === 'attack') act(p);
    act(p, jump);
    expect([p.me.action, p.me.airUsed]).toEqual(['jump', false]);
    hold(p, 22);
    act(p, special);
    while (p.me.actionTick < 13) act(p);
    act(p, attack);
    expect([p.me.move, p.me.airUsed]).toEqual(['air1', true]);
  });

  it('leads on along the floor once Quill has landed, and from a throw on the floor', () => {
    const p = thrown(0, 1.2);
    while (p.me.y > 0) act(p);
    act(p, attack);
    expect([p.me.y, p.me.action, p.me.move]).toEqual([0, 'attack', 'light1']);
    for (const [button, slot] of [[attack, 'light2'], [heavy, 'heavy2']] as const) {
      const q = match(9);
      act(q, special);
      while (q.me.actionTick < 13) act(q);
      act(q, button);
      expect(q.me.move).toBe(slot);
    }
  });

  it('an earlier kite that lands does not let Quill out of the throw', () => {
    for (const seat of SEATS) {
      const p = match(9, seat);
      lift(p, 3);
      act(p, special);
      const dirZ = seat === 0 ? 1 : -1;
      p.s.projectiles.push({ ...blankProjectile(), kind: 'kite', owner: seat, y: 1.1, z: p.foe.z - dirZ, dirZ });
      expect(of(hold(p, 5), 'hit')).toHaveLength(1);
      p.s.hitStop = 0;
      while (p.me.actionTick < 14) act(p);
      expect([p.me.move, p.me.hitLanded]).toEqual(['special', false]);
      expect(of(act(p, jump), 'airJump')).toHaveLength(0);
      expect(p.me.move).toBe('special');
    }
  });
});

describe('nobody is held for ever', () => {
  it('with both kites, the air dash and the second jump in one string', () => {
    const buttons: InputFrame[] = [attack, special, jump, dash, input({ heavy: true })];
    for (let seed = 0; seed < 150; seed++) {
      const p = match(1.2);
      let held = 0;
      let worst = 0;
      let n = seed;
      for (let k = 0; k < 900; k++) {
        p.foe.hp = p.foe.maxHp;
        p.foe.slips = 0;
        p.s.timer = 5000;
        const d = Math.hypot(p.foe.x - p.me.x, p.foe.z - p.me.z) || 1;
        if (k % 7 === 0) n = (n * 75 + 74) % 65537;
        const out = { ...(k % 2 === 0 ? buttons[n % 5]! : input()) };
        out.moveX = (p.foe.x - p.me.x) / d;
        out.moveZ = (p.foe.z - p.me.z) / d;
        act(p, out, guard);
        const free = !['hit', 'launched', 'splat', 'stagger', 'down', 'getup', 'held'].includes(p.foe.action);
        held = free ? 0 : held + 1;
        worst = Math.max(worst, held);
      }
      expect(worst, `seed ${seed}`).toBeLessThanOrEqual(470);
    }
  });
});

describe('the computer as Quill', () => {
  interface Game { log: string; kites: number; air: number; aloft: number; glides: number; behind: number }

  /** Plays Quill against a foe who walks about, guards and swings, and counts what they do. */
  function played(level: 'easy' | 'normal' | 'hard', seat: PlayerIndex, seed: number): Game {
    const p = match(4, seat);
    const brain = createCpu(level, seed);
    const out = input();
    const game: Game = { log: '', kites: 0, air: 0, aloft: 0, glides: 0, behind: 0 };
    for (let k = 0; k < 3600; k++) {
      cpuInput(brain, p.s, seat, out);
      const theirs = input({ attack: k % 90 === 40, guard: k % 300 > 200, moveZ: k % 240 < 60 ? (seat === 0 ? -1 : 1) : 0 });
      for (const e of act(p, out, theirs)) {
        if (e.type === 'shot' && e.who === seat) game.kites++;
        if (e.type === 'airJump' && e.who === seat) game.air++;
        if (e.type === 'hit' && e.accent === 'behind' && e.by === seat) game.behind++;
        game.log += e.type;
      }
      if (p.me.y > 0) game.aloft++;
      if (p.me.action === 'glide') game.glides++;
      for (const f of p.s.fighters) f.hp = f.maxHp;
      p.s.timer = 5000;
    }
    return game;
  }

  const total = (level: 'easy' | 'normal' | 'hard', seat: PlayerIndex): Game => {
    const all = [1, 2, 3, 4].map((seed) => played(level, seat, seed * 977));
    const sum = (key: 'kites' | 'air' | 'aloft' | 'glides' | 'behind'): number => all.reduce((n, g) => n + g[key], 0);
    return { log: '', kites: sum('kites'), air: sum('air'), aloft: sum('aloft'), glides: sum('glides'), behind: sum('behind') };
  };

  it('stays mostly on the ground on easy, and comes from above more the harder it is, from either seat', () => {
    for (const seat of SEATS) {
      const [easy, normal, hard] = (['easy', 'normal', 'hard'] as const).map((level) => total(level, seat)) as [Game, Game, Game];
      for (const g of [easy, normal, hard]) expect(g.kites).toBeGreaterThan(0);
      expect(easy.air).toBeGreaterThan(0);
      expect(easy.aloft).toBeLessThan(4 * 3600 * 0.15);
      expect(normal.air).toBeGreaterThan(easy.air * 2);
      expect(hard.air).toBeGreaterThanOrEqual(normal.air);
      expect(normal.glides).toBeGreaterThan(0);
      expect(hard.glides).toBeGreaterThan(0);
      expect(hard.behind).toBeGreaterThan(0);
    }
  });

  it('plays the same match from the same seed', () => {
    expect(played('hard', 0, 7).log).toBe(played('hard', 0, 7).log);
  });
});
