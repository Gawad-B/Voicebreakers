import type { FighterId, FighterState, MoveSlot, PlayerIndex } from '../../core/types';
import { HEALTH_BARS, NO_BEAT, SLIP_MAX } from '../../sim/constants';
import { FIGHTERS } from '../../sim/fighters';
import { recipeMoves } from '../../sim/recipe';
import { ON_BEAT } from '../../sim/traits/odalys';
import { gear } from '../art';
import { add, h, markup, pop } from '../dom';
import { comboName, type NamedMoves } from './comboMatch';
import { FIGHTER_INFO } from '../fighterInfo';
import { gauge, gaugeShape, SEEDS } from './gauge';
import { health } from './health';
import { partnerBadge } from './partner';
import { slipPips } from './slips';
import { clampInt, NUM, SCALE_X } from './tables';

const COMBO_NAME_MS = 1500;
/** Counts from which the counter grows and changes colour. */
const BIG_COMBO = 8;
const HUGE_COMBO = 12;

const named = (id: FighterId): readonly NamedMoves[] =>
  FIGHTERS[id].combos.map((c) => ({ name: c.name, moves: recipeMoves(FIGHTERS[id], c) }));


export interface HudSide {
  els: HTMLElement[];
  /**
   * `charged`: whether the rules let the special start now. Without it that is when its cooldown is over.
   * `beat`: ticks to the nearest beat of the fight. `bars`: how many health bars this match gives each.
   */
  update(f: FighterState, wins: number, roundsToWin: number, isPlayer: boolean, foe: FighterId, charged?: boolean, beat?: number, bars?: number): void;
  /** A hit this fighter landed, the `place`th of its combo. */
  addHit(move: MoveSlot, damage: number, by: FighterId, place: number): void;
  slipSpent(): void;
  /** Shows "P1" or "P2" beside the name, while two play. */
  tag(on: boolean): void;
  /** Forgets the combo of the match before. */
  reset(): void;
}

