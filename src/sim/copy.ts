import type { MatchState } from '../core/types';
import { blankProjectile, type SimFighter, type SimMatch } from './state';

function copyFighter(from: SimFighter, to: SimFighter): void {
  const { lossAmount, lossClock } = to;
  Object.assign(to, from);
  to.lossAmount = lossAmount;
  to.lossClock = lossClock;
  for (let k = 0; k < from.lossAmount.length; k++) {
    lossAmount[k] = from.lossAmount[k]!;
    lossClock[k] = from.lossClock[k]!;
  }
}

export function copyMatch(from: MatchState, to: MatchState): void {
  const source = from as SimMatch;
  const target = to as SimMatch;
  const { wins, fighters, bench, projectiles, pool, events, ultStore } = target;
  Object.assign(target, source);
  target.wins = wins;
  target.fighters = fighters;
  target.bench = bench;
  target.projectiles = projectiles;
  target.pool = pool;
  target.events = events;
  target.ultStore = ultStore;

  wins[0] = source.wins[0];
  wins[1] = source.wins[1];
  copyFighter(source.fighters[0], fighters[0]);
  copyFighter(source.fighters[1], fighters[1]);
  Object.assign(bench[0], source.bench[0]);
  Object.assign(bench[1], source.bench[1]);
  for (let k = 0; k < source.projectiles.length; k++) {
    const p = (pool[k] ??= blankProjectile());
    Object.assign(p, source.projectiles[k]);
    projectiles[k] = p;
  }
  projectiles.length = source.projectiles.length;
  Object.assign(ultStore, source.ultStore);
  target.ult = source.ult ? ultStore : null;
}
