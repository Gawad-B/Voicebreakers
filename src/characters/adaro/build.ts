/**
 * Quill Adaro, kite dancer: her measures and her colours. 1.62 m with the hair and seven and a quarter heads: light, long in the leg.
 * Elbows and hands stand as far out as in the old body, so that her poses still fit.
 */
import type { HeadDims } from '../head';
import type { Proportions } from '../rig';

export const PROPORTIONS: Proportions = {
  hips: [0, 0.9, 0], spine1: [0, 0.98, 0], spine2: [0, 1.065, 0], spine3: [0, 1.15, 0], neck: [0, 1.257, -0.012], head: [0, 1.347, -0.006],
  shoulder: [0.028, 1.232, 0], upperArm: [0.14, 1.24, 0], foreArm: [0.385, 1.24, 0], hand: [0.609, 1.24, 0],
  thigh: [0.08, 0.9, 0], shin: [0.088, 0.49, 0.006], foot: [0.095, 0.085, -0.012], toe: [0.097, 0.033, 0.098],
  handScale: 0.95,
};

/** Chin to crown without the hair. */
export const HEAD: HeadDims = { height: 0.225, chinY: 1.335, round: 1, scale: 1 };

/** Each colour as it looks in full light. What it is made of and its colour in the shade are in `materials.ts`. */
export const C = {
  skin: 0xcf9a72, stubble: 0x8d6f68, nail: 0xe0b394, dot: 0xf6efe6,
  hair: 0x2a3c7c, hairDeep: 0x1f2d62,
  saffron: 0xe39a24, saffronDeep: 0xb06a17, inner: 0xeee6da,
  teal: 0x1c8494, tealDeep: 0x12596b, coral: 0xe2604c, coralDeep: 0xb53f38,
  white: 0xe6e1e4, tie: 0x2b3566, wrap: 0xc9b795, wrapDeep: 0xa08c6e, tape: 0xe9e2d6,
  glove: 0x1a7584, gloveDeep: 0x0f4d5c, shoe: 0x2c335c, sole: 0xb98f5b, toggle: 0x67402a,
  brass: 0xcc9445, brassPale: 0xebc583, brassDeep: 0x935c30, thread: 0xe8dcc0, ink: 0x1b1626,
} as const;
