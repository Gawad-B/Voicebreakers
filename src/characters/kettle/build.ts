/**
 * Juno Kettle, steam boxer: her measures and her colours. 1.62 m and seven heads: compact, strong, low to the ground.
 * Her steps place feet and hands by where they go and the hips by how far they leave their rest, so they follow these measures.
 */
import type { HeadDims } from '../head';
import type { Proportions } from '../rig';

export const PROPORTIONS: Proportions = {
  hips: [0, 0.89, 0], spine1: [0, 0.965, 0], spine2: [0, 1.05, 0], spine3: [0, 1.15, 0], neck: [0, 1.277, -0.012], head: [0, 1.363, -0.006],
  shoulder: [0.03, 1.255, 0], upperArm: [0.17, 1.265, 0], foreArm: [0.42, 1.265, 0], hand: [0.64, 1.265, 0],
  thigh: [0.092, 0.89, 0], shin: [0.1, 0.49, 0.006], foot: [0.108, 0.09, -0.01], toe: [0.11, 0.035, 0.115],
  handScale: 1.05,
};

/** Chin to crown without the hair. */
export const HEAD: HeadDims = { height: 0.226, chinY: 1.351, round: 1, scale: 1 };

/** Each colour as it looks in full light. What it is made of and its colour in the shade are in `materials.ts`. */
export const C = {
  skin: 0xd99a7a,
  hair: 0x9a3a22, hairDeep: 0x7a2c1c,
  cream: 0xe3d6c4, red: 0xb5332b, redDeep: 0x7c2226, trousers: 0x9c2c2a, top: 0x2f2630,
  belt: 0x5a3526, boot: 0x33262a, wrap: 0xcdbfae,
  brass: 0xcb8f43, brassPale: 0xeac07c, brassDeep: 0x94592f, iron: 0x4b4752, ironDeep: 0x2f2c36,
  plate: 0xc23a2e, dial: 0xeadbc2, ink: 0x261a1b, glow: 0xff9a3c,
} as const;
