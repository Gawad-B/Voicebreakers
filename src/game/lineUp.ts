/** Who stands where in the fight that was chosen. */
import type { MatchChoice } from '../core/contracts';
import { FIGHTER_IDS } from '../ui/fighterInfo';

/** One model per fighter, so nobody can stand in two places: whoever is named twice makes way for someone free. */
export function lineUp(choice: MatchChoice): MatchChoice {
  const asked = [choice.player, choice.cpu, ...(choice.partners ?? [])];
  const all = asked.slice();
  for (let i = 1; i < all.length; i++) {
    if (all.indexOf(all[i]!) < i) all[i] = FIGHTER_IDS.find((free) => !asked.includes(free) && !all.includes(free))!;
  }
  const [player, cpu, mine, theirs] = all;
  return mine === undefined ? { ...choice, player: player!, cpu: cpu! } : { ...choice, player: player!, cpu: cpu!, partners: [mine, theirs!] };
}
