import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { ArenaView, Fx, SfxId } from '../../src/core/contracts';
import type { FighterState, GameEvent } from '../../src/core/types';
import { createEffects } from '../../src/game/effects';
import { createFighterFx } from '../../src/game/fighterFx';
import { ROSTER } from '../../src/game/roster';
import type { Sound } from '../../src/game/sound';
import { createTeamStage, LEAVE_TICKS } from '../../src/game/teamStage';
import { TAG_HEIGHT, TAG_TICKS } from '../../src/sim/constants';
import { newMatch } from '../sim/helpers';
import { fakeCast } from './fakeCast';

const DT = 1 / 60;

function setUp(team = true) {
  const s = newMatch(team ? { fighters: ['tamsin', 'juno'], partners: ['ibo', 'quill'] } : {});
  s.phase = 'fight';
  Object.assign(s.fighters[0], { x: -1, z: 0, facing: Math.PI / 2 });
  const log: string[] = [];
  const updates: [FighterState, FighterState][] = [];
  const actor = (id: string) => ({
    model: {
      root: { visible: true, position: new Vector3(), rotation: { y: 0 } },
      bones: { footL: {}, footR: {}, hips: {}, spine3: {} }, weaponTip: {}, weaponBase: {},
      updateSprings: () => {}, setGlow: () => {}, setWeaponVisible: () => {},
      leaveAfterimage: (seconds: number) => { log.push(`afterimage ${id} ${seconds}`); },
    },
    animator: {
      setCinematicPose: () => {},
      update: (prev: FighterState, now: FighterState) => { if (prev.id === id || now.id === id) updates.push([prev, now]); },
    },
    before: { ...s.fighters[0] }, state: { ...s.fighters[0] },
    props: { objects: [], update: () => {}, reset: () => { log.push(`reset ${id}`); }, dispose: () => {} },
  });
  const actors = Object.fromEntries((team ? ['tamsin', 'juno', 'ibo', 'quill'] : ['tamsin', 'juno', 'ibo']).map((id) => [id, actor(id)]));
  const cast = fakeCast(actors);
  /** Who is drawn. */
  const seen = (): string[] => Object.keys(actors).filter((id) => actors[id]!.model.root.visible);
  /** The left side changes places, as the rules leave it. */
  const tag = (): Extract<GameEvent, { type: 'tag' }> => {
    const f = s.fighters[0];
    const from = f.id;
    f.id = f.partner!;
    f.partner = from;
    f.action = 'fall';
    f.actionTick = 0;
    f.y = TAG_HEIGHT;
    f.tagWait = TAG_TICKS;
    return { type: 'tag', who: 0, from, to: f.id, x: f.x, z: f.z };
  };
  return { s, cast, actors, log, updates, seen, tag, stage: createTeamStage(cast) };
}

describe('who is drawn in a team fight', () => {
  it('is whoever is on the court, and nobody waiting', () => {
    const t = setUp();
    t.stage.update(t.s, 0);
    expect(t.seen()).toEqual(['tamsin', 'juno']);
  });

  it('is left as it was in a fight of one against one', () => {
    const t = setUp(false);
    t.stage.update(t.s, DT);
    expect(t.seen()).toEqual(['tamsin', 'juno', 'ibo']);
  });

  it('keeps the one leaving for a moment, going up and back from where they stood', () => {
    const t = setUp();
    t.stage.update(t.s, 0);
    const from = t.s.fighters[0].x;
    t.stage.leave(t.tag(), t.s);
    // Their things go at once; the picture of them that stays behind is of the last pose.
    expect(t.log).toContain('reset tamsin');
    expect(t.log).toContain('afterimage tamsin 0.25');
    for (let k = 0; k < LEAVE_TICKS / 2; k++) t.stage.update(t.s, DT);
    expect(t.seen()).toEqual(['tamsin', 'juno', 'ibo']);
    const { state } = t.cast.get('tamsin');
    expect(state.y).toBeGreaterThan(1);
    // Away from the foe, who stands toward plus x.
    expect(state.x).toBeLessThan(from - 0.5);
    for (let k = 0; k <= LEAVE_TICKS / 2; k++) t.stage.update(t.s, DT);
    expect(t.seen()).toEqual(['juno', 'ibo']);
    expect(t.log.at(-1)).toBe('afterimage tamsin 0');
  });

  it.each(['ultWindow', 'ultCinematic', 'intro'] as const)('has no leaver in the %s', (phase) => {
    const t = setUp();
    t.stage.leave(t.tag(), t.s);
    t.s.phase = phase;
    t.stage.update(t.s, DT);
    expect(t.seen()).toEqual(['juno', 'ibo']);
  });
});

