/** The game's side of the practice room: the fight without an end, its opponent, starting again and the taught combo. */
import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import type { MatchChoice, PressedButton } from '../../src/core/contracts';
import type { ComboRecipe, GameEvent, InputFrame } from '../../src/core/types';
import { createFight, type FightDeps } from '../../src/game/fight';
import { FIGHTERS } from '../../src/sim/fighters';
import { DEFAULT_ROOM } from '../../src/ui/fightOptions';
import { fakeCast } from './fakeCast';
import { roomActors } from './roomFakes';

const DT = 1 / 60;
const CHOICE: MatchChoice = { player: 'tamsin', cpu: 'juno', difficulty: 'normal', practice: true };

function setUp() {
  const camera = new PerspectiveCamera(50, 16 / 9, 0.2, 900);
  const held: Partial<InputFrame> = {};
  const presses: PressedButton[] = [];
  const stopped: string[] = [];
  /** What the displays were told of each tick, and the combo chosen there. */
  const ticks: string[][] = [];
  const list: { chosen: ComboRecipe | null } = { chosen: null };
  /** How often the input was held back. */
  let heldBack = 0;
  const fight = createFight({
    stage: { camera, stats: {} }, arena: { setMood: () => {}, wetness: () => 0, ripple: () => {} }, cast: fakeCast(roomActors()),
    fx: { burst: () => {}, trail: () => {}, update: () => {}, clear: () => {}, setAmount: () => {} },
    sound: { play: () => {}, stopEffects: () => { stopped.push('effects'); } },
    ui: {
      updateHud: () => {}, onEvents: () => {}, showResults: () => {}, openUlt: () => {}, updateUlt: () => {}, closeUlt: () => {},
      cutIn: () => {}, roomPress: (button: PressedButton) => { presses.push(button); },
      get roomCombo() {
        return list.chosen;
      },
      roomTick: (events: readonly GameEvent[]) => { ticks.push(events.map((e) => e.type)); },
    },
    recognizer: { start: () => {}, stop: () => {}, poll: () => ({ sign: {}, shout: {} }), video: {} },
    input: { read: (_yaw: number, out: InputFrame) => Object.assign(out, { attack: false, ult: false }, held), holdBack: () => { heldBack++; } },
    onResults: () => {},
  } as unknown as FightDeps);
  const play = (ticks: number): void => {
    for (let k = 0; k < ticks; k++) {
      fight.step();
      fight.frame(0.5, DT, DT);
    }
  };
  const start = (choice = CHOICE) => {
    fight.setPractice(DEFAULT_ROOM);
    fight.start(choice);
  };
  return { fight, held, presses, stopped, ticks, list, play, start, heldBack: () => heldBack, match: () => fight.match! };
}

