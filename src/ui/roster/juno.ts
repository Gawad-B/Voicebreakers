import type { FighterInfo } from './types';

export const JUNO_INFO: FighterInfo = {
  style: 'Gets close and hits hard.',
  rule: 'Her blows build heat, and at full heat her combos end in a steam blast.',
  syllables: ['Ma', 'gu', 'ma'],
  gauge: 'Heat',
  badge: {
    main: '#d6402f',
    deep: '#8e2420',
    // A boiler's hand wheel.
    mark: '<path fill-rule="evenodd" d="M50 16a34 34 0 1 0 .1 0zM50 27a23 23 0 1 1-.1 0z"/><path d="M46 25h8v50h-8zM26 40l4-7l44 26l-4 7zM70 33l4 7l-44 26l-4-7z"/><circle cx="50" cy="50" r="11"/>',
  },
};
