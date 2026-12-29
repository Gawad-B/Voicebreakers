/**
 * Nell Thimble, shadow puppeteer: her measures and her colours. 1.53 m with the hair and seven heads: small, narrow, quick.
 * All joints but neck and head stand where they stood in the old body, so that her poses and her puppets still fit.
 */
import type { HeadDims } from '../head';
import type { Proportions } from '../rig';

export const PROPORTIONS: Proportions = {
  hips: [0, 0.83, 0], spine1: [0, 0.905, 0], spine2: [0, 0.98, 0], spine3: [0, 1.055, 0], neck: [0, 1.146, -0.014], head: [0, 1.24, -0.006],
  shoulder: [0.026, 1.128, 0], upperArm: [0.122, 1.132, 0], foreArm: [0.345, 1.132, 0], hand: [0.548, 1.132, 0],
  thigh: [0.072, 0.83, 0], shin: [0.079, 0.45, 0.006], foot: [0.085, 0.08, -0.012], toe: [0.087, 0.03, 0.082],
  handScale: 0.9,
};

/** Chin to crown without the hair. */
export const HEAD: HeadDims = { height: 0.22, chinY: 1.228, round: 1, scale: 1 };

/** Each colour as it looks in full light. What it is made of and its colour in the shade are in `materials.ts`. */
export const C = {
  skin: 0xc58a63, nail: 0xd8a585, freckle: 0x9a5f45,
  hair: 0x2b2434, hairDeep: 0x211b29, chalk: 0xd6d1cb,
  red: 0x94203a, redDeep: 0x6a152c, lining: 0x272029, top: 0x2a2531, shorts: 0x36303d,
  gold: 0xd79b33, goldPale: 0xecc67c, goldDeep: 0x9a662c,
  stripe: 0x9b96a6, stripeDeep: 0x5c5868, felt: 0xaaa5b3, seam: 0x746f80,
  card: 0x1f1b25, rim: 0xf3ead4, wood: 0x875333, woodDeep: 0x58351f, strap: 0x45291d, brass: 0xc79040,
  glint: 0xf4f8fb, ink: 0x18111a,
} as const;
