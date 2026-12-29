/** The round flow: intro, a lost round, the KO or time-up that decides the match, and the fight that has no end. */
import type { MatchPhase, MatchState, PlayerIndex } from '../core/types';
import { enter, isDowned, isReeling, nextAction } from './actions';
import { INTRO_TICKS, KO_TICKS, LOSS_TICKS, METER_MAX, ROUND_END_TICKS, TICKS_PER_SECOND } from './constants';
import { integrate, separate, yawTo } from './physics';
import { fall } from './fall';
import { gainMeter } from './resources';
import { clearBuffers, other, resetFighter, slipsOf, type SimFighter, type SimMatch } from './state';
import { stepMoves } from './step';
import { teamShare } from './tag';
import { letGo } from './throw';

export function setPhase(s: SimMatch, phase: MatchPhase): void {
  s.phase = phase;
  s.phaseTick = 0;
}

/** Nothing can hurt anyone any more. What the two are in they finish, and what only a held button keeps up ends. */
function stopFight(s: SimMatch): void {
  s.projectiles.length = 0;
  s.hitStop = 0;
  s.ult = null;
  setPhase(s, 'ko');
  letGo(s);
  for (let k = 0; k < 2; k++) {
    const f = s.fighters[k as PlayerIndex];
    f.invulnerable = f.riseSafe = f.fallen = 0;
    f.pushTicks = 0;
    f.chaseLeft = 0;
    f.bouncing = f.splatArmed = false;
    f.caught = f.passing = 0;
    if (f.action === 'run' || f.action === 'guard') enter(f, 'idle');
    if (f.action === 'glide' || f.action === 'hover') enter(f, 'fall');
  }
}

export function stepIntro(s: SimMatch): void {
  if (s.tick === 1) s.events.push({ type: 'roundStart', round: s.round });
  if (s.phaseTick < INTRO_TICKS) return;
  setPhase(s, 'fight');
  for (let i = 0; i < 2; i++) {
    const f = s.fighters[i as PlayerIndex];
    enter(f, 'idle');
    clearBuffers(f);
  }
  s.events.push({ type: 'fightStart' });
}

/** Whether a round going to `winner` ends the match. */
const decides = (s: SimMatch, winner: PlayerIndex): boolean => s.wins[winner] + 1 >= s.config.roundsToWin;

/** An opener ends with whoever falls. With nobody left to meet it, it has cost nothing. */
function endOpener(s: SimMatch, winner: PlayerIndex | null): void {
  const { owner } = s.ult!;
  if (winner !== other(owner)) {
    s.fighters[owner].meter = METER_MAX;
    enter(s.fighters[owner], 'idle');
  }
  s.ult = null;
  setPhase(s, 'fight');
}

/** A round is over and the match is not: without a tick's pause the next one is under way. */
function goOn(s: SimMatch, winner: PlayerIndex | null, onTime: boolean): void {
  if (winner !== null) {
    s.wins[winner]++;
    s.round++;
  }
  s.timer = s.config.roundSeconds * TICKS_PER_SECOND;
  s.events.push({ type: 'roundLost', who: winner === null ? null : other(winner), round: s.round, onTime });
  if (s.phase === 'ultOpener') endOpener(s, winner);
  for (let k = 0; k < 2; k++) if (winner !== k) fall(s, k as PlayerIndex);
}

/** True when someone is out of health and a round is lost by it. */
export function checkKo(s: SimMatch): boolean {
  const out0 = s.fighters[0].hp <= 0;
  const out1 = s.fighters[1].hp <= 0;
  if (!out0 && !out1) return false;
  const winner = out0 && out1 ? null : out0 ? 1 : 0;
  // Two out at once win nothing, so they never end the match.
  if (winner === null || !decides(s, winner)) {
    goOn(s, winner, false);
    return true;
  }
  stopFight(s);
  s.winner = winner;
  for (let k = 0; k < 2; k++) {
    const i = k as PlayerIndex;
    const f = s.fighters[i];
    if (f.hp > 0 || f.action === 'launched' || f.action === 'down') continue;
    const away = yawTo(s.fighters[other(i)], f);
    enter(f, 'launched');
    f.vx = Math.sin(away) * 4;
    f.vz = Math.cos(away) * 4;
    f.vy = 5;
  }
  s.events.push({ type: 'ko', winner });
  return true;
}

/** The round that decides the match is over. */
function endRound(s: SimMatch): void {
  const winner = s.winner!;
  setPhase(s, 'roundEnd');
  s.wins[winner]++;
  for (let k = 0; k < 2; k++) {
    const f = s.fighters[k as PlayerIndex];
    f.vx = f.vz = 0;
    f.comboHits = 0;
    // Who has lost lying down stays there until the next round, only who still stands goes to their knees.
    if (staysDown(s, k as PlayerIndex, f)) continue;
    enter(f, winner === k ? 'win' : 'lose');
  }
  s.events.push({ type: 'roundEnd', winner });
}

