/**
 * The practice room's own displays: the fighter's taught combos at the left, the numbers under the health bars, the
 * person's last presses at the bottom and the way to the settings. Writes to the page only when something has changed.
 */
import type { DeviceKind, PressedButton, RoomSetup } from '../../core/contracts';
import type { ComboRecipe, ComboStep, FighterId, GameEvent, MatchState } from '../../core/types';
import { isFree } from '../../sim/actions';
import { TICKS_PER_SECOND } from '../../sim/constants';
import { FIGHTERS } from '../../sim/fighters';
import type { SimFighter, SimMatch } from '../../sim/state';
import { needsOf } from '../comboNeeds';
import { plateText } from '../controlRows';
import { add, button, h, setText } from '../dom';
import { clearFollow, comboMarks, followCombo, newFollow, type Follow } from './comboMatch';
import './practiceHud.css';

/** How long "Done" stands. */
const DONE_TICKS = TICKS_PER_SECOND;
const KEPT = 8;

const WORDS: Readonly<Record<PressedButton, string>> = {
  light: 'light', heavy: 'heavy', special: 'special', dash: 'dash', jump: 'jump', guard: 'guard', slip: 'slip', ult: 'ultimate',
};
const HINTS: Readonly<Record<DeviceKind, readonly string[]>> = {
  keys: ['B', 'Tab: next combo. H: show it.', 'Backspace: start again.'],
  pad: ['Start', 'Press left stick: next combo.', 'Press right stick: show it. Back: start again.'],
};

export interface PracticeHud {
  el: HTMLElement;
  /** The one chosen in the list, null while the list is put away: then nobody can see which it is. */
  readonly combo: ComboRecipe | null;
  /** A visit begins: the best damage and the presses start anew. */
  enter(): void;
  /** Both have been put back where they begin. */
  restart(): void;
  setup(next: RoomSetup): void;
  setDevice(device: DeviceKind): void;
  press(button: PressedButton): void;
  nextCombo(): void;
  /** Has the game play the chosen combo. */
  showCombo(): void;
  /** After every tick of the fight, also one on which nothing happened. */
  tick(events: readonly GameEvent[], s: MatchState): void;
  update(s: MatchState): void;
}

/** Neither hit nor down nor held by anything: whatever comes now is another combo. */
const couldAct = (f: SimFighter): boolean => isFree(f) && f.action !== 'ultVictim';

interface Row { el: HTMLButtonElement; keys: HTMLElement[]; done: HTMLElement; follow: Follow }

