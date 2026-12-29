import type { FighterId } from '../core/types';

export interface Phrase {
  /** The one word to shout, spelled the way the Japanese voice model's vocabulary has it. */
  word: string;
  kanji: string;
  romaji: string;
}

export const PHRASES: Record<FighterId, Phrase> = {
  tamsin: { word: '真夜中', kanji: '真夜中', romaji: 'Mayonaka' },
  juno: { word: 'マグマ', kanji: 'マグマ', romaji: 'Maguma' },
  ibo: { word: '実り', kanji: '実り', romaji: 'Minori' },
  quill: { word: '花火', kanji: '花火', romaji: 'Hanabi' },
  marlo: { word: '明かり', kanji: '明かり', romaji: 'Akari' },
  nell: { word: '幻', kanji: '幻', romaji: 'Maboroshi' },
  sable: { word: '嵐', kanji: '嵐', romaji: 'Arashi' },
  odalys: { word: 'メロディー', kanji: 'メロディー', romaji: 'Merodi' },
  tavi: { word: 'スピード', kanji: 'スピード', romaji: 'Supido' },
};
