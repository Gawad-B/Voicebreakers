import type { PlaceId } from '../../../core/contracts';
import { GROVE } from './grove';
import { HARBOUR } from './harbour';
import { PLAYHOUSE } from './playhouse';
import { STATION } from './station';
import { TOWER } from './tower';
import type { Place } from './types';

/** Every place that is built so far. */
export const PLACES: readonly Place[] = [TOWER, HARBOUR, GROVE, PLAYHOUSE, STATION];

export function placeOf(id: PlaceId): Place {
  const place = PLACES.find((each) => each.id === id);
  if (!place) throw new Error(`No place is built for ${id}`);
  return place;
}