describe('the practice room', () => {
  it('is a fight at once, with no clock and no end', () => {
    const { start, play, match } = setUp();
    start();
    expect(match().phase).toBe('fight');
    expect(match().config.endless).toEqual({ meter: true, health: true });
    expect(match().config.roundSeconds).toBe(0);
    match().fighters[1].hp = 0.5;
    play(400);
    expect([match().phase, match().fighters[1].hp]).toEqual(['fight', match().fighters[1].maxHp]);
  });

  it('has an opponent that does what it was set to, and changes it on the way', () => {
    const { fight, start, play, match } = setUp();
    start();
    play(60);
    expect(match().fighters[1].action).toBe('idle');
    fight.setPractice({ ...DEFAULT_ROOM, dummy: 'guard' });
    play(10);
    expect(match().fighters[1].action).toBe('guard');
    fight.setPractice({ ...DEFAULT_ROOM, dummy: 'jump' });
    let highest = 0;
    for (let k = 0; k < 90; k++) {
      play(1);
      highest = Math.max(highest, match().fighters[1].y);
    }
    expect(highest).toBeGreaterThan(0.5);
    fight.setPractice({ ...DEFAULT_ROOM, dummy: 'hard' });
    const swings = fight.counts.swing ?? 0;
    play(600);
    expect(fight.counts.swing ?? 0).toBeGreaterThan(swings);
  });

  it('takes the meter and health settings between two ticks', () => {
    const { fight, start, match } = setUp();
    start();
    fight.setPractice({ ...DEFAULT_ROOM, meter: false, health: false });
    expect(match().config.endless).toEqual({ meter: false, health: false });
  });

  it('starts again from the middle, also in an ultimate', () => {
    const { fight, held, stopped, start, play, match } = setUp();
    start();
    const before = match().fighters.map((f) => [f.x, f.z]);
    held.ult = true;
    play(5);
    held.ult = false;
    expect(match().phase).toBe('ultWindow');
    const heard = stopped.length;
    fight.restart();
    expect([match().phase, match().ult, stopped.length > heard]).toEqual(['fight', null, true]);
    expect(match().fighters.map((f) => [f.x, f.z])).toEqual(before);
    play(5);
    expect(match().phase).toBe('fight');
  });

  it('tells each button once as it goes down', () => {
    const { held, presses, start, play } = setUp();
    start();
    held.attack = true;
    play(5);
    held.attack = false;
    play(2);
    held.attack = true;
    play(1);
    expect(presses).toEqual(['light', 'light']);
  });

  it('shows a taught combo from close by while the opponent stands, and then gives the person the fighter again', () => {
    const { fight, presses, start, play, match } = setUp();
    start();
    fight.setPractice({ ...DEFAULT_ROOM, dummy: 'hard' });
    fight.holdCpu(false);
    fight.showCombo(FIGHTERS.tamsin.combos[0]!);
    for (let k = 0; k < 400 && fight.combo === 'going'; k++) play(1);
    expect(fight.combo).toBe('done');
    // What the game pressed is not told as the person's.
    expect(presses).toEqual([]);
    expect(match().fighters[1].maxHp).toBeGreaterThan(0);
  });

  it('tells its displays of every tick once, with what happened on it', () => {
    const { fight, held, ticks, start } = setUp();
    start();
    fight.place(0, -0.6, 0, 0.6);
    held.attack = true;
    // Several ticks in one picture, as on a slow computer.
    for (let k = 0; k < 10; k++) {
      for (let t = 0; t < 4; t++) fight.step();
      fight.frame(0.5, 4 * DT, 4 * DT);
    }
    expect(ticks).toHaveLength(40);
    expect(ticks.flat().filter((type) => type === 'hit')).toHaveLength(fight.counts['hit']!);
    expect(ticks.filter((types) => types.length === 0).length).toBeGreaterThan(20);
  });

  it('starts again near the wall while a combo that needs it is chosen', () => {
    const { fight, list, start, play, match } = setUp();
    start();
    const middle = match().fighters.map((f) => [f.x, f.z]);
    list.chosen = FIGHTERS.tamsin.combos.find((c) => c.wall)!;
    fight.showCombo(list.chosen);
    const wall = match().fighters.map((f) => [f.x, f.z]);
    play(60);
    fight.restart();
    expect(match().fighters.map((f) => [f.x, f.z])).toEqual(wall);
    list.chosen = FIGHTERS.tamsin.combos.find((c) => !c.wall)!;
    fight.restart();
    expect(match().fighters.map((f) => [f.x, f.z])).toEqual(middle);
  });

  it('holds the buttons back whenever a shown combo is over, and not while it goes on', () => {
    const over: readonly ((f: ReturnType<typeof setUp>) => void)[] = [
      ({ fight, play }) => { for (let k = 0; k < 400 && fight.combo === 'going'; k++) play(1); },
      ({ fight }) => fight.place(0, 0, 0, 3),
      ({ fight }) => fight.end(),
    ];
    for (const end of over) {
      const f = setUp();
      f.start();
      f.fight.showCombo(FIGHTERS.tamsin.combos[0]!);
      f.play(10);
      const before = f.heldBack();
      f.play(5);
      expect([f.fight.combo, f.heldBack()]).toEqual(['going', before]);
      end(f);
      expect(f.fight.combo).not.toBe('going');
      expect(f.heldBack()).toBe(before + 1);
    }
  });

  it('starts nothing again in an ordinary fight, and tells no room of it', () => {
    const { fight, ticks, start, play, match } = setUp();
    start({ player: 'tamsin', cpu: 'juno', difficulty: 'normal' });
    play(120);
    expect(ticks).toEqual([]);
    const x = (match().fighters[0].x += 1);
    fight.restart();
    expect(match().fighters[0].x).toBe(x);
  });
});
