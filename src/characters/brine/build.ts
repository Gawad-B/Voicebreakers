/**
 * Odalys Brine, street organist: their measures and their colours. 1.72 m with the hair and seven heads: broad, round and strong.
 * All joints but neck and head stand where they stood in the old body, so that their poses and the organ still fit.
 */
import type { HeadDims } from '../head';
import type { Proportions } from '../rig';

export const PROPORTIONS: Proportions = {
  hips: [0, 0.87, 0], spine1: [0, 0.965, -0.003], spine2: [0, 1.065, -0.006], spine3: [0, 1.18, -0.01], neck: [0, 1.322, -0.018], head: [0, 1.417, -0.006],
  shoulder: [0.056, 1.3, -0.012], upperArm: [0.242, 1.305, -0.012], foreArm: [0.512, 1.305, -0.012], hand: [0.768, 1.305, -0.012],
  thigh: [0.128, 0.87, 0], shin: [0.15, 0.485, 0.006], foot: [0.17, 0.095, -0.012], toe: [0.176, 0.038, 0.112],
  handScale: 1.04,
};

/** Chin to crown without the hair. */
export const HEAD: HeadDims = { height: 0.235, chinY: 1.404, round: 1, scale: 1 };

/** Each colour as it looks in full light. What it is made of and its colour in the shade are in `materials.ts`. */
export const C = {
  skin: 0xb07f52, lip: 0xa8604e, nail: 0xcfa07a,
  hair: 0xe07f6c, hairDeep: 0xb9565a, brow: 0x4a2333,
  velvet: 0x256a4e, velvetDeep: 0x174a39, lining: 0x55264d, plum: 0x74325f, plumDeep: 0x562549,
  cream: 0xe6d8b6, creamDeep: 0xc6b38c, ochre: 0x9a7633, ochreDeep: 0x765826,
  shoe: 0x25202a, sole: 0x43302a, strap: 0x6f452a, strapDeep: 0x4d2f20,
  brass: 0xcf9a45, brassPale: 0xf0ca86, brassDeep: 0x986533,
  wood: 0x5b2c1f, woodLight: 0x814529, woodLine: 0x3d1c17,
  tin: 0xc3c8cf, tinPale: 0xe6eaed, tinDeep: 0x878d99, slot: 0x1f171d,
  bellows: 0x6b303a, bellowsDeep: 0x471f29, ivory: 0xefe4ca, ebony: 0x1d1720, paper: 0xddcb9d,
  lamp: 0xffbd5c, tooth: 0xf5efe2, ink: 0x1c1016,
} as const;
