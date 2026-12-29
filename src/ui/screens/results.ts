import type { UiHandlers } from '../../core/contracts';
import type { MatchState, PlayerIndex } from '../../core/types';
import { FIGHTERS } from '../../sim/fighters';
import { add, button, h } from '../dom';
import { firstName } from '../hud/partner';
import type { Screen } from './types';

export interface ResultsScreen extends Screen {
  fill(s: MatchState, player: PlayerIndex): void;
}

export function resultsScreen(handlers: UiHandlers, onChange: () => void): ResultsScreen {
  const el = h('section', 'vb-screen vb-results');
  el.setAttribute('aria-label', 'Results');
  const plate = add(el, h('div', 'vb-plate'));
  const verdict = add(plate, h('p', 'vb-verdict'));
  const winnerName = add(plate, h('h2', 'vb-winner'));
  const rounds = add(plate, h('p', 'vb-rounds'));
  const health = add(plate, h('div', 'vb-health-left'));
  const rows = [0, 1].map(() => {
    const row = add(health, h('p', 'vb-stat'));
    const name = add(row, h('span'));
    const track = add(row, h('span', 'vb-stat-track'));
    const fill = add(track, h('span', 'vb-stat-fill'));
    const value = add(row, h('span', 'vb-stat-value'));
    return { name, fill, value };
  });
  const actions = add(plate, h('div', 'vb-results-actions'));
  actions.dataset.row = '';
  add(actions, button('Rematch', () => handlers.onRematch(), 'vb-big'));
  add(actions, button('Change fighter', onChange));

  return {
    el,
    fill(s, player) {
      const winner: PlayerIndex = s.wins[0] >= s.wins[1] ? 0 : 1;
      const won = s.fighters[winner];
      const names = won.partner === null ? FIGHTERS[won.id].name : `${firstName(won.id)} and ${firstName(won.partner)}`;
      // Two people: the player is named, and whom they played stands under it.
      const friend = s.config.controllers[1] === 'human';
      verdict.textContent = friend ? `Player ${winner + 1} wins` : winner === player ? 'You win' : 'You lose';
      winnerName.textContent = friend ? names : `${names} ${won.partner === null ? 'wins' : 'win'}`;
      // Of one round there is no score to tell.
      rounds.hidden = s.config.roundsToWin === 1;
      rounds.textContent = `Rounds ${s.wins[winner]} to ${s.wins[winner === 0 ? 1 : 0]}`;
      rows.forEach((row, i) => {
        const f = s.fighters[i as PlayerIndex];
        const share = Math.max(0, f.hp / f.maxHp);
        row.name.textContent = f.partner === null ? FIGHTERS[f.id].name : `${firstName(f.id)} & ${firstName(f.partner)}`;
        row.fill.style.transform = `scaleX(${share})`;
        row.value.textContent = `${Math.ceil(share * 100)}%`;
      });
    },
  };
}
