/**
 * Tamsin Voss, clockmaker and duelist: her measures and her colours. 1.73 m and eight heads, more than half of it legs.
 * Her steps place feet and hands by where they go and the hips by how far they leave their rest, so they follow these measures.
 */
import type { HeadDims } from '../head';
import type { Proportions } from '../rig';

export const PROPORTIONS: Proportions = {
  hips: [0, 1.05, 0], spine1: [0, 1.13, 0], spine2: [0, 1.215, 0], spine3: [0, 1.31, 0], neck: [0, 1.434, -0.012], head: [0, 1.529, -0.006],
  shoulder: [0.028, 1.405, 0], upperArm: [0.142, 1.41, 0], foreArm: [0.418, 1.41, 0], hand: [0.66, 1.41, 0],
  thigh: [0.08, 1.05, 0], shin: [0.085, 0.58, 0.005], foot: [0.09, 0.09, -0.01], toe: [0.092, 0.035, 0.11],
  handScale: 0.85,
};

/** Chin to crown without the hair. */
export const HEAD: HeadDims = { height: 0.217, chinY: 1.514, round: 1, scale: 1 };

/** Each colour as it looks in full light. What it is made of and its colour in the shade are in `materials.ts`. */
export const C = {
  skin: 0xba7c63,
  hair: 0x1f4c62, hairDeep: 0x1a4156,
  teal: 0x246277, navy: 0x283750, lapel: 0x1f1c27, lining: 0xc36131, cuff: 0xd9d2dd,
  shirt: 0xd8d1dc, corset: 0x352a31, trousers: 0x382e3d,
  belt: 0x4e302c, boot: 0x2b242d, glove: 0x2d262f, haft: 0x452e2c,
  gold: 0xc48c4d, goldPale: 0xe2b577, goldDeep: 0x8f5a37,
  blade: 0xefdcc4, dial: 0xe5d3b9, ink: 0x241a1c,
} as const;
