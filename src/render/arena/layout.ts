/** Measures of the court that several pieces of it must agree on. Metres. */
import { ARENA_RADIUS } from '../../sim/constants';

export const FLOOR_RADIUS = ARENA_RADIUS + 0.05;
export const POSTS = 20;
export const POST_RADIUS = 17.3;
export const LAMP_HEIGHT = 2.74;
/** The banners hang on the chord between two posts. */
export const BANNER_RADIUS = POST_RADIUS * Math.cos(Math.PI / POSTS);
export const BANNER = { width: 2.4, top: 2.3, bottom: 0.95 } as const;
export const WALL_HEIGHT = 0.9;

/** Width of the stone picture on the ground. Half of it, six rows, fills a band. */
export const STONE_TILE = 3.5;

/** How far each band is turned against the one inside it, in radians. */
export const BAND_TURN = 2.39996;

/** A ring of stone courses, and how often the stone picture repeats around it. */
export interface Band { inner: number; width: number; repeats: number }

/** The band edges lie under the brass rings, so no course is cut by one. */
const EDGES: readonly (readonly [from: number, to: number, count: number])[] = [
  [2.5, 7.3, 3], [7.3, 12.7, 3], [14.9, 16.55, 1], [16.55, 18.2, 1],
];

export const BANDS: readonly Band[] = EDGES.flatMap(([from, to, count]) => Array.from({ length: count }, (_, i) => {
  const width = (to - from) / count;
  const inner = from + i * width;
  // A whole number, or the picture would be cut where the circle closes.
  return { inner, width, repeats: Math.round((Math.PI * 2 * (inner + width / 2)) / STONE_TILE) };
}));