export function timeUp(s: SimMatch): void {
  const a = teamShare(s, 0);
  const b = teamShare(s, 1);
  // A team's share has been reckoned over a change of fighters and may be a rounding error off; no two real ones are that close.
  const winner = Math.abs(a - b) < 1e-9 ? null : a > b ? 0 : 1;
  if (winner !== null && !decides(s, winner)) return goOn(s, winner, true);
  s.events.push({ type: 'timeUp', winner });
  // Level: nobody loses, and the clock starts again.
  if (winner === null) {
    s.timer = s.config.roundSeconds * TICKS_PER_SECOND;
    return;
  }
  s.winner = winner;
  stopFight(s);
  if (atRest(s, 0) && atRest(s, 1)) endRound(s);
}

/** Whoever has lost stays on the floor. */
const staysDown = (s: SimMatch, i: PlayerIndex, f: SimFighter): boolean =>
  f.action === 'down' && (f.hp <= 0 || s.winner !== i);

function atRest(s: SimMatch, i: PlayerIndex): boolean {
  const f = s.fighters[i];
  return f.action === 'idle' || staysDown(s, i, f);
}

/** The end of a round, by a knockout or on time: a knockout has its full length, on time it lasts until both are at rest. */
export function stepKo(s: SimMatch): void {
  for (let k = 0; k < 2; k++) {
    const i = k as PlayerIndex;
    const f = s.fighters[i];
    f.actionTick++;
    const next = staysDown(s, i, f) ? null : nextAction(f);
    if (next !== null) enter(f, next);
    if (f.action !== 'launched' && f.y === 0) {
      f.vx *= 0.8;
      f.vz *= 0.8;
    }
  }
  stepMoves(s);
  integrate(s, 0);
  integrate(s, 1);
  separate(s.fighters[0], s.fighters[1]);
  const onTime = s.fighters[0].hp > 0 && s.fighters[1].hp > 0;
  if (onTime ? atRest(s, 0) && atRest(s, 1) : s.phaseTick >= KO_TICKS) endRound(s);
}

export function stepRoundEnd(s: SimMatch): void {
  s.fighters[0].actionTick++;
  s.fighters[1].actionTick++;
  if (s.phaseTick < ROUND_END_TICKS) return;
  setPhase(s, 'matchEnd');
  s.events.push({ type: 'matchEnd', winner: s.winner! });
}

/** Without an end: so long after the last blow health is full again, and so long after an ultimate the meter. */
const HEAL_AFTER = 90;
const METER_AFTER = 60;

export function startEndless(s: SimMatch): void {
  s.calm = 0;
  s.sinceUlt = METER_AFTER;
}

/** Hit on this tick, held by a blow, or not yet up from one. */
function struck(s: SimMatch, f: SimFighter): boolean {
  const slot = s.clock % LOSS_TICKS;
  // A guarded blow and a throw leave the first mark; health lost to what is no blow leaves the second.
  if (f.contactAt === s.clock || (f.lossClock[slot] === s.clock && f.lossAmount[slot]! > 0)) return true;
  return isReeling(f) || isDowned(f) || f.action === 'held' || f.action === 'stagger' || f.action === 'guardHit'
    || f.action === 'ultVictim';
}

/** Run after every step of a fight without an end: gives back what the practice room does not let run out. */
export function stepEndless(s: SimMatch): void {
  const [a, b] = s.fighters;
  s.calm = struck(s, a) || struck(s, b) ? 0 : s.calm! + 1;
  // One short while it runs, so that the tick on which it ends counts none.
  s.sinceUlt = s.ult ? -1 : s.sinceUlt! + 1;
  for (let k = 0; k < 2; k++) {
    const f = s.fighters[k as PlayerIndex];
    f.slips = slipsOf(f);
    if (s.calm < HEAL_AFTER) continue;
    f.hp = f.maxHp;
    s.bench[k as PlayerIndex].carry = 0;
  }
  if (s.config.endless!.meter && !s.ult && s.sinceUlt >= METER_AFTER) gainMeter(s, 0, METER_MAX);
}

/**
 * Both back to the middle, standing, with health and slips full and nothing of the fight left around them; the tick goes on.
 * The first player's meter is full, the other's empty, or a computer would call its ultimate at once. Only for a fight
 * without an end. It sends no events: whoever calls it starts its own picture and sound anew.
 */
export function restart(state: MatchState): void {
  const s = state as SimMatch;
  if (!s.config.endless) return;
  s.projectiles.length = 0;
  s.hitStop = 0;
  s.ult = null;
  setPhase(s, 'fight');
  for (let k = 0; k < 2; k++) {
    const i = k as PlayerIndex;
    const f = s.fighters[i];
    resetFighter(f, i);
    enter(f, 'idle');
    f.meter = k === 0 ? METER_MAX : 0;
    f.tagWait = 0;
    s.bench[i].carry = 0;
  }
  startEndless(s);
}
