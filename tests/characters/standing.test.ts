/** Coming to stand, standing and leaving it, through the whole animator with its floor step: what is drawn, not what is posed. */
import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { FIGHTERS } from '../../src/sim/fighters';
import type { FighterAction, FighterId, MoveSlot } from '../../src/core/types';
import { B } from '../../src/characters/bones';
import { BELLOWS_BONE } from '../../src/characters/odalys/organ';
import { SATCHEL_BONE } from '../../src/characters/tavi/satchel';
import { FIGHTING } from './fighterBody';
import { FEET, wholeBody } from './wholeBody';
import type { Foot, WholeBody } from './wholeBody';

vi.mock('../../src/characters/model', () => ({ rigOf: (model: { parts: unknown }) => model.parts }));

const NINE = FIGHTING.map(([id]) => id);
const flat = (a: Vector3, b: Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Both ankles after every tick of an action, from tick 0. */
function track(body: WholeBody, action: FighterAction, ticks: number, move: MoveSlot | null = null): Record<Foot, Vector3[]> {
  const seen: Record<Foot, Vector3[]> = { L: [], R: [] };
  body.play(action, ticks, () => {
    for (const foot of FEET) seen[foot].push(body.ankle(foot));
  }, move);
  return seen;
}

/** Metres one foot slides from the place it had at first: all the way, and the most in a tick. Only what is less than 2 cm up slides. */
function slid(places: readonly Vector3[]): { way: number; most: number } {
  const floor = Math.min(...places.map((p) => p.y));
  let way = 0;
  let most = 0;
  for (let i = 1; i < places.length; i++) {
    const step = flat(places[i]!, places[i - 1]!);
    way += step;
    if (Math.min(places[i]!.y, places[i - 1]!.y) - floor < 0.02) most = Math.max(most, step);
  }
  return { way, most };
}

describe.each(NINE)('%s coming to stand', (id) => {
  it('steps where a foot goes elsewhere, lifted in the middle of its way, and holds one that stays', () => {
    const seen = track(standingIn(id), 'idle', 60);
    for (const foot of FEET) {
      const places = seen[foot];
      const [from, to] = [places[8]!, places[24]!];
      const far = flat(from, to);
      for (let t = 9; t <= 24; t++) expect(places[t]!.distanceTo(places[t - 1]!), `${foot} at ${t}`).toBeLessThan(0.035);
      if (far > 0.02) {
        // The tick on which it is nearest to half way.
        let half = 8;
        for (let t = 8; t <= 24; t++) if (Math.abs(flat(places[t]!, from) - far / 2) < Math.abs(flat(places[half]!, from) - far / 2)) half = t;
        expect(places[half]!.y - (from.y + to.y) / 2, `${foot} at ${half}`).toBeGreaterThan(0.02);
        expect(slid(places.slice(8, 25)).most, `${foot} on the floor`).toBeLessThan(0.03);
      } else {
        for (let t = 8; t <= 24; t++) expect(flat(places[t]!, from), `${foot} at ${t}`).toBeLessThan(0.021);
        // One heel knocks on the floor, over toes that stay.
        const knocks = id === 'tavi' && foot === 'R';
        if (far < 0.002) for (let t = 8; t <= 24; t++) expect(flat(places[t]!, from), `${foot} at ${t}`).toBeLessThan(knocks ? 0.03 : 0.004);
      }
    }
  });

  it('never has a foot more than 1 cm in the floor once it has come from the last pose', () => {
    for (const before of ['guard', 'land', 'perfectGuard'] as const) {
      const body = wholeBody(id);
      body.play(before, 20);
      body.play('idle', 420, (tick) => {
        if (tick < 6 || (tick > 24 && tick % 9 > 0)) return;
        for (const foot of FEET) expect(body.sole(foot), `${foot} at ${tick} after ${before}`).toBeGreaterThan(-0.01);
      });
    }
  });
});

/** One who has held a guard and is about to stand. */
function standingIn(id: FighterId, plain = false): WholeBody {
  const body = wholeBody(id, plain ? { idle: undefined } : {});
  body.play('guard', 20);
  return body;
}

/** The feet of one who stood for `ticks` and then does something, against the same fighter waiting in the bare stance. */
function leaving(id: FighterId, ticks: number, action: FighterAction, move: MoveSlot | null) {
  return [false, true].map((plain) => {
    const body = standingIn(id, plain);
    body.play('idle', ticks);
    const start = { L: body.ankle('L'), R: body.ankle('R') };
    const seen = track(body, action, 30, move);
    return { L: slid([start.L, ...seen.L]), R: slid([start.R, ...seen.R]), seen };
  }) as [Left, Left];
}
interface Left { L: ReturnType<typeof slid>; R: ReturnType<typeof slid>; seen: Record<Foot, Vector3[]> }

const OUT: readonly (readonly [FighterAction, MoveSlot | null])[] = [['guard', null], ['guardHit', null], ['hit', null], ['stagger', null], ['grab', null],
  ['attack', 'light1'], ['attack', 'heavy1'], ['attack', 'special']];

describe.each(NINE)('%s leaving the standing pose', (id) => {
  it.each([12, 16, 60])('after %i ticks takes each foot no farther than out of the stance and 15 cm, and drags none', (ticks) => {
    for (const [action, move] of OUT) {
      if (move && !FIGHTERS[id].moves[move]) continue;
      const [now, bare] = leaving(id, ticks, action, move);
      for (const foot of FEET) {
        const what = `${foot} into ${move ?? action}`;
        expect(now[foot].way, what).toBeLessThan(bare[foot].way + 0.15);
        // What the blow itself steps is its own.
        expect(now[foot].most, what).toBeLessThan(Math.max(0.03, bare[foot].most + 0.015));
      }
      if (!move) continue;
      const hit = Math.round(FIGHTERS[id].moves[move]!.startup / 1.15);
      for (const foot of FEET) {
        for (let t = hit; t <= 30; t++) expect(now.seen[foot][t]!.distanceTo(bare.seen[foot][t]!), `${foot} of ${move} at ${t}`).toBeLessThan(0.002);
      }
    }
  });
});

it.each(NINE)('%s steps back into the stance where standing begins anew, as each choice in the menu has it', (id) => {
  const body = standingIn(id);
  body.play('idle', 60);
  const start = { L: body.ankle('L'), R: body.ankle('R') };
  const seen = track(body, 'idle', 8);
  for (const foot of FEET) {
    const { way, most } = slid([start[foot], ...seen[foot]]);
    expect(way, foot).toBeLessThan(0.16);
    expect(most, foot).toBeLessThan(0.03);
  }
});

it.each(NINE)('%s caught in the middle of a step by an ultimate has both feet as low through its grounded poses as after standing still', (id) => {
  for (const caught of [13, 16, 20]) {
    for (const pose of ['sign', 'charge', 'victim'] as const) {
      const [stepping, waiting] = [caught, 60].map((ticks) => {
        const body = standingIn(id);
        body.play('idle', ticks);
        body.animator.setCinematicPose(pose, 0.3);
        // The fight is stopped meanwhile, and its tick with it.
        for (let t = 0; t < 60; t++) body.tick('idle', ticks);
        return body;
      }) as [WholeBody, WholeBody];
      for (const foot of FEET) expect(stepping.sole(foot), `${foot} in ${pose}, caught at ${caught}`).toBeCloseTo(waiting.sole(foot), 3);
    }
  }
});

describe('Tamsin', () => {
  it('stands wider than in her stance, each foot within 15 cm of where it has it and on the same side of her', () => {
    const [stood, bare] = [false, true].map((plain) => {
      const body = standingIn('tamsin', plain);
      body.play('idle', 60);
      return { L: body.ankle('L'), R: body.ankle('R') };
    }) as [Record<Foot, Vector3>, Record<Foot, Vector3>];
    for (const foot of FEET) {
      expect(flat(stood[foot], bare[foot])).toBeLessThan(0.15);
      expect(Math.sign(stood[foot].z)).toBe(Math.sign(bare[foot].z));
    }
    expect(flat(stood.L, stood.R)).toBeGreaterThan(flat(bare.L, bare.R) + 0.15);
  });

  it('brings her free hand to where it is held out in standing without a jump, and not through her', () => {
    const body = standingIn('tamsin');
    const trunk = [B.hips, B.spine1, B.spine2, B.spine3];
    let last = new Vector3();
    body.play('idle', 40, (tick) => {
      const hand = body.bone(B.handL);
      if (tick > 8) {
        expect(hand.distanceTo(last), `${tick}`).toBeLessThan(0.11);
        for (let i = 1; i < trunk.length; i++) {
          const [from, to] = [body.bone(trunk[i - 1]!), body.bone(trunk[i]!)];
          for (let k = 0; k <= 1; k += 0.25) expect(hand.distanceTo(from.clone().lerp(to, k)), `${tick}`).toBeGreaterThan(0.12);
        }
      }
      last = hand;
    });
  });
});

/** The most `read` changes in one tick from the tenth of standing, out of it into something else, and back. */
function jumps(id: FighterId, read: (body: WholeBody) => (now: boolean) => number): number {
  let most = 0;
  for (const other of ['guard', 'run', 'hit'] as const) {
    for (const stood of [10, 37, 75, 110]) {
      const body = wholeBody(id);
      body.play(other, 40);
      const step = read(body);
      const look = (): void => { most = Math.max(most, step(true)); };
      step(false);
      body.play('idle', stood, look);
      body.play(other, 3, look);
      // Back before it has come to rest.
      body.play('idle', 20, look);
    }
  }
  return most;
}

describe('what hangs on them, as they come to stand and leave it', () => {
  it('has the bellows of Odalys go over without a jump', () => {
    expect(jumps('odalys', (body) => {
      const bellows = body.rig.skinBones.find((bone) => bone.name === BELLOWS_BONE)!;
      let last = bellows.scale.x;
      return () => {
        const step = Math.abs(bellows.scale.x - last);
        last = bellows.scale.x;
        return step;
      };
    })).toBeLessThan(0.07);
  });

  it('has the bag of Tavi go over without a jump', () => {
    let most = 0;
    for (const stood of [10, 37, 75, 110]) {
      const body = wholeBody('tavi');
      body.play('fall', 40);
      const bag = body.rig.skinBones.find((bone) => bone.name === SATCHEL_BONE)!;
      const last = bag.quaternion.clone();
      const look = (): void => {
        most = Math.max(most, bag.quaternion.angleTo(last));
        last.copy(bag.quaternion);
      };
      body.play('idle', stood, look);
      body.play('run', 3, look);
      body.play('idle', 20, look);
    }
    expect((most * 180) / Math.PI).toBeLessThan(3);
  });
});

describe('Tavi\'s heel', () => {
  it('ticks: it goes at least 2 cm up and down while the toes stay where they are', () => {
    const body = wholeBody('tavi');
    // Built, the foot lies along z from the heel to the toes.
    const ends = { heel: -Infinity, toe: Infinity };
    const z = body.shoe('R', () => true)().map((p) => p.z);
    ends.heel = Math.min(...z) + 0.03;
    ends.toe = Math.max(...z) - 0.01;
    const heel = body.shoe('R', (p) => p.z < ends.heel && p.y < 0.05);
    const tip = body.shoe('R', (p) => p.z > ends.toe);
    body.play('idle', 40);
    const middle = (points: Vector3[]): Vector3 => points.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(points.length);
    const first = middle(tip());
    let [low, high, drift] = [Infinity, -Infinity, 0];
    for (let tick = 41; tick <= 160; tick++) {
      body.tick('idle', tick);
      const { y } = middle(heel());
      low = Math.min(low, y);
      high = Math.max(high, y);
      drift = Math.max(drift, middle(tip()).distanceTo(first));
    }
    expect(high - low).toBeGreaterThan(0.02);
    expect(drift).toBeLessThan(0.008);
  });
});

describe('the word that they stand, which the eyes wait for', () => {
  it('is given while they wait and the fight runs, and for nothing else', () => {
    const body = wholeBody('juno');
    for (const action of ['intro', 'guard', 'run', 'attack', 'grab', 'throwing', 'dash', 'ultPose', 'win', 'lose'] as const) {
      body.play(action, 10, () => expect(body.told.standing, action).toBe(false), action === 'attack' ? 'light1' : null);
    }
    body.play('idle', 10);
    expect(body.told.standing).toBe(true);
    // The fight stands still while the other calls an ultimate.
    body.tick('idle', 10);
    expect(body.told.standing).toBe(false);
    body.tick('idle', 11);
    expect(body.told.standing).toBe(true);
    for (const pose of ['sign', 'charge', 'finish', 'aftermath'] as const) {
      body.animator.setCinematicPose(pose, 0.5);
      body.tick('idle', 12);
      expect(body.told.standing, pose).toBe(false);
    }
  });
});
