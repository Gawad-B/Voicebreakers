/** What each place is called, in the order it is offered. Apart from the places, so that the menus need none of them. */
import type { PlaceId } from '../../../core/contracts';

export const PLACE_NAMES: Readonly<Record<PlaceId, string>> = {
  tower: 'Clock tower',
  harbour: 'Drowned harbour',
  grove: 'Dead orchard',
  playhouse: 'Empty theatre',
  station: 'Last train station',
};

export const PLACE_IDS = Object.keys(PLACE_NAMES) as PlaceId[];
