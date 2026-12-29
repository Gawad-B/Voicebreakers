/**
 * Every lock of his sideburns, his nape and his brows as a line through the air, in shares of the head like `headShape.ts`:
 * x toward his left, h up from the chin, z forward. The rings along a lock are those of Tamsin's hair.
 */
import { Vector3 } from 'three';
import type { Lock } from '../voss/hairLocks';
import { faceAt } from './headShape';

export interface Strand extends Omit<Lock, 'swing' | 'loose' | 'layer' | 'front' | 'clear'> {
  /** Lies under the others: darker, and in their shade but for its tip. */
  low?: boolean;
  /** One of the few that have gone grey. */
  grey?: boolean;
  /** Runs into its neighbours: no edge and no strands are drawn on it. */
  plain?: boolean;
  /** Ends blunt, as cut with scissors: how much of its line is left. */
  cut?: number;
  /** Thickness in the middle, as a share of half its width. */
  thick?: number;
  /** Rings along it. */
  steps: number;
}

type Place = readonly [x: number, h: number, z: number];
const line = (side: number, path: readonly Place[]): Vector3[] => path.map(([x, h, z]) => new Vector3(side * x, h, z));

/** The lower layer, on the skin: fills the gaps, and its ends show between those above. */
const LOW: readonly { path: readonly Place[]; half: number }[] = [
  { path: [[0.31, 0.6, 0.022], [0.32, 0.45, 0.024], [0.322, 0.28, 0.04], [0.276, 0.125, 0.09]], half: 0.055 },
  { path: [[0.31, 0.6, 0.055], [0.32, 0.46, 0.06], [0.318, 0.31, 0.095], [0.258, 0.165, 0.17]], half: 0.055 },
  { path: [[0.303, 0.58, 0.08], [0.316, 0.47, 0.09], [0.308, 0.35, 0.135], [0.243, 0.222, 0.236]], half: 0.044 },
];

/**
 * The upper one, from the ear forward: flat on the temple, so that the ear stands out beside it, fullest on the cheek, then
 * down onto the jaw and forward along it, and all cut off along one line that rises from the corner of the jaw. The two
 * sides are not each other's mirror.
 */
const LEFT: readonly Strand[] = ([
  { path: line(1, [[0.312, 0.61, 0.018], [0.328, 0.46, 0.014], [0.347, 0.32, 0.012], [0.328, 0.19, 0.038], [0.268, 0.075, 0.1]]), half: 0.062, side: [0.9, 0.35] },
  { path: line(1, [[0.312, 0.61, 0.045], [0.33, 0.47, 0.044], [0.352, 0.34, 0.056], [0.328, 0.215, 0.096], [0.258, 0.108, 0.166]]), half: 0.068, side: [0.9, 0.3], shine: 0.5 },
  { path: line(1, [[0.31, 0.6, 0.068], [0.327, 0.48, 0.07], [0.344, 0.365, 0.092], [0.316, 0.257, 0.146], [0.247, 0.165, 0.226]]), half: 0.06, side: [0.85, 0.3], shine: 0.54 },
  { path: line(1, [[0.305, 0.585, 0.088], [0.32, 0.49, 0.096], [0.33, 0.395, 0.124], [0.303, 0.315, 0.172], [0.24, 0.24, 0.25]]), half: 0.044, side: [0.85, 0.35] },
] as readonly Omit<Strand, 'steps'>[]).map((lock) => ({ peak: 0.6, root: 0.5, cut: 0.86, thick: 0.5, steps: 11, ...lock }));
const RIGHT: readonly Strand[] = ([
  { path: line(-1, [[0.312, 0.61, 0.018], [0.328, 0.45, 0.012], [0.349, 0.305, 0.012], [0.328, 0.175, 0.042], [0.264, 0.062, 0.106]]), half: 0.064, side: [0.9, 0.35] },
  { path: line(-1, [[0.312, 0.61, 0.046], [0.33, 0.46, 0.046], [0.353, 0.325, 0.06], [0.326, 0.2, 0.104], [0.254, 0.1, 0.172]]), half: 0.07, side: [0.9, 0.35], shine: 0.52 },
  { path: line(-1, [[0.31, 0.6, 0.07], [0.327, 0.49, 0.072], [0.343, 0.375, 0.096], [0.314, 0.27, 0.15], [0.246, 0.18, 0.228]]), half: 0.058, side: [0.9, 0.35], shine: 0.48 },
  { path: line(-1, [[0.305, 0.585, 0.09], [0.32, 0.495, 0.098], [0.329, 0.405, 0.128], [0.3, 0.33, 0.174], [0.239, 0.258, 0.249]]), half: 0.042, side: [0.9, 0.4] },
] as readonly Omit<Strand, 'steps'>[]).map((lock) => ({ peak: 0.6, root: 0.5, cut: 0.86, thick: 0.5, steps: 11, ...lock }));

