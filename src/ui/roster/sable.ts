import type { FighterInfo } from './types';

export const SABLE_INFO: FighterInfo = {
  style: 'One step, one thrust.',
  rule: 'Hits hardest with the very tip of the umbrella.',
  syllables: ['A', 'ra', 'shi'],
  gauge: 'wave',
  badge: {
    main: '#5b6f99',
    deep: '#353b45',
    // A closed umbrella held point down, its crook at the top, and one large drop under the point.
    mark: '<g transform="translate(6 6) scale(.88)"><path d="M47 22V13a10.5 10.5 0 0 1 21 0v5h-6v-5a4.5 4.5 0 0 0-9 0v9z"/><path d="M36 21l7 5l7-5l7 5l7-5c2 16-4 30-12 44h-4c-8-14-14-28-12-44z"/><path d="M48.5 64h3v7h-3z"/><path d="M50 67c3 7 12 13 12 21a12 11 0 0 1-24 0c0-8 9-14 12-21z"/></g>',
  },
};
