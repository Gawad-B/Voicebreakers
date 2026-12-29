/** The whole story in order, what the last choice asks, and how it ends. */
import { BLANK_TAGS, FIVE_NAMES, NO_SUCH_ADDRESS, THE_DARK_LAMP, THE_SECOND_KITE } from './chaptersOne';
import { FULL_HOUSE, MIDNIGHT, THE_NAME_IN_THE_COAT, WRONG_WORDS } from './chaptersTwo';
import type { Chapter, Ending } from './types';

export const CHAPTERS: readonly Chapter[] = [
  NO_SUCH_ADDRESS, THE_SECOND_KITE, FIVE_NAMES, BLANK_TAGS, THE_DARK_LAMP, WRONG_WORDS, FULL_HOUSE, THE_NAME_IN_THE_COAT, MIDNIGHT,
];

/** What the last screen says: the two words, and that silence is an answer as well. */
export const CHOICE = {
  okaeri: { word: 'Okaeri', means: 'Welcome home. Call Ida back.' },
  sayonara: { word: 'Sayonara', means: 'Goodbye. Give the fog your own name.' },
  silence: { word: '', means: 'Or say nothing, until the fog grows tired.' },
} as const;

export const ENDINGS: readonly Ending[] = [
  { id: 'okaeri', title: 'Two Chairs', lines: [
    { who: 'tamsin', text: 'Okaeri.', shot: 'left', fog: 1 },
    { who: null, text: 'The fog opens. A young woman stands on the roof in her nightdress and shivers.', shot: 'both', fog: 0.5 },
    { who: 'ida', text: 'Excuse me. I am looking for my sister. She is about my age.', shot: 'right' },
    { who: 'tamsin', text: 'I am sorry. I live alone.', shot: 'left' },
    { who: null, text: 'The eight others are gone, and nobody knows that they are gone.', shot: 'place', fog: 0.2 },
    { who: 'tamsin', text: 'You are shaking. Come in. Have you eaten?', shot: 'left' },
    { who: null, text: 'Two strangers sit down on two chairs. The soup is enough for nine.', shot: 'behind', fog: 0 },
  ] },
  { id: 'sayonara', title: 'Morning', lines: [
    { who: 'tamsin', text: 'Sayonara.', shot: 'left', fog: 1 },
    { who: null, text: 'She gives the fog her own name. It had not expected that.', shot: 'place' },
    { who: null, text: 'Above her something clicks. The hand of the clock moves.', shot: 'behind', left: 'gone', fog: 0.6 },
    { who: null, text: 'Twelve strokes. Then, for the first time in eleven years, one minute past midnight.', shot: 'place', fog: 0.2 },
    { who: null, text: 'A courier runs down a street, with a small boy on their back. On a roof two people dance. Seven people say good morning to a boiler.', fog: 0 },
    { who: null, text: 'Somewhere someone starts to play, and everyone knows how it goes.' },
    { who: null, text: 'In a workshop under the tower a girl finds two chairs and a pot of soup, still warm.', shot: 'place' },
    { who: 'nell', text: 'Who lived here?' },
  ] },
  { id: 'silence', title: 'The Names', lines: [
    { who: null, text: 'Tamsin says nothing.', shot: 'left', fog: 1 },
    { who: 'fog', text: 'One name. Just one. You need only say it.', shot: 'place' },
    { who: null, text: 'She presses both hands to her mouth. She stands like that until it gets light.', shot: 'behind', fog: 0.7 },
    { who: null, text: 'The fog waits. Then it grows thin, and then it is only weather.', shot: 'place', fog: 0 },
    { who: null, text: 'Nobody comes back. Nobody else is ever taken.' },
    { who: null, text: 'She writes down every name she still knows, and reads them aloud every evening, to an empty chair.', shot: 'left' },
    { who: 'tamsin', text: 'Tavi. Quill. Juno. Ibo. Marlo. Odalys. Nell. Sable.' },
    { who: 'tamsin', text: 'And one more. I had a sister. I do not know her name. Good night, all of you.' },
  ] },
];