/** The grey ones, thin and long, lying on the others. */
const GREY: readonly Strand[] = ([
  line(1, [[0.35, 0.5, 0.05], [0.383, 0.35, 0.056], [0.36, 0.22, 0.096], [0.284, 0.12, 0.164]]), line(1, [[0.345, 0.49, 0.078], [0.373, 0.37, 0.1], [0.345, 0.26, 0.15], [0.268, 0.178, 0.214]]),
  line(-1, [[0.35, 0.49, 0.04], [0.383, 0.34, 0.046], [0.36, 0.205, 0.09], [0.282, 0.11, 0.166]]), line(-1, [[0.344, 0.5, 0.082], [0.371, 0.385, 0.104], [0.342, 0.275, 0.154], [0.266, 0.19, 0.218]]),
]).map((path) => ({ path, half: 0.0085, peak: 0.5, root: 0.1, thin: true, grey: true, steps: 8 }));

export const BURNS: readonly Strand[] = [
  ...[1, -1].flatMap((side) => LOW.map(({ path, half }): Strand => ({ path: line(side, path), half, peak: 0.45, root: 0.6, low: true, shaded: 0.6, side: [0.6, 0.2], cut: 0.92, thick: 0.4, steps: 8 }))),
  ...LEFT, ...RIGHT, ...GREY,
];

/** Degrees round from his front, how low it ends, how far that end is drawn aside. */
const NAPE_AT: readonly (readonly [number, number, number])[] = [[121, 0.29, 5], [139, 0.235, 4], [157, 0.205, 6], [178, 0.18, -5], [199, 0.21, -6], [218, 0.23, -4], [238, 0.3, -5]];
/** Short, from under the cap down the neck. */
export const NAPE: readonly Strand[] = NAPE_AT.map(([deg, low, aside], i) => {
  const at = (turn: number, h: number, off: number): Vector3 => {
    const a = ((deg + turn) * Math.PI) / 180;
    return new Vector3((0.312 + off) * Math.sin(a), h, -0.035 + (0.378 + off) * Math.cos(a));
  };
  return {
    path: [at(0, 0.52, -0.02), at(0, 0.43, 0.016), at(aside * 0.4, 0.34, 0.012), at(aside, low, 0.008)],
    half: 0.074, peak: 0.4, root: 0.7, cut: 0.95, thick: 0.3, side: [0.85, 0.4] as const, steps: 7, ...(i % 3 === 1 ? { shine: 0.42 } : {}),
  };
});

interface Tuft { path: readonly (readonly [x: number, h: number, off: number])[]; half: number }
/** One brow: heavy and straight, three locks that lie over each other from the nose outward. */
const BROW: readonly Tuft[] = [
  { path: [[0.04, 0.4, -0.004], [0.088, 0.417, 0.02], [0.165, 0.433, 0.022]], half: 0.027 },
  { path: [[0.075, 0.408, -0.004], [0.15, 0.425, 0.024], [0.246, 0.434, 0.024]], half: 0.029 },
  { path: [[0.145, 0.424, -0.004], [0.225, 0.434, 0.022], [0.302, 0.413, 0.012]], half: 0.023 },
];
export const BROWS: readonly Strand[] = ([1, -1] as const).flatMap((side) => BROW.map(({ path, half }): Strand => ({
  path: path.map(([x, h, off]) => faceAt(side * x, h, off)),
  half, plain: true, peak: 0.4, root: 0.5, facing: new Vector3(side * 0.3, 0.25, 0.92), thick: 0.55, round: 0.35, side: side > 0 ? [0.7, 0.5] : [0.75, 0.5], steps: 8,
})));