describe('the one dropping in', () => {
  it('is posed from their own state alone, not on the way from the one who left', () => {
    const t = setUp();
    const prev = newMatch({ fighters: ['tamsin', 'juno'], partners: ['ibo', 'quill'] });
    t.tag();
    const fx = { trail: () => {}, burst: () => {} } as unknown as Fx;
    createFighterFx(t.cast, fx, { wetness: () => 0 } as unknown as ArenaView).update(prev, t.s, 0.5, 0);
    expect(t.updates[0]).toEqual([t.s.fighters[0], t.s.fighters[0]]);
  });
});

describe('the sounds and pictures of a switch', () => {
  function effects() {
    const t = setUp();
    const sounds: SfxId[] = [];
    const colours: (number | undefined)[] = [];
    const made = createEffects({
      fx: { burst: (_k: string, _at: Vector3, opts?: { color?: number }) => { colours.push(opts?.color); } } as unknown as Fx,
      sound: { play: (id: SfxId) => { sounds.push(id); } } as unknown as Sound,
      arena: { wetness: () => 0, ripple: () => {} } as unknown as ArenaView,
      cast: t.cast,
      tremble: () => {},
    });
    const play = (e: GameEvent): void => made.play(e, t.s, () => {});
    return { ...t, made, sounds, colours, play };
  }

  it('throws a burst in the colour of the one coming, with a sound for leaving and one for landing', () => {
    const t = effects();
    const e = t.tag();
    t.play(e);
    expect(t.colours).toContain(ROSTER.ibo.colour);
    expect(t.sounds).toEqual(['jump', 'swingHeavy']);
    t.sounds.length = 0;
    t.play({ type: 'land', who: 0, hard: false });
    expect(t.sounds).toEqual(['land', 'roll']);
    // Only the landing that ends the drop.
    t.sounds.length = 0;
    t.play({ type: 'land', who: 0, hard: false });
    expect(t.sounds).toEqual(['land']);
  });

  it.each(['launched', 'hover', 'glide', 'dash'] as const)('has no landing of a drop after a %s in the air', (action) => {
    const t = effects();
    t.play(t.tag());
    const [f] = t.s.fighters;
    const pass = (what: FighterState['action'], y: number): void => {
      Object.assign(f, { action: what, y });
      t.made.watch(t.s, () => {});
    };
    pass('fall', 2);
    pass(action, 1.5);
    pass('fall', 1);
    pass('land', 0);
    t.sounds.length = 0;
    t.play({ type: 'land', who: 0, hard: false });
    expect(t.sounds).toEqual(['land']);
  });

  it('has it after a blow struck on the way down, also when they run on before the next picture', () => {
    const t = effects();
    t.play(t.tag());
    const [f] = t.s.fighters;
    for (const [action, y] of [['fall', 2], ['attack', 1], ['land', 0], ['run', 0]] as const) {
      Object.assign(f, { action, y });
      t.made.watch(t.s, () => {});
    }
    t.sounds.length = 0;
    t.play({ type: 'land', who: 0, hard: false });
    expect(t.sounds).toEqual(['land', 'roll']);
  });

  it('gives what happened before the switch to the one who did it, within one picture', () => {
    const t = effects();
    const slip: GameEvent = { type: 'slip', who: 0, x: 0, y: 0, z: 0 };
    const tag = t.tag();
    t.made.ahead([slip, tag]);
    t.play(slip);
    expect(t.log).toContain('afterimage tamsin 0.35');
    t.play(tag);
    t.log.length = 0;
    t.play(slip);
    expect(t.log[0]).toBe('afterimage ibo 0.35');
  });
});
