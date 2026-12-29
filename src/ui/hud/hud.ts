import type { StageStats } from '../../core/contracts';
import type { FighterId, GameEvent, MatchState, PlayerIndex } from '../../core/types';
import { specialReady } from '../../sim/actions';
import { HEALTH_BARS, TICKS_PER_SECOND } from '../../sim/constants';
import type { SimMatch } from '../../sim/state';
import { ticks } from '../art';
import { add, h, markup } from '../dom';
import { placeInCombo } from './comboMatch';
import { firstName } from './partner';
import { hudSide } from './side';
import { clampInt, NUM, ROTATE } from './tables';
import './hud.css';
import './gauge.css';

/** Ticks before a cinematic ends at which the health bars return, so its damage is seen. */
const BARS_BACK = 75;

export interface Hud {
  el: HTMLElement;
  update(s: MatchState, player: PlayerIndex, stats: StageStats): void;
  onEvents(events: readonly GameEvent[], s: MatchState): void;
  showFps(on: boolean): void;
  /** Both were put back where they began without a new match: forgets the combos. */
  reset(): void;
}

export function createHud(): Hud {
  const el = h('div', 'vb-hud');
  const sides = [hudSide(0), hudSide(1)] as const;
  for (const side of sides) el.append(...side.els);

  const clock = add(el, h('div', 'vb-clock'));
  clock.setAttribute('role', 'timer');
  add(clock, markup(`<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47"/>
    ${ticks(0, 330, 12, 37, 44, 'vb-hour')}</svg>`));
  const hand = add(clock, h('span', 'vb-hand'));
  const seconds = add(clock, h('span', 'vb-seconds'));
  // Stands where the number does when a round has no clock.
  const endless = markup(`<svg viewBox="0 0 40 20" aria-hidden="true">
    <path d="M20 10C16 4 13 3 10 3a7 7 0 0 0 0 14c3 0 6-1 10-7s7-7 10-7a7 7 0 0 1 0 14c-3 0-6-1-10-7Z"/></svg>`, 'vb-endless');
  let lastEndless = false;
  const fps = add(el, h('p', 'vb-fps'));
  /** For a screen reader: who has just come on. */
  const comes = add(el, h('p', 'vb-sr'));
  comes.setAttribute('role', 'status');

  let lastSeconds = -1;
  let lastAngle = -1;
  let lastFps = -1;
  let lastCine = 0;
  let lastTick = 0;

  let endlessRoom = false;

  function reset(): void {
    for (const side of sides) side.reset();
    comes.textContent = '';
  }

  return {
    el,
    reset,
    update(s, player, stats) {
      // Time goes back only when a new match begins.
      if (s.tick < lastTick) reset();
      const room = s.config.endless !== undefined;
      if (room !== endlessRoom) {
        endlessRoom = room;
        el.classList.toggle('vb-endless-room', room);
      }
      lastTick = s.tick;
      // 0: in the fight. 1: a cinematic owns the screen. 2: its last moments, with the bars back.
      const cine = s.phase !== 'ultCinematic' || s.ult === null ? 0 : s.phaseTick < s.ult.duration - BARS_BACK ? 1 : 2;
      if (cine !== lastCine) {
        lastCine = cine;
        el.classList.toggle('vb-cine', cine > 0);
        el.classList.toggle('vb-cine-bars', cine === 2);
      }
      const { beat } = s as SimMatch;
      const bars = s.config.healthBars ?? HEALTH_BARS;
      // Two play: each is tagged, and neither is told to press the other's key.
      const friend = s.config.controllers[1] === 'human';
      sides[0].tag(friend);
      sides[1].tag(friend);
      sides[0].update(s.fighters[0], s.wins[0], s.config.roundsToWin, !friend && player === 0, s.fighters[1].id, specialReady(s, 0), beat, bars);
      sides[1].update(s.fighters[1], s.wins[1], s.config.roundsToWin, !friend && player === 1, s.fighters[0].id, specialReady(s, 1), beat, bars);
      const noClock = s.config.roundSeconds === 0;
      if (noClock !== lastEndless) {
        lastEndless = noClock;
        lastSeconds = -1;
        clock.classList.toggle('vb-low', false);
        seconds.textContent = '';
        if (noClock) {
          add(seconds, endless);
          clock.setAttribute('aria-label', 'No time limit');
        } else clock.removeAttribute('aria-label');
      }
      const left = clampInt(Math.ceil(s.timer / TICKS_PER_SECOND), 2000);
      if (!noClock && left !== lastSeconds) {
        lastSeconds = left;
        seconds.textContent = NUM[left]!;
        clock.classList.toggle('vb-low', left <= 10);
      }
      // The hand goes round once a second-hand minute: six degrees for each second played.
      const elapsed = noClock ? 0 : s.config.roundSeconds * TICKS_PER_SECOND - s.timer;
      const angle = clampInt(elapsed / 10, 1_000_000) % 360;
      if (angle !== lastAngle) {
        lastAngle = angle;
        hand.style.transform = ROTATE[angle + 180]!;
      }
      const rate = clampInt(stats.fps, 2000);
      if (rate !== lastFps) {
        lastFps = rate;
        fps.textContent = `${NUM[rate]!} fps`;
      }
    },
    onEvents(events, s) {
      let on: FighterId | null = null;
      for (let i = 0; i < events.length; i++) {
        const e = events[i]!;
        if (e.type === 'hit') {
          const { id, comboHits } = s.fighters[e.by];
          sides[e.by].addHit(e.move, e.damage, id, placeInCombo(events, i, comboHits));
        } else if (e.type === 'slip') sides[e.who].slipSpent();
        else if (e.type === 'tag') {
          // Both sides may change places within one picture, and only what is said last is heard.
          comes.textContent = on === null ? `${firstName(e.to)} comes on` : `${firstName(on)} and ${firstName(e.to)} come on`;
          on = e.to;
        }
      }
    },
    showFps(on) {
      fps.hidden = !on;
    },
  };
}
