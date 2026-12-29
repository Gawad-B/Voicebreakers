/**
 * Ibo Marrow, orchard keeper: his measures and his colours. 1.92 m and seven heads: the mountain among the nine.
 * Shoulders, elbows and hands stand where they stood in the old body, so that his poses still fit; the legs are longer.
 */
import type { HeadDims } from '../head';
import type { Proportions } from '../rig';

export const PROPORTIONS: Proportions = {
  hips: [0, 0.94, -0.02], spine1: [0, 1.07, -0.02], spine2: [0, 1.21, -0.03], spine3: [0, 1.37, -0.04], neck: [0, 1.565, -0.035], head: [0, 1.643, -0.005],
  shoulder: [0.07, 1.54, -0.04], upperArm: [0.3, 1.52, -0.04], foreArm: [0.64, 1.52, -0.04], hand: [0.95, 1.52, -0.04],
  thigh: [0.13, 0.94, -0.01], shin: [0.15, 0.52, 0.005], foot: [0.165, 0.1, -0.02], toe: [0.175, 0.04, 0.13],
  handScale: 1.45,
};

/** Chin to the bald crown. */
export const HEAD: HeadDims = { height: 0.275, chinY: 1.648, round: 1, scale: 1 };

/** Each colour as it looks in full light. What it is made of and its colour in the shade are in `materials.ts`. */
export const C = {
  skin: 0x8a5a41, skinDeep: 0x6e4433, nail: 0xa9785a,
  beard: 0xdcd9d6, beardDeep: 0xbab6b8,
  bark: 0x6b5139, barkPale: 0x94784f, barkDeep: 0x40301f, moss: 0x74873a,
  apron: 0x55662d, apronEdge: 0x6d7f3b, linen: 0xe5dabd, plum: 0x5c3155, patch: 0xa3617b, patchTwo: 0x8b7452,
  twig: 0xd3a94c, twigDeep: 0xa67c33, leaf: 0x5d9135, leafPale: 0x8ab747,
  petal: 0xf4eee4, pollen: 0xe3b641, apple: 0xc2231f, stem: 0x3b2a1c, cord: 0xa2834d,
  paper: 0xdccba2, button: 0xcdb48c, horn: 0x6a452c, steel: 0x6a6d78, ink: 0x20160f,
} as const;
