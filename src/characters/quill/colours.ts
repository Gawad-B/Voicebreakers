import { SHIRT_WHITE, SLEEVE_WHITE } from '../meshBuilder';

/** Their own among the nine: saffron, white and ink blue; teal and coral only on kites, glove, sash and ribbon. */
export const QUILL_COLOURS = {
  skin: 0xd29a70, skinDeep: 0xb87f5a,
  ink: 0x1d2a5e, inkLight: 0x2d4184, stubble: 0x5d4a66,
  saffron: 0xf2a210, saffronDeep: 0xbf6f06,
  white: SHIRT_WHITE, wrist: SLEEVE_WHITE, tie: 0x27336b,
  teal: 0x0c9bb0, tealDeep: 0x075a70, glove: 0x10808f, gloveDeep: 0x0a5463,
  coral: 0xff6552, coralDeep: 0xcf3f37,
  wrap: 0xbcab90, wrapDeep: 0x8d7a66,
  shoe: 0x2a2f55, sole: 0xc59c62, toggle: 0x6d4326,
  brass: 0xe0b04a, thread: 0xf1e8d0, bamboo: 0xc9a24e,
} as const;
