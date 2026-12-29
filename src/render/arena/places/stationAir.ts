/** Measures of the last station, and what its floor, its lamps and its rain agree on. */
import type { Rgb } from './land';

const degrees = (d: number): number => (d * Math.PI) / 180;

/** The tracks run across this bearing: the train stands there, the platform lies the other way. */
export const TRAIN_BEARING = degrees(20);
/** How far out the near side of the train stands. */
export const TRAIN_AT = 19.3;

/** A place by how far along the tracks and how far toward the train it is. */
export const track = (along: number, toward: number, y = 0): [number, number, number] => [
  Math.cos(TRAIN_BEARING) * along + Math.sin(TRAIN_BEARING) * toward, y, -Math.sin(TRAIN_BEARING) * along + Math.cos(TRAIN_BEARING) * toward,
];

/** The three lamps over the rim, by bearing: where their heads hang. */
export const LAMP_BEARINGS = [degrees(58), degrees(182), degrees(304)] as const;
export const LAMP_AT = 16.2;
export const LAMP_HEIGHT = 4.4;
export const STATION_LAMPS = LAMP_BEARINGS.map((a) => [Math.sin(a) * LAMP_AT, LAMP_HEIGHT, Math.cos(a) * LAMP_AT] as const);

export const STATION_LOW: Rgb = [0.062, 0.078, 0.108];

/** GLSL, needs `uTime`: how bright the failing third lamp is. It sags for a moment once in seven seconds, never below half. */
export const FLICKER_GLSL = /* glsl */ `
float flicker() {
  float at = mod(uTime, 7.0);
  return 1.0 - 0.45 * smoothstep(0.0, 0.12, at) * (1.0 - smoothstep(0.35, 0.6, at));
}
`;
