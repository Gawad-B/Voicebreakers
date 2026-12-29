/**
 * Marlo Beck, lighthouse keeper: his measures and his colours. 1.85 m and seven and a half heads: broad, straight and upright.
 * All joints but the head stand where they stood in the old body, so that his poses and his lamp still fit.
 */
import type { HeadDims } from '../head';
import type { Proportions } from '../rig';

export const PROPORTIONS: Proportions = {
  hips: [0, 0.93, 0], spine1: [0, 1.04, -0.005], spine2: [0, 1.16, -0.01], spine3: [0, 1.29, -0.015], neck: [0, 1.474, -0.02], head: [0, 1.565, -0.005],
  shoulder: [0.062, 1.445, -0.02], upperArm: [0.262, 1.45, -0.02], foreArm: [0.592, 1.45, -0.02], hand: [0.902, 1.45, -0.02],
  thigh: [0.128, 0.93, 0], shin: [0.15, 0.52, 0.006], foot: [0.167, 0.105, -0.015], toe: [0.172, 0.045, 0.12],
  handScale: 1.18,
};

/** Chin to crown without the cap. */
export const HEAD: HeadDims = { height: 0.245, chinY: 1.553, round: 1, scale: 1 };

/** Each colour as it looks in full light. What it is made of and its colour in the shade are in `materials.ts`. */
export const C = {
  skin: 0xd9a78e, ruddy: 0xc98370,
  hair: 0x8c3e20, hairDeep: 0x6d2c18, grey: 0xa89a92,
  cap: 0x2b3a61, capDeep: 0x212c4c, wool: 0xe2d6bc, woolDeep: 0xc7b795,
  oilskin: 0xdda81f, oilskinDeep: 0xb27d18, patch: 0xa8731c,
  glove: 0x7d4f2e, gloveDeep: 0x573520, palm: 0xa6764a,
  rubber: 0x23222b, welt: 0xd3c5a3, strap: 0x4a2d20, iron: 0x41444f, ironDeep: 0x2a2c35, hose: 0x2c2830,
  brass: 0xc9933f, brassPale: 0xe9c07a, brassDeep: 0x8c6030,
  glass: 0xffdc94, glassRib: 0xfff0ca, dial: 0xeee0c4, needle: 0xc43a2c, ink: 0x1d151b,
} as const;
