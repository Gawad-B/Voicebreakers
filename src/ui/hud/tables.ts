/** Every string the HUD writes each frame is built once here, so a frame allocates nothing. */
const table = (length: number, make: (i: number) => string): readonly string[] => Array.from({ length }, (_, i) => make(i));

export const NUM = table(2001, String);
export const SCALE_X = table(1001, (i) => `scaleX(${i / 1000})`);
export const SCALE_Y = table(1001, (i) => `scaleY(${i / 1000})`);
/** Index is degrees + 180. */
export const ROTATE = table(541, (i) => `rotate(${i - 180}deg)`);

export const clampInt = (value: number, max: number): number => (value > 0 ? Math.min(max, Math.round(value)) : 0);
