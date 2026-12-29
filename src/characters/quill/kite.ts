import { Vector2, Vector3 } from 'three';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { ellipsoid, extrude, rod } from '../shapes';
import { QUILL_COLOURS } from './colours';

export interface KiteColours {
  paper: number;
  /** The lower half, a shade apart. */
  shade: number;
  /** The painted notches and the bound edge. */
  paint: number;
  bamboo: number;
  bow: number;
  bowTwo: number;
}

/** Where a kite is: its middle, its own right and up, and what moves it. */
export interface KitePlace {
  at: Vector3; right: Vector3; up: Vector3; skin: Skin;
}

const HALF_WIDE = 0.19;
const TOP = 0.25;
const BOTTOM = -0.31;
const CROSS = 0.08;
/** The painted notches, bottom up: the point's height, the half spread, the rise of the wings, their depth. */
const NOTCHES = [[-0.135, 0.058, 0.036, 0.024], [-0.062, 0.088, 0.05, 0.033], [0.028, 0.122, 0.064, 0.042]] as const;

/** A diamond kite as tall as an arm, painted on both faces, on a bamboo cross, with a tail of paper bows. */
export function kite(b: MeshBuilder, colours: KiteColours, place: KitePlace): void {
  const right = place.right.clone().normalize();
  const up = place.up.clone().addScaledVector(right, -place.up.dot(right)).normalize();
  const front = right.clone().cross(up);
  const { skin } = place;
  const p = (x: number, y: number, out = 0): Vector3 => place.at.clone().addScaledVector(right, x).addScaledVector(up, y).addScaledVector(front, out);
  const flat = (points: readonly (readonly [number, number])[], color: number, depth: number, out = 0): void => {
    extrude(b, points.map(([x, y]) => new Vector2(x, y)), p(0, 0, out), right, up, depth, color, skin);
  };
  flat([[0, TOP], [-HALF_WIDE, CROSS], [HALF_WIDE, CROSS]], colours.paper, 0.006);
  flat([[-HALF_WIDE, CROSS], [0, BOTTOM], [HALF_WIDE, CROSS]], colours.shade, 0.006);
  const corners = [[0, TOP], [HALF_WIDE, CROSS], [0, BOTTOM], [-HALF_WIDE, CROSS]] as const;
  corners.forEach(([x, y], i) => {
    const [nx, ny] = corners[(i + 1) % 4]!;
    rod(b, p(x, y), p(nx, ny), 0.0065, 0.0065, colours.paint, skin, 6);
    ellipsoid(b, p(x, y), 0.011, 0.011, 0.011, colours.bamboo, skin, 8, 6);
  });
  // The cross, standing proud of the back.
  rod(b, p(0, TOP, -0.009), p(0, BOTTOM, -0.009), 0.0065, 0.0065, colours.bamboo, skin, 8);
  rod(b, p(-HALF_WIDE, CROSS, -0.009), p(0, CROSS, -0.024), 0.0055, 0.0065, colours.bamboo, skin, 8);
  rod(b, p(0, CROSS, -0.024), p(HALF_WIDE, CROSS, -0.009), 0.0065, 0.0055, colours.bamboo, skin, 8);
  // Three swallow-tail notches on each face, growing toward the top: at a distance, birds climbing.
  for (const side of [1, -1]) {
    for (const [low, wide, high, thick] of NOTCHES) {
      flat([[0, low], [wide * 0.5, low + high * 0.36], [wide, low + high], [wide, low + high + thick * 0.72],
        [wide * 0.46, low + high * 0.36 + thick * 0.9], [0, low + thick], [-wide * 0.46, low + high * 0.36 + thick * 0.9],
        [-wide, low + high + thick * 0.72], [-wide, low + high], [-wide * 0.5, low + high * 0.36]], colours.paint, 0.002, side * 0.0043);
    }
  }
  // The tail: a string that swings out, a bow at each turn.
  const tail = (t: number): Vector3 => p(Math.sin(t * Math.PI * 2.1) * 0.07 * t + 0.05 * t * t, BOTTOM - 0.36 * t, -0.04 * t);
  for (let i = 0; i < 12; i++) rod(b, tail(i / 12), tail((i + 1) / 12), 0.0022, 0.0022, colours.bamboo, skin, 5);
  [0.24, 0.49, 0.74, 0.99].forEach((t, i) => {
    const at = tail(t);
    const color = i % 2 ? colours.bowTwo : colours.bow;
    const tilt = i % 2 ? 0.35 : -0.35;
    const u = right.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(up, Math.sin(tilt));
    const w = up.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(right, -Math.sin(tilt));
    for (const s of [1, -1]) {
      extrude(b, [new Vector2(0, 0), new Vector2(0.042 * s, 0.022), new Vector2(0.034 * s, 0), new Vector2(0.042 * s, -0.022)], at, u, w, 0.004, color, skin);
    }
    ellipsoid(b, at, 0.008, 0.008, 0.007, colours.bamboo, skin, 8, 5);
  });
  // The bridle the line is tied to.
  const tie = p(0, 0, 0.07);
  rod(b, p(0, TOP * 0.6), tie, 0.0016, 0.0016, colours.bamboo, skin, 5);
  rod(b, p(0, BOTTOM * 0.6), tie, 0.0016, 0.0016, colours.bamboo, skin, 5);
  ellipsoid(b, tie, 0.008, 0.008, 0.008, colours.paint, skin, 8, 5);
}

const C = QUILL_COLOURS;

/** The two kites Quill flies. */
export const KITES: Record<'teal' | 'coral', KiteColours> = {
  teal: { paper: C.teal, shade: C.tealDeep, paint: C.white, bamboo: C.bamboo, bow: C.coral, bowTwo: C.teal },
  coral: { paper: C.coral, shade: C.coralDeep, paint: C.white, bamboo: C.bamboo, bow: C.teal, bowTwo: C.coral },
};