export function hudSide(index: PlayerIndex): HudSide {
  const side = index === 0 ? 'left' : 'right';
  const top = h('div', `vb-bar vb-${side}`);
  const bar = health();
  add(top, bar.el);
  const guard = add(add(top, h('div', 'vb-guard')), h('div', 'vb-guard-fill'));
  const under = add(top, h('div', 'vb-under'));
  const badge = add(under, h('p', `vb-tag vb-p${index + 1}`, `P${index + 1}`));
  badge.hidden = true;
  const name = add(under, h('p', 'vb-name'));
  const slips = slipPips();
  add(under, slips.el);
  const partner = partnerBadge();
  add(under, partner.el);
  const seeds = add(under, h('div', 'vb-seeds'));
  seeds.setAttribute('role', 'meter');
  seeds.setAttribute('aria-label', 'Seeds planted');
  add(seeds, h('span', '', 'Seeds'));
  const seedDots = Array.from({ length: SEEDS }, () => add(seeds, h('i')));
  seeds.hidden = true;
  let foeId = '';
  let beats = false;
  let lastSeeds = -1;
  const wins = add(under, h('div', 'vb-wins'));
  const meter = gauge(side);
  const combo = h('div', `vb-combo vb-${side}`);
  const count = add(combo, h('p', 'vb-combo-count'));
  add(combo, h('p', 'vb-combo-word', 'hits'));
  const total = add(combo, h('p', 'vb-combo-damage'));
  const title = h('p', `vb-combo-name vb-${side}`);
  const recipes = new Map<FighterId, readonly NamedMoves[]>();
  /** The running combo's hits; only the first `landedCount` are its own. */
  const landed: MoveSlot[] = [];
  let landedCount = 0;

  let id: FighterId | null = null;
  let lastGuard = -1;
  let lastWait = 0;
  /** How long the wait for the special was when it began: not all fighters have the same. */
  let wait = 0;
  /** The same for one who is off the court, for when they are back. */
  const waits = new Map<FighterId, number>();
  let lastWins = -1;
  let lastRounds = -1;
  let lastCombo = 0;
  let damage = 0;
  let lastDamage = -1;
  let player: boolean | null = null;

  const hideTitle = (): void => title.getAnimations().forEach((a) => a.cancel());

  return {
    els: [top, meter.el, combo, title],
    addHit(move, amount, by, place) {
      const first = place <= 1;
      damage = (first ? 0 : damage) + amount;
      if (first) landedCount = 0;
      landed[landedCount++] = move;
      let known = recipes.get(by);
      if (!known) recipes.set(by, known = named(by));
      const found = comboName(known, landed, landedCount);
      if (found === null) return;
      title.textContent = found;
      hideTitle();
      title.animate([{ opacity: 1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], COMBO_NAME_MS);
    },
    reset() {
      landedCount = damage = 0;
      hideTitle();
      bar.reset();
      partner.reset();
      waits.clear();
      wait = lastWait = 0;
      // A gear is not lit anew for a match that has just begun.
      lastRounds = -1;
    },
    slipSpent: slips.spent,
    tag(on) {
      if (badge.hidden === on) badge.hidden = !on;
    },
    update(f, won, roundsToWin, isPlayer, foe, charged = f.specialCooldown === 0, beat = NO_BEAT, bars = HEALTH_BARS) {
      if (f.id !== id) {
        if (id !== null) {
          // Somebody else has come on: their own wait, and a combo of their own names.
          waits.set(id, wait);
          // It may have begun only as they left, with what they had out.
          wait = Math.max(waits.get(f.id) ?? 0, f.specialCooldown);
          lastWait = f.specialCooldown;
          landedCount = 0;
        }
        id = f.id;
        const def = FIGHTERS[f.id];
        const info = FIGHTER_INFO[f.id];
        name.textContent = def.name;
        top.style.setProperty('--fighter', info.badge.main);
        const shape = gaugeShape(def.gauge);
        meter.setKind(shape, info.gauge ?? '');
        beats = shape.beats === true;
        slips.setCount(def.slips ?? SLIP_MAX);
      }
      if (foe !== foeId) {
        foeId = foe;
        seeds.hidden = FIGHTERS[foe].gauge !== 'seeds';
        lastSeeds = -1;
      }
      if (!seeds.hidden && f.seeds !== lastSeeds) {
        lastSeeds = f.seeds;
        seeds.setAttribute('aria-valuenow', NUM[clampInt(f.seeds, SEEDS)]!);
        for (let i = 0; i < SEEDS; i++) seedDots[i]!.classList.toggle('vb-on', i < f.seeds);
      }
      if (isPlayer !== player) {
        player = isPlayer;
        meter.setPrompt(isPlayer ? 'Press U: ultimate' : 'Ultimate ready');
      }
      bar.update(f.hp, f.maxHp, bars, (f.fallen ?? 0) > 0);
      const stamina = clampInt(f.guardStamina * 10, 1000);
      if (stamina !== lastGuard) {
        lastGuard = stamina;
        guard.style.transform = SCALE_X[stamina]!;
      }
      if (roundsToWin !== lastRounds) {
        lastRounds = roundsToWin;
        lastWins = -1;
        wins.replaceChildren();
        for (let i = 0; i < roundsToWin; i++) add(wins, markup(gear(), 'vb-win'));
      }
      if (won !== lastWins) {
        // The gear of a round just won lights up with a short pop.
        if (lastWins >= 0 && won > lastWins) {
          pop(wins.children[won - 1]!, [{ transform: 'scale(1)' }, { transform: 'scale(1.9) rotate(45deg)', offset: 0.35 }, { transform: 'scale(1) rotate(90deg)' }], 450);
        }
        lastWins = won;
        wins.setAttribute('aria-label', `Rounds won: ${won}`);
        for (let i = 0; i < wins.children.length; i++) wins.children[i]!.classList.toggle('vb-on', i < won);
      }
      // Kept back by something that is no wait, such as kites still out, it has nothing to show.
      if (f.specialCooldown > lastWait) wait = f.specialCooldown;
      lastWait = f.specialCooldown;
      const waiting = f.specialCooldown > 0 ? 1 - f.specialCooldown / wait : 0;
      meter.set(f.meter, charged ? 1 : waiting);
      const heat = FIGHTERS[f.id].gauge === 'heat';
      meter.setOwn(heat ? f.heat : f.own, heat && f.overheat > 0);
      meter.setBeat(beats && Math.abs(beat) <= ON_BEAT);
      slips.update(f.slips);
      partner.update(f.partner, f.tagWait);
      const hits = f.comboHits;
      if (hits !== lastCombo) {
        lastCombo = hits;
        combo.classList.toggle('vb-on', hits >= 2);
        combo.classList.toggle('vb-big', hits >= BIG_COMBO && hits < HUGE_COMBO);
        combo.classList.toggle('vb-huge', hits >= HUGE_COMBO);
        if (hits >= 2) count.textContent = NUM[clampInt(hits, 2000)]!;
      }
      const shown = clampInt(damage, 2000);
      if (hits >= 2 && shown !== lastDamage) {
        lastDamage = shown;
        total.textContent = `${NUM[shown]!} damage`;
      }
    },
  };
}
