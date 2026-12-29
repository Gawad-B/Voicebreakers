/** The practice room's settings, on a panel that lies over the standing fight. */
import type { PlaceId, RoomSetup, UiHandlers } from '../../core/contracts';
import type { Dummy } from '../../core/types';
import { PLACE_IDS } from '../../render/arena/places/names';
import { add, button, h } from '../dom';
import { DEFAULT_ROOM } from '../fightOptions';
import { arenaRow, choiceRow, panelFrame, panelRow, pickRow, turn } from './panelRows';
import type { Screen } from './types';

const DUMMIES: readonly Dummy[] = ['still', 'guard', 'guardAfter', 'jump', 'easy', 'normal', 'hard'];
const DUMMY_NAMES: Readonly<Record<Dummy, string>> = {
  still: 'Stands still', guard: 'Guards', guardAfter: 'Guards after the first hit', jump: 'Jumps',
  easy: 'Fights back: easy', normal: 'Fights back: normal', hard: 'Fights back: hard',
};

export interface RoomActions {
  /** Back to the fight. */
  close(): void;
  restart(): void;
  /** To the pause screen, with its moves and controls. */
  pause(): void;
  leave(): void;
  /** Something was changed. */
  changed(setup: RoomSetup): void;
}

export interface PracticeSettings extends Screen {
  /** The arena the fight is in: what the row shows until another is chosen. */
  setPlace(place: PlaceId): void;
}

export function practiceSettings(handlers: UiHandlers, actions: RoomActions): PracticeSettings {
  const { veil, panel } = panelFrame('Practice settings', () => {
    handlers.onSound('uiBack');
    actions.close();
  });
  // Its own name: the battle settings are found by theirs.
  veil.className = 'vb-screen vb-room-settings';
  /** Kept for the next visit as long as the page is open. */
  let setup: RoomSetup = DEFAULT_ROOM;
  let standing: PlaceId = PLACE_IDS[0]!;
  const shows: (() => void)[] = [];
  function mark(): void {
    for (const show of shows) show();
  }
  function change(patch: Partial<RoomSetup>): void {
    setup = { ...setup, ...patch };
    mark();
    handlers.onRoom(setup);
    actions.changed(setup);
  }

  const opponent = pickRow(panel, 'Opponent', (by) => change({ dummy: turn(DUMMIES, setup.dummy, by) }));
  opponent.item.dataset.autofocus = '';
  shows.push(() => opponent.show(DUMMY_NAMES[setup.dummy]));
  shows.push(choiceRow(panel, 'Your meter', [[true, 'Always full'], [false, 'As in a fight']], () => setup.meter, (meter) => change({ meter })).show);
  shows.push(choiceRow(panel, 'Your health', [[true, 'Never empty'], [false, 'As in a fight']], () => setup.health, (health) => change({ health })).show);

  const shown = panelRow(panel, 'Show');
  for (const [key, label] of [['keys', 'Your keys'], ['combos', 'Combos']] as const) {
    const toggle = add(shown, button(label, () => change({ [key]: !setup[key] }), 'vb-toggle'));
    shows.push(() => toggle.setAttribute('aria-pressed', String(setup[key])));
  }
  shows.push(arenaRow(panel, PLACE_IDS, () => setup.place ?? standing, (place) => change({ place })));

  add(panel, button('Start again', actions.restart, 'vb-wide'));
  const ways = add(panel, h('div', 'vb-choice'));
  ways.dataset.row = '';
  add(ways, button('Pause menu', actions.pause));
  add(ways, button('Leave', actions.leave));
  add(panel, button('Done', actions.close, 'vb-big vb-done'));
  mark();

  return {
    el: veil,
    layer: panel,
    back: actions.close,
    options: actions.close,
    setPlace(place) {
      standing = place;
      mark();
    },
  };
}
