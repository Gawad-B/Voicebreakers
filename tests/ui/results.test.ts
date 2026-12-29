import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UiHandlers } from '../../src/core/contracts';
import { resultsScreen } from '../../src/ui/screens/results';
import { newMatch } from '../sim/helpers';
import { faked, fakePage } from './fakeDom';

beforeEach(fakePage);
afterEach(() => vi.unstubAllGlobals());

/** What the screen says of a match over this many won rounds. */
function shown(roundsToWin: number, wins: [number, number]) {
  const s = newMatch({ roundsToWin, controllers: ['human', 'cpu'] });
  s.wins = wins;
  const screen = resultsScreen({} as UiHandlers, () => {});
  screen.fill(s, 0);
  const el = faked(screen.el);
  const rounds = el.find('vb-rounds');
  return [el.find('vb-verdict').textContent, rounds.hidden ? null : rounds.textContent];
}

describe('the results', () => {
  it('tell the rounds of a best of three', () => {
    expect(shown(2, [2, 1])).toEqual(['You win', 'Rounds 2 to 1']);
    expect(shown(2, [0, 2])).toEqual(['You lose', 'Rounds 2 to 0']);
  });

  it('name both of a team, whoever is on the court first', () => {
    const s = newMatch({ fighters: ['tamsin', 'juno'], partners: ['ibo', 'quill'], controllers: ['human', 'cpu'] });
    s.wins = [2, 0];
    const screen = resultsScreen({} as UiHandlers, () => {});
    screen.fill(s, 0);
    const el = faked(screen.el);
    expect(el.find('vb-winner').textContent).toBe('Tamsin and Ibo win');
    expect(el.find('vb-health-left').children.map((row) => row.children[0]!.textContent)).toEqual(['Tamsin & Ibo', 'Juno & Quill']);
  });

  it('of two people name the player, with the fighter under it', () => {
    const s = newMatch();
    s.wins = [0, 2];
    const screen = resultsScreen({} as UiHandlers, () => {});
    screen.fill(s, 0);
    const el = faked(screen.el);
    expect([el.find('vb-verdict').textContent, el.find('vb-winner').textContent]).toEqual(['Player 2 wins', 'Juno Kettle']);
  });

  it('have no score to tell of a best of one', () => {
    expect(shown(1, [1, 0])).toEqual(['You win', null]);
    expect(shown(1, [0, 1])).toEqual(['You lose', null]);
  });
});