/** `open` asks for the settings, `show` for the game to play a combo. */
export function practiceHud(open: () => void, show: (combo: ComboRecipe) => void): PracticeHud {
  const el = h('div', 'vb-room');

  const opener = add(el, button('', open, 'vb-room-open'));
  add(opener, h('span', '', 'Settings'));
  const openerKey = add(opener, h('kbd'));
  openerKey.setAttribute('aria-hidden', 'true');
  opener.setAttribute('aria-label', 'Practice settings');

  const numbers = add(el, h('div', 'vb-room-numbers'));
  numbers.setAttribute('role', 'group');
  numbers.setAttribute('aria-label', 'Combo numbers');
  const [hitsAt, damageAt, bestAt] = ['Hits', 'Damage', 'Best'].map((name) => {
    const item = add(numbers, h('p'));
    add(item, h('span', '', name));
    return add(item, h('strong', 'vb-room-number', '0'));
  }) as [HTMLElement, HTMLElement, HTMLElement];

  const list = add(el, h('div', 'vb-room-list'));
  list.setAttribute('role', 'group');
  list.setAttribute('aria-label', 'Combos');
  const rowsAt = add(list, h('div', 'vb-room-rows'));
  const showButton = add(list, button('Show it', () => showCombo(), 'vb-room-show'));
  const hints = [add(list, h('p', 'vb-room-hint')), add(list, h('p', 'vb-room-hint'))] as const;

  const strip = add(el, h('div', 'vb-room-keys'));
  strip.setAttribute('aria-hidden', 'true');
  const slots = Array.from({ length: KEPT }, () => {
    const slot = add(strip, h('span', 'vb-room-key'));
    slot.hidden = true;
    return { el: slot, sign: add(slot, h('kbd')), word: add(slot, h('span')) };
  });
  /** The last presses, the oldest first. */
  const presses: PressedButton[] = [];

  let device: DeviceKind = 'keys';
  let fighter: FighterId | null = null;
  let rows: Row[] = [];
  let chosen = 0;
  /** The steps lit on the chosen one. */
  let lit = 0;
  let doneAt = -1;
  let lastTick = 0;
  let hits = 0;
  let damage = 0;
  let best = 0;
  /** The foe could act since the last blow: its numbers stay to be read, and the next one starts them anew. */
  let over = true;
  /** The running combo was begun by the game to show it, so it is nobody's best. */
  let demo = false;
  /** The person has pressed a button since: the next combo is theirs. */
  let acted = false;
  /** Seeds that a shown combo has left in the foe. They are the oldest, so they sprout first. */
  let planted = 0;
  let covered = false;

  function drawNumbers(): void {
    setText(hitsAt, String(hits));
    setText(damageAt, String(damage));
    setText(bestAt, String(best));
  }

  function drawKeys(): void {
    const first = KEPT - presses.length;
    const column = device === 'pad' ? 'pad' : 'keys';
    for (let i = 0; i < KEPT; i++) {
      const slot = slots[i]!;
      const press = i < first ? null : presses[i - first]!;
      slot.el.hidden = press === null;
      if (press === null) continue;
      setText(slot.sign, plateText(press, column));
      setText(slot.word, WORDS[press]);
    }
  }

  const sign = (step: ComboStep): string => plateText(step, device === 'pad' ? 'pad' : 'keys');

  function drawDevice(): void {
    const [key, first, second] = HINTS[device] as [string, string, string];
    setText(openerKey, key);
    setText(hints[0], first);
    setText(hints[1], second);
    if (fighter === null) return;
    const { combos } = FIGHTERS[fighter];
    for (let r = 0; r < rows.length; r++) {
      const { steps } = combos[r]!;
      for (let i = 0; i < steps.length; i++) setText(rows[r]!.keys[i]!, sign(steps[i]!));
    }
    drawKeys();
  }

  /** The chosen row's lit steps and its "Done". */
  function drawSteps(): void {
    const row = rows[chosen];
    if (!row) return;
    const { follow } = row;
    if (follow.done !== lit) {
      lit = follow.done;
      for (let i = 0; i < row.keys.length; i++) row.keys[i]!.classList.toggle('vb-lit', i < lit);
    }
    const done = follow.done === follow.marks.length;
    if (row.done.hidden === done) row.done.hidden = !done;
  }

  function clearChosen(): void {
    const row = rows[chosen];
    if (row) clearFollow(row.follow);
    doneAt = -1;
    drawSteps();
  }

  function choose(index: number): void {
    clearChosen();
    rows[chosen]?.el.setAttribute('aria-pressed', 'false');
    chosen = index;
    rows[chosen]?.el.setAttribute('aria-pressed', 'true');
  }

  function build(id: FighterId): void {
    fighter = id;
    const def = FIGHTERS[id];
    rowsAt.replaceChildren();
    chosen = lit = 0;
    doneAt = -1;
    rows = def.combos.map((combo, r) => {
      const row = add(rowsAt, button('', () => {
        choose(r);
        row.blur();
      }, 'vb-room-combo'));
      const needs = needsOf(combo);
      const pressed = `${combo.name}: ${combo.steps.map((step) => WORDS[step]).join(', ')}`;
      row.setAttribute('aria-label', [pressed, ...needs.map((need) => need.text)].join('. '));
      row.setAttribute('aria-pressed', String(r === 0));
      add(row, h('span', 'vb-room-name', combo.name));
      for (const { text, className } of needs) add(row, h('span', `vb-room-need ${className}`.trim(), text));
      const done = add(row, h('span', 'vb-room-done', 'Done'));
      done.hidden = true;
      done.setAttribute('role', 'status');
      const steps = add(row, h('span', 'vb-room-steps'));
      const keys = combo.steps.map((step) => add(steps, h('kbd', `vb-room-step vb-room-${step}`)));
      return { el: row, keys, done, follow: newFollow(comboMarks(def, combo)) };
    });
    drawDevice();
  }

  const chosenCombo = (): ComboRecipe | null => (fighter === null || list.hidden ? null : FIGHTERS[fighter].combos[chosen]!);

  /** The running combo and its numbers. */
  function restart(): void {
    hits = damage = planted = 0;
    over = true;
    demo = false;
    clearChosen();
    drawNumbers();
  }

  function showCombo(): void {
    showButton.blur();
    const combo = chosenCombo();
    if (!combo) return;
    show(combo);
    restart();
    demo = true;
    acted = false;
  }

  function count(amount: number): void {
    if (over) hits = damage = 0;
    over = false;
    hits++;
    damage += amount;
    if (!demo) best = Math.max(best, damage);
    drawNumbers();
  }

  /** No blow: it adds to a combo that is running and begins none. */
  function sprout(seeds: number, amount: number): void {
    const shown = Math.min(planted, seeds);
    planted -= shown;
    if (!over && shown < seeds) count(Math.round((amount * (seeds - shown)) / seeds));
  }

  drawDevice();

  return {
    el,
    get combo() {
      return chosenCombo();
    },
    enter() {
      best = 0;
      presses.length = 0;
      restart();
      drawKeys();
      if (rows.length > 0) choose(0);
    },
    restart,
    setup(next) {
      list.hidden = !next.combos;
      strip.hidden = !next.keys;
    },
    setDevice(next) {
      if (next === device) return;
      device = next;
      drawDevice();
    },
    press(pressed) {
      acted = true;
      presses.push(pressed);
      if (presses.length > KEPT) presses.shift();
      drawKeys();
    },
    nextCombo() {
      if (rows.length > 0 && !list.hidden) choose((chosen + 1) % rows.length);
    },
    showCombo,
    tick(events, s) {
      const [me, foe] = (s as SimMatch).fighters;
      for (let i = 0; i < events.length; i++) {
        const e = events[i]!;
        if ((e.type === 'hit' || e.type === 'thrown' || e.type === 'ultDamage') && e.by === 0) count(e.damage);
        else if (e.type === 'seedSprout' && e.on === 1) sprout(e.count, e.damage);
      }
      // Who is knocked down loses their seeds.
      planted = Math.min(planted, foe.seeds);
      if (couldAct(foe)) {
        over = true;
        if (demo && acted) {
          demo = false;
          planted = foe.seeds;
        }
      }
      const row = rows[chosen];
      if (!row) return;
      const before = row.follow.done;
      followCombo(row.follow, events, 0, me);
      if (row.follow.done === row.follow.marks.length && before !== row.follow.done) doneAt = s.tick;
    },
    update(s) {
      // Time goes back only when a new fight begins, which may be someone else's.
      if (s.tick < lastTick) restart();
      lastTick = s.tick;
      if (s.fighters[0].id !== fighter) build(s.fighters[0].id);
      if (doneAt >= 0 && s.tick - doneAt > DONE_TICKS) clearChosen();
      else drawSteps();
      const cine = s.phase === 'ultCinematic';
      if (cine !== covered) {
        covered = cine;
        el.classList.toggle('vb-cine', cine);
      }
    },
  };
}
