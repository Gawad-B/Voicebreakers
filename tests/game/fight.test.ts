import { Bone, Group, Object3D, PerspectiveCamera, type Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { ArenaView, CinematicPose, FighterModel, FxKind, MatchChoice } from '../../src/core/contracts';
import type { FighterAction, FighterId, MoveSlot, InputFrame } from '../../src/core/types';
import { createBackdrop } from '../../src/game/backdrop';
import { createFight, type Fight, type FightDeps } from '../../src/game/fight';
import { createFighterFx } from '../../src/game/fighterFx';
import { tamsinProps } from '../../src/game/props/tamsin';
import { LEAVE_TICKS } from '../../src/game/teamStage';
import { FIGHTERS } from '../../src/sim/fighters';
import { blankProjectile, type SimMatch } from '../../src/sim/state';
import { callFor } from '../../src/ui/hud/callouts';
import { ROLL_COST } from '../../src/sim/constants';
import { newMatch } from '../sim/helpers';
import { made } from '../sim/made';
import { fakeCast } from './fakeCast';

const DT = 1 / 60;
const CHOICE: MatchChoice = { player: 'tamsin', cpu: 'juno', difficulty: 'normal' };
const IDS = ['tamsin', 'juno'] as const satisfies readonly FighterId[];

/** Remembers only what it was told last. */
class FakeModel {
  readonly root = new Group();
  readonly bones = { spine3: new Bone(), footL: new Bone(), footR: new Bone(), hips: new Bone() };
  afterimage = 0;
  readonly leaveAfterimage = (seconds: number): void => { this.afterimage = seconds; };
  readonly weaponTip = new Object3D();
  readonly weaponBase = new Object3D();
  glow = 0;
  armed = true;
  setGlow(amount: number): void { this.glow = amount; }
  setWeaponVisible(visible: boolean): void { this.armed = visible; }
  updateSprings(): void {}
}

class FakeAnimator {
  pose: CinematicPose | null = null;
  setCinematicPose(name: CinematicPose | null): void { this.pose = name; }
  update(): void {}
}

function setUp() {
  const camera = new PerspectiveCamera(50, 16 / 9, 0.2, 900);
  const [sample] = newMatch().fighters;
  const actor = () => ({ model: new FakeModel(), animator: new FakeAnimator(), before: { ...sample }, state: { ...sample } });
  const tamsin = actor();
  const props = tamsinProps(tamsin.model as unknown as FighterModel);
  const pendulum = props.objects[0]!;
  const actors = { tamsin: { ...tamsin, props }, juno: actor(), ibo: actor(), quill: actor() };
  /** Whose controls were asked for. */
  const reads: number[] = [];
  /** What the person holds. */
  const held = { tag: false };
  const cast = fakeCast(actors);
  const bursts: { kind: FxKind; x: number; z: number }[] = [];
  const sizes: number[] = [];
  const sounds: string[] = [];
  /** Every sound of a blow with how high it was played. */
  const blows: [string, number][] = [];
  const fx = {
    burst: (kind: FxKind, at: Vector3, how?: { scale?: number }) => {
      bursts.push({ kind, x: at.x, z: at.z });
      sizes.push(how?.scale ?? 1);
    },
    trail: () => {}, update: () => {}, clear: () => {}, setAmount: () => {},
  };
  const arena = { setMood: () => {}, wetness: () => 0, ripple: () => {} };
  const fight = createFight({
    stage: { camera, stats: {} }, arena, cast, fx,
    sound: {
      play: (id: string, rate = 1) => {
        sounds.push(id);
        if (/^(cut|hit)/.test(id)) blows.push([id, rate]);
      },
      stopEffects: () => { sounds.length = 0; },
    },
    ui: { updateHud: () => {}, onEvents: () => {}, showResults: () => {} },
    recognizer: {}, input: {
      read: (_yaw: number, out: InputFrame, who = 0) => {
        reads.push(who);
        out.tag = held.tag;
      },
      holdBack: () => {},
    }, onResults: () => {},
  } as unknown as FightDeps);
  fight.holdCpu(true);
  return { fight, camera, cast, actors, pendulum, fx, arena, bursts, sizes, sounds, blows, held, reads };
}

function play(fight: Fight, ticks: number): void {
  for (let k = 0; k < ticks; k++) {
    fight.step();
    fight.frame(0.5, DT, DT);
  }
}

describe('the start of a match', () => {
  it.each(['select', 'results'] as const)('sets both models up afresh after the %s screen', (screen) => {
    const { fight, camera, cast, actors } = setUp();
    createBackdrop(cast, camera).frame(screen, DT, 'tamsin', 'tamsin', false);
    expect(actors.juno.model.root.visible).toBe(false);
    for (const id of IDS) {
      Object.assign(actors[id].model, { glow: 1, armed: false });
      actors[id].animator.pose = 'finish';
    }
    fight.start(CHOICE);
    for (const id of IDS) {
      const { model, animator } = actors[id];
      expect([id, model.root.visible, model.armed, model.glow, animator.pose]).toEqual([id, true, true, 0, null]);
    }
  });
});

describe('a fight left early', () => {
  it.each(['quit', 'restart', 'pause'] as const)('leaves nothing sounding after %s', (way) => {
    const { fight, sounds } = setUp();
    fight.start(CHOICE);
    play(fight, 60);
    sounds.push('ultBoom');
    if (way === 'quit') fight.end();
    else if (way === 'restart') fight.start(CHOICE);
    else fight.pause();
    expect(sounds).toEqual([]);
  });

  it('takes the afterimages away with it, and keeps them through a pause', () => {
    const { fight, actors } = setUp();
    fight.start(CHOICE);
    for (const id of IDS) actors[id].model.leaveAfterimage(0.35);
    fight.pause();
    expect(IDS.map((id) => actors[id].model.afterimage)).toEqual([0.35, 0.35]);
    fight.end();
    expect(IDS.map((id) => actors[id].model.afterimage)).toEqual([0, 0]);
  });
});

describe('how the fight is set up', () => {
  it.each<[string, MatchChoice['options'], number, number]>([
    ['nothing said', undefined, 90, 2],
    ['a clock and best of three', { clock: true, rounds: 3, place: 'any' }, 90, 2],
    ['no clock and best of one', { clock: false, rounds: 1, place: 'harbour' }, 0, 1],
  ])('with %s', (_name, options, seconds, toWin) => {
    const { fight } = setUp();
    fight.start({ ...CHOICE, options });
    expect([fight.match!.config.roundSeconds, fight.match!.config.roundsToWin]).toEqual([seconds, toWin]);
  });
});

describe('a round that is lost and decides nothing', () => {
  it('leaves the picture going on: nothing jumps in the second after it', () => {
    const { fight, camera } = setUp();
    fight.start(CHOICE);
    play(fight, 90);
    fight.place(5, 3, 5, 5.4);
    play(fight, 90);
    // Both at once, which wins nobody a round.
    for (const f of fight.match!.fighters) f.hp = 0;
    let last = camera.position.clone();
    for (let k = 0; k < 60; k++) {
      play(fight, 1);
      expect(camera.position.distanceTo(last)).toBeLessThan(0.25);
      last = camera.position.clone();
    }
    expect(fight.match!.phase).not.toBe('intro');
  });

  it('has the sound and the burst of a knock-out, but no slow motion', () => {
    const { fight, bursts, sounds } = setUp();
    fight.start(CHOICE);
    play(fight, 90);
    const [, loser] = fight.match!.fighters;
    loser.hp = 0;
    fight.step();
    expect(fight.counts['roundLost']).toBe(1);
    bursts.length = sounds.length = 0;
    fight.frame(1, DT, DT);
    expect(sounds).toEqual(['ko']);
    expect(bursts.map((b) => b.kind)).toEqual(['impactHeavy']);
    for (let k = 0; k < 120; k++) {
      expect(fight.timeScale()).toBe(1);
      play(fight, 1);
    }
  });

  it('lets the blow that takes it sound and flash as the last of its combo, as when it takes the match', () => {
    /** A taught combo of eight, whose last blow is all the foe can take once `hp` is told. */
    const played = (wins: number, hp?: number) => {
      const { fight, blows, sizes } = setUp();
      fight.start(CHOICE);
      play(fight, 90);
      fight.place(0, -0.8, 0, 0.8);
      const { match } = fight;
      const foe = match!.fighters[1];
      if (hp !== undefined) foe.hp = hp;
      match!.wins[0] = wins;
      fight.playCombo(FIGHTERS.tamsin.combos[1]!);
      blows.length = 0;
      let left = foe.hp;
      let last: unknown[] = [];
      for (let k = 0; k < 400 && fight.combo === 'going'; k++) {
        const before = foe.hp;
        const count = blows.length;
        sizes.length = 0;
        play(fight, 1);
        if (blows.length === count) continue;
        last = [blows.at(-1), sizes[0]];
        left = before;
      }
      return { blows, last, left, match: match! };
    };
    const free = played(0);
    expect(free.blows).toHaveLength(8);
    expect(free.blows.at(-1)![1]).toBeGreaterThan(1.05);
    const taken = free.match.fighters[1].maxHp - free.left + 1;
    const round = played(0, taken);
    const match = played(1, taken);
    expect([round.match.phase, match.match.phase]).toEqual(['fight', 'ko']);
    expect(match.last).toEqual(free.last);
    expect(round.last).toEqual(free.last);
  });
});

describe('a knock-out that decides the match', () => {
  it('has the slow motion, the sound and a burst at the loser', () => {
    const { fight, bursts, sounds } = setUp();
    fight.start(CHOICE);
    play(fight, 90);
    fight.match!.wins[0] = 1;
    const [, loser] = fight.match!.fighters;
    loser.hp = 0;
    fight.step();
    expect(fight.timeScale()).toBeLessThan(1);
    bursts.length = sounds.length = 0;
    fight.frame(1, DT, DT);
    expect(sounds).toEqual(['ko']);
    expect(bursts).toEqual([{ kind: 'impactHeavy', x: loser.x, z: loser.z }]);
  });

  it('is called one, and says who has won', () => {
    const s = newMatch();
    expect(callFor({ type: 'ko', winner: 1 }, s)?.text).toBe('KO');
    expect(callFor({ type: 'roundEnd', winner: 1 }, s)?.text).toBe('Juno wins');
  });

  it('names both of a team that has won, whoever is on the court first', () => {
    const s = newMatch({ fighters: ['tamsin', 'juno'], partners: ['ibo', 'quill'] });
    expect(callFor({ type: 'roundEnd', winner: 1 }, s)?.text).toBe('Juno and Quill win');
    // Only one of them can be down.
    expect(callFor({ type: 'roundLost', who: 1, round: 1, onTime: false }, s)?.text).toBe('Juno is down');
  });
});

describe('the call-out when the clock has run out', () => {
  it('says that a level round goes on with a new clock, high in the picture', () => {
    expect(callFor({ type: 'timeUp', winner: null }, newMatch())).toEqual({ text: 'Time! Level: clock restarts', rank: 5, ms: 1600, high: true });
  });

  it('says only that it is over when that decides the match', () => {
    expect(callFor({ type: 'timeUp', winner: 0 }, newMatch())).toEqual({ text: 'Time up', rank: 5, ms: 1100 });
  });
});

describe('the call-out of a round that is lost while the fight goes on', () => {
  it.each<[0 | 1 | null, boolean, string]>([
    [1, false, 'Juno is down'], [0, false, 'Tamsin is down'], [null, false, 'Both are down'], [1, true, 'Time! Juno is down'],
  ])('by %s, on time %s, says "%s" high in the picture', (who, onTime, text) => {
    expect(callFor({ type: 'roundLost', who, round: 2, onTime }, newMatch())).toEqual({ text, rank: 5, ms: 1100, high: true });
  });
});

describe('the hand blade while the thrown one is away', () => {
  it.each<[string, FighterAction, MoveSlot | null, boolean]>([
    ['shown in a light attack', 'attack', 'light1', true],
    ['shown in the opener', 'attack', 'ultOpener', true],
    ['shown on guard', 'guard', null, true],
    ['shown when a blow is blocked', 'guardHit', null, true],
    ['shown in a perfect guard', 'perfectGuard', null, true],
    ['gone during the throw', 'attack', 'special', false],
    ['gone when she stands', 'idle', null, false],
    ['gone when she runs', 'run', null, false],
  ])('is %s', (_name, action, move, armed) => {
    const { cast, actors, pendulum, fx, arena } = setUp();
    const s = newMatch();
    s.projectiles.push({ ...blankProjectile(), id: 1, kind: 'pendulum', reach: 0, owner: 0, x: 0, y: 1, z: 3, dirX: 0, dirZ: 1, tick: 9, returning: false, hitOut: false, hitBack: false });
    Object.assign(s.fighters[0], { action, move });
    createFighterFx(cast, fx, arena as unknown as ArenaView).update(s, s, 1, DT);
    expect(actors.tamsin.model.armed).toBe(armed);
    expect(pendulum.visible).toBe(true);
  });
});

describe('a taught combo', () => {
  it('is played once through the buttons, and says how it stands', () => {
    const { fight } = setUp();
    fight.start(CHOICE);
    play(fight, 90);
    expect(fight.combo).toBeNull();
    fight.place(0, -0.8, 0, 0.8);
    fight.playCombo(FIGHTERS.tamsin.combos[0]!);
    expect(fight.combo).toBe('going');
    for (let k = 0; k < 300 && fight.combo === 'going'; k++) play(fight, 1);
    expect(fight.combo).toBe('done');
    expect(fight.counts['hit']).toBe(3);
  });

  it('is dropped when nothing is in reach', () => {
    const { fight } = setUp();
    fight.start(CHOICE);
    play(fight, 90);
    fight.place(-8, 0, 8, 0);
    fight.playCombo(FIGHTERS.tamsin.combos[0]!);
    for (let k = 0; k < 600 && fight.combo === 'going'; k++) play(fight, 1);
    expect(fight.combo).toBe('dropped');
  });
});

describe('the places and states a test can set', () => {
  it('stands both where asked, facing each other, with nothing on the way there', () => {
    const { fight, actors } = setUp();
    fight.start(CHOICE);
    play(fight, 90);
    fight.match!.fighters[1].hp = 3;
    fight.place(2, 1, 6, 1);
    const [a, b] = fight.match!.fighters;
    expect([a.x, a.z, b.x, b.z]).toEqual([2, 1, 6, 1]);
    expect([a.action, b.action, b.hp]).toEqual(['idle', 'idle', b.maxHp]);
    expect(a.facing).toBeCloseTo(Math.PI / 2, 5);
    expect(b.facing).toBeCloseTo(-Math.PI / 2, 5);
    expect(actors.juno.model.root.visible).toBe(true);
  });

  it('puts only a fighter with heat into Overheat', () => {
    const { fight, sounds } = setUp();
    fight.start(CHOICE);
    play(fight, 90);
    fight.overheat(0);
    expect(fight.match!.fighters[0].overheat).toBe(0);
    sounds.length = 0;
    fight.overheat(1);
    play(fight, 1);
    expect(fight.match!.fighters[1].overheat).toBeGreaterThan(500);
    expect(sounds).toContain('overheat');
  });
});

describe('a blow that holds', () => {
  it('shakes the one hit by up to 3 cm sideways, in the picture only', () => {
    const { cast, actors, fx, arena } = setUp();
    const s = newMatch();
    const follow = createFighterFx(cast, fx, arena as unknown as ArenaView);
    s.hitStop = 7;
    follow.tremble(1);
    const b = s.fighters[1];
    const at: number[] = [];
    for (let k = 0; k < 6; k++) {
      actors.juno.model.root.position.set(b.x, b.y, b.z);
      follow.update(s, s, 1, DT);
      at.push(Math.hypot(actors.juno.model.root.position.x - b.x, actors.juno.model.root.position.z - b.z));
    }
    expect(Math.max(...at)).toBeGreaterThan(0.01);
    expect(Math.max(...at)).toBeLessThanOrEqual(0.03 + 1e-9);
    s.hitStop = 0;
    actors.juno.model.root.position.set(b.x, b.y, b.z);
    follow.update(s, s, 1, DT);
    expect(actors.juno.model.root.position.x).toBe(b.x);
    expect([b.x, b.z]).toEqual([0, expect.any(Number)]);
  });

  it('shakes the one caught when the fight stands still, not while they are drawn in', () => {
    const { cast, actors, fx, arena } = setUp();
    const s = newMatch();
    const follow = createFighterFx(cast, fx, arena as unknown as ArenaView);
    const b = s.fighters[1];
    const { root } = actors.juno.model;
    /** The most they shake over a few pictures of this moment. */
    const shaken = (action: FighterAction, actionTick: number, hitStop: number): number => {
      Object.assign(b, { action, actionTick });
      s.hitStop = hitStop;
      let most = 0;
      for (let k = 0; k < 3; k++) {
        root.position.set(b.x, b.y, b.z);
        follow.update(s, s, 1, DT);
        most = Math.max(most, Math.hypot(root.position.x - b.x, root.position.z - b.z));
      }
      return most;
    };
    follow.tremble(1);
    for (let tick = 0; tick < 4; tick++) expect(shaken('held', tick, 0), `tick ${tick}`).toBe(0);
    expect(shaken('held', 4, 6)).toBeGreaterThan(0.01);
    expect(shaken('held', 4, 0)).toBe(0);
    // Out of it before that: the next hit-stop is somebody else's.
    follow.tremble(1);
    expect(shaken('held', 2, 0)).toBe(0);
    expect(shaken('idle', 0, 0)).toBe(0);
    expect(shaken('idle', 1, 6)).toBe(0);
  });
});

describe('the dust of a roll', () => {
  it.each([[28, 20], [42, 30], [21, 15]])('of %i ticks comes on tick %i', (ticks, lands) => {
    if (ticks !== 28) made({ roll: { ticks, cost: ROLL_COST, attackFrom: Infinity } });
    const { cast, fx, arena, bursts } = setUp();
    const s = newMatch();
    const follow = createFighterFx(cast, fx, arena as unknown as ArenaView);
    s.fighters[1].action = 'roll';
    const seen: number[] = [];
    for (let tick = 0; tick < ticks; tick++) {
      s.fighters[1].actionTick = tick;
      follow.update(s, s, 1, DT);
      if (bursts.splice(0).some((b) => b.kind === 'dust')) seen.push(tick);
    }
    expect(seen).toEqual([lands]);
  });
});

describe('running through water', () => {
  it('leaves a ring and a few drops each time a foot comes down', () => {
    const { cast, actors, fx, arena, bursts } = setUp();
    const rings: number[] = [];
    Object.assign(arena, { wetness: () => 1, ripple: (x: number) => { rings.push(x); } });
    const s = newMatch();
    s.fighters[0].action = 'run';
    const follow = createFighterFx(cast, fx, arena as unknown as ArenaView);
    const { footL, footR } = actors.tamsin.model.bones;
    footR.position.y = 0.1;
    for (const y of [0.1, 0.4, 0.1, 0.1, 0.35, 0.09]) {
      footL.position.y = y;
      follow.update(s, s, 1, DT);
    }
    expect(rings).toHaveLength(2);
    expect(bursts.filter((b) => b.kind === 'splash')).toHaveLength(2);
  });
});

describe('the beat', () => {
  const beat = (fight: Fight): number => (fight.match as SimMatch).beat;

  it('goes on by the match itself', () => {
    const { fight } = setUp();
    fight.start(CHOICE);
    const on: number[] = [];
    for (let k = 0; k < 120; k++) {
      play(fight, 1);
      if (beat(fight) === 0) on.push(fight.match!.tick);
    }
    expect(on).toEqual([23, 46, 69, 92, 115]);
  });
});

describe('a fight of teams', () => {
  const TEAMS = { ...CHOICE, partners: ['ibo', 'quill'] as const };
  const seenOf = (actors: ReturnType<typeof setUp>['actors']): string[] =>
    (['tamsin', 'juno', 'ibo', 'quill'] as const).filter((id) => actors[id].model.root.visible);

  it('has nobody but those on the court in the very picture the results come up in', () => {
    const { fight, actors, held } = setUp();
    fight.start(TEAMS);
    play(fight, 200);
    held.tag = true;
    play(fight, 1);
    held.tag = false;
    play(fight, 60);
    const { match } = fight;
    match!.wins[0] = 1;
    match!.fighters[1].hp = 0;
    for (let k = 0; k < 1500 && fight.active; k++) play(fight, 1);
    expect(fight.active).toBe(false);
    expect(seenOf(actors)).toEqual(['juno', 'ibo']);
  });

  it('has both sides change places in one picture: four are seen until the two have left', () => {
    const { fight, actors, bursts, held } = setUp();
    fight.start(TEAMS);
    play(fight, 200);
    bursts.length = 0;
    held.tag = true;
    const s = fight.match as SimMatch;
    s.fighters[1].tagAt = s.clock;
    fight.step();
    held.tag = false;
    fight.frame(1, DT, DT);
    expect(s.fighters.map((f) => [f.id, f.partner])).toEqual([['ibo', 'tamsin'], ['quill', 'juno']]);
    expect(seenOf(actors)).toEqual(['tamsin', 'juno', 'ibo', 'quill']);
    expect(bursts.filter((b) => b.kind === 'gears').map((b) => [b.x, b.z])).toEqual(s.fighters.map((f) => [f.x, f.z]));
    play(fight, LEAVE_TICKS + 1);
    expect(seenOf(actors)).toEqual(['ibo', 'quill']);
  });

  it('draws only who is on the court, and the partner from the tick of the switch', () => {
    const { fight, actors, sounds, held } = setUp();
    const seen = (): string[] => seenOf(actors);
    fight.start(TEAMS);
    expect(seen()).toEqual(['tamsin', 'juno']);
    play(fight, 200);
    held.tag = true;
    fight.step();
    held.tag = false;
    expect(fight.match!.fighters[0].id).toBe('ibo');
    fight.frame(1, DT, DT);
    expect(seen()).toEqual(['tamsin', 'juno', 'ibo']);
    expect(sounds).toEqual(expect.arrayContaining(['jump', 'swingHeavy']));
    play(fight, 60);
    expect(seen()).toEqual(['juno', 'ibo']);
    expect(sounds).toContain('roll');
    // The next fight starts with those who begin.
    fight.start(TEAMS);
    expect(seen()).toEqual(['tamsin', 'juno']);
  });
});

describe('a fight of two people', () => {
  it('has both as people of the same strength, each read by their own seat', () => {
    const { fight, reads } = setUp();
    fight.start({ ...CHOICE, difficulty: 'hard', friend: true });
    expect([fight.match!.config.controllers, fight.match!.config.power]).toEqual([['human', 'human'], [1, 1]]);
    reads.length = 0;
    fight.step();
    expect(reads).toEqual([0, 1]);
  });

  it('leaves the fight against the computer as it was', () => {
    const { fight, reads } = setUp();
    fight.start(CHOICE);
    expect(fight.match!.config.controllers).toEqual(['human', 'cpu']);
    reads.length = 0;
    fight.step();
    expect(reads).toEqual([0]);
  });
});
