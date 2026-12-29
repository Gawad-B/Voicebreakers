/** Tamsin grown: 1.78 m and seven and a quarter heads, with the legs she had, so that every step still fits. */
import type { Section } from '../body';
import { FACE_FORM } from '../human/skull';
import type { HumanHead } from '../human/skull';
import type { Proportions } from '../rig';

export const PROPORTIONS: Proportions = {
  hips: [0, 0.99, 0], spine1: [0, 1.085, 0], spine2: [0, 1.195, 0], spine3: [0, 1.315, 0], neck: [0, 1.475, -0.012], head: [0, 1.58, -0.006],
  shoulder: [0.03, 1.415, 0], upperArm: [0.17, 1.425, 0], foreArm: [0.466, 1.425, 0], hand: [0.72, 1.425, 0],
  thigh: [0.085, 0.99, 0], shin: [0.09, 0.54, 0.005], foot: [0.095, 0.09, -0.01], toe: [0.097, 0.035, 0.11],
  handScale: 0.8,
};

export const HEAD: HumanHead = { height: 0.245, chinY: 1.535, round: 0.98, scale: 1, jaw: 0.97, ownFeatures: true, form: FACE_FORM };

export const PELVIS: readonly Section[] = [
  [0.892, 0.048, 0.052, 0], [0.925, 0.108, 0.084, -0.006], [0.975, 0.14, 0.102, -0.012], [1.03, 0.13, 0.093, -0.008], [1.1, 0.104, 0.074, 0],
];
export const SHIRT: readonly Section[] = [
  [1.072, 0.107, 0.076, 0], [1.12, 0.101, 0.072, 0.002], [1.19, 0.11, 0.078, 0.004], [1.255, 0.126, 0.089, 0.01], [1.315, 0.14, 0.106, 0.019],
  [1.365, 0.148, 0.097, 0.012], [1.41, 0.163, 0.079, 0], [1.445, 0.145, 0.064, -0.004], [1.47, 0.095, 0.055, -0.008], [1.495, 0.052, 0.048, -0.01],
];
