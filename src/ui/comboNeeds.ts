/** What a taught combo needs besides its buttons, as the move list and the practice room say it. */
import type { ComboRecipe } from '../core/types';

export interface Need { text: string; className: string }

const WALL: Need = { text: 'Near the wall', className: '' };
const HOT: Need = { text: 'In Overheat', className: 'vb-hot' };

export const needsOf = ({ wall, hot }: ComboRecipe): readonly Need[] => [...(wall ? [WALL] : []), ...(hot ? [HOT] : [])];
