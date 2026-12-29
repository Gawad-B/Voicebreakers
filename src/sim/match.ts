import type { GameEvent, InputFrame, MatchConfig, MatchState, PlayerIndex, UltSignal } from '../core/types';
import { NO_BEAT, TICKS_PER_SECOND } from './constants';
import { settleChase } from './chase';
import { dropBrokenCombos, resolveMelee, trackFreedom } from './combat';
import { controlFighter, recordButtons, standsStill } from './control';
import { integrate, separate } from './physics';
import { dropShots, stepProjectiles } from './projectiles';
import { tickResources } from './resources';
import { checkKo, startEndless, stepEndless, stepIntro, stepKo, stepRoundEnd, timeUp } from './rounds';
import { trySlip } from './slip';
import { createFighter, type SimMatch } from './state';
import { stepMoves } from './step';
import { createBench, stepTags } from './tag';
import { resolveGrabs, stepThrows } from './throw';
import { TRAITS } from './traits';
import { stepCinematic, stepOpener, stepWindow, tryStartUlt } from './ultimate';

export { copyMatch } from './copy';

export function createMatch(config: MatchConfig): MatchState {
  const s: SimMatch = {
    config,
    tick: 0,
    phase: 'intro',
    phaseTick: 0,
    round: 1,
    wins: [0, 0],
    timer: config.roundSeconds * TICKS_PER_SECOND,
    fighters: [createFighter(config.fighters[0], config, 0), createFighter(config.fighters[1], config, 1)],
    bench: [createBench(config, 0), createBench(config, 1)],
    projectiles: [],
    ult: null,
    hitStop: 0,
    winner: null,
    rng: config.seed >>> 0,
    clock: 0,
    beat: NO_BEAT,
    nextProjectileId: 1,
    events: [],
    pool: [],
    ultStore: { owner: 0, tier: 'full', signOk: false, shoutOk: false, shoutPower: 0, holdTicks: 0, duration: 0 },
  };
  if (config.endless) startEndless(s);
  return s;
}

function duringMove(s: SimMatch, i: PlayerIndex): void {
  const f = s.fighters[i];
  if (f.action === 'attack') TRAITS[f.id].during?.(s, i, f.move!);
}

function stepFight(s: SimMatch, inputs: readonly [InputFrame, InputFrame]): void {
  if (s.hitStop > 0) {
    s.hitStop--;
    // Frozen time is held time too.
    for (let k = 0; k < 2; k++) if (s.fighters[k as PlayerIndex].heldTicks > 0) s.fighters[k as PlayerIndex].heldTicks++;
    return;
  }
  s.clock++;
  if (s.phase === 'fight' && tryStartUlt(s)) return;
  trySlip(s, 0);
  trySlip(s, 1);
  stepTags(s);
  const still0 = standsStill(s.fighters[0]);
  const still1 = standsStill(s.fighters[1]);
  for (let k = 0; k < 2; k++) controlFighter(s, k as PlayerIndex, inputs[k as PlayerIndex]);
  stepThrows(s);
  stepMoves(s);
  if (!still0) duringMove(s, 0);
  if (!still1) duringMove(s, 1);
  integrate(s, 0);
  integrate(s, 1);
  settleChase(s, 0);
  settleChase(s, 1);
  separate(s.fighters[0], s.fighters[1]);
  stepProjectiles(s);
  resolveMelee(s);
  // After the blows: one that lands on the tick of a grab wins over it.
  resolveGrabs(s);
  if (s.phase === 'ultOpener') stepOpener(s);
  tickResources(s);
  // Whatever ended them, before anyone sees them again: a blow may hold the next tick back.
  dropShots(s);
  dropBrokenCombos(s);
  trackFreedom(s.fighters[0]);
  trackFreedom(s.fighters[1]);
  // The opener may have just started a cinematic, which settles its own knockout.
  if (s.phase !== 'fight' && s.phase !== 'ultOpener') return;
  if (checkKo(s)) return;
  if (s.config.roundSeconds === 0 || s.config.endless) return;
  if (s.timer > 0) s.timer--;
  if (s.timer === 0 && s.phase === 'fight') timeUp(s);
}

/** `beat`: ticks from this tick to the nearest beat of the fight, negative once that one has passed. */
export function stepMatch(
  s: MatchState, inputs: readonly [InputFrame, InputFrame], signal: UltSignal | null, beat = NO_BEAT,
): readonly GameEvent[] {
  const m = s as SimMatch;
  m.beat = beat;
  m.events.length = 0;
  m.tick++;
  m.phaseTick++;
  recordButtons(m, m.fighters[0], inputs[0]);
  recordButtons(m, m.fighters[1], inputs[1]);
  switch (m.phase) {
    case 'intro':
      stepIntro(m);
      break;
    case 'fight':
    case 'ultOpener':
      stepFight(m, inputs);
      break;
    case 'ultWindow':
      stepWindow(m, signal);
      break;
    case 'ultCinematic':
      stepCinematic(m);
      break;
    case 'ko':
      stepKo(m);
      break;
    case 'roundEnd':
      stepRoundEnd(m);
      break;
    case 'matchEnd':
      break;
  }
  if (m.config.endless) stepEndless(m);
  return m.events;
}
