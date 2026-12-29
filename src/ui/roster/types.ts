import type { Badge } from '../art';

/** What the menus and the HUD say about one fighter, beside the rules. */
export interface FighterInfo {
  /** One line about how the fighter plays. */
  style: string;
  /** What only this fighter does, in one sentence. */
  rule: string;
  /** The word to shout, split into syllables. */
  syllables: readonly string[];
  /** What the fighter's own gauge is called, for one who has a gauge. */
  gauge?: string;
  badge: Badge;
}
