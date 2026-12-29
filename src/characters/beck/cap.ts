/** What he wears on his head and what grows on it: the cap with its pin, sideburns, nape and brows. */
import { Vector2, Vector3 } from 'three';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { extrude } from '../shapes';
import { C } from './build';
import { burns } from './burns';
import { brim, brimUp, onBrim, top } from './capKnit';
import { place } from './headShape';

const BONE = rigid(B.head);
/** Where round the brim the pin sits: toward his left. */
const PIN = 0.5;

/** Part of the pin, from below upward: from and to which height, its width at both, how thick, its colour. All in millimetres. */
const LIGHTHOUSE: readonly (readonly [number, number, number, number, number, number])[] = [
  [-19, -15, 21, 19, 5, C.brassDeep], [-15, -8, 13, 11.6, 4.5, C.brassPale], [-8, -2.5, 11.6, 10.6, 5.2, C.brassDeep], [-2.5, 4, 10.6, 9.4, 4.5, C.brassPale],
  [4, 7, 16, 16, 6.5, C.brass], [7, 13, 8.5, 8.5, 5, C.brassPale], [13, 20, 14, 1.5, 6.5, C.brassDeep],
];

function pin(b: MeshBuilder): void {
  const at = (angle: number): Vector3 => {
    const p = onBrim(angle, 0.098, 0.074);
    return place(p.x, p.y, p.z);
  };
  const along = at(PIN + 0.05).sub(at(PIN - 0.05)).normalize();
  const up = brimUp();
  up.addScaledVector(along, -up.dot(along)).normalize();
  b.line = 0.45;
  for (const [low, high, wide, narrow, thick, colour] of LIGHTHOUSE) {
    const outline = [[-wide / 2, low], [wide / 2, low], [narrow / 2, high], [-narrow / 2, high]].map(([x, y]) => new Vector2(x! / 1000, y! / 1000));
    extrude(b, outline, at(PIN), along, up, thick / 1000, colour, BONE);
  }
  b.line = 1;
}

/** Cap, sideburns, nape and brows. */
export function cap(b: MeshBuilder): void {
  brim(b);
  top(b);
  pin(b);
  burns(b);
}
