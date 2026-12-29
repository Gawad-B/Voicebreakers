/**
 * Sable Orrin, rain warden: their measures and their colours. 1.75 m with the hair and seven and a quarter heads: lean, upright, long in the leg.
 * All joints but neck and head stand where they stood in the old body, so that their poses and the umbrella still fit.
 */
import type { HeadDims } from '../head';
import type { Proportions } from '../rig';

export const PROPORTIONS: Proportions = {
  hips: [0, 0.98, 0], spine1: [0, 1.065, 0], spine2: [0, 1.155, 0], spine3: [0, 1.255, 0], neck: [0, 1.387, -0.013], head: [0, 1.486, -0.006],
  shoulder: [0.028, 1.36, 0], upperArm: [0.165, 1.37, 0], foreArm: [0.442, 1.37, 0], hand: [0.698, 1.37, 0],
  thigh: [0.082, 0.98, 0], shin: [0.088, 0.535, 0.005], foot: [0.092, 0.085, -0.01], toe: [0.094, 0.032, 0.11],
  handScale: 0.98,
};

/** Chin to crown without the hair. */
export const HEAD: HeadDims = { height: 0.24, chinY: 1.473, round: 1, scale: 1 };

/** Each colour as it looks in full light. What it is made of and its colour in the shade are in `materials.ts`. */
export const C = {
  skin: 0x7d5341, lip: 0x8f554c, scar: 0xc09a86, parting: 0x4a3029,
  hair: 0xbfc3d2, hairDeep: 0x8a8fa6,
  slate: 0x4c6590, slateDeep: 0x364a70, cape: 0x5b76a3, band: 0xa9bcd6, lining: 0x25304a,
  waist: 0x868793, waistDeep: 0x61626f, shirt: 0xd3d8e4, scarf: 0xb8bfce, trousers: 0x2f3142,
  glove: 0x322b3a, gloveDeep: 0x251f2c, boot: 0x201e29, sole: 0x332a30, belt: 0x3b2d31,
  iron: 0x6a7180, ironPale: 0x98a1b0, ironDeep: 0x434956,
  steel: 0x7385a8, steelDeep: 0x50607f, glass: 0xb9ebf2, ink: 0x15121a,
} as const;
