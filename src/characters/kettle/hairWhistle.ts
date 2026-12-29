/** The boiler-room whistle clipped to her headband over the left temple: brass, 5 cm. */
import { Vector2, Vector3 } from 'three';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { torus } from '../shapes';
import { face, lathe, normalOf, plate, spot } from '../voss/clockworkKit';
import type { Frame } from '../voss/clockworkKit';
import { C } from './build';
import { bandAt } from './hairBand';
import { place } from './headShape';

const BONE = rigid(B.head);
/** Radius of the round body, half its thickness, and how far the mouthpiece reaches from its middle. */
const R = 0.0135;
const DEEP = 0.0075;
const REACH = 0.033;

/** Outline from the side: a round body that runs out into a flat mouthpiece along its upper edge, with the slot cut in from above. */
function outline(): Vector2[] {
  const points: Vector2[] = [];
  for (let i = 0; i <= 15; i++) {
    // From the slot backward, round under the body to where the mouthpiece leaves it.
    const a = 1.32 + (i / 15) * (Math.PI * 2 - 1.32 - 0.12);
    points.push(new Vector2(Math.cos(a) * R, Math.sin(a) * R));
  }
  points.push(new Vector2(REACH, 0.0035), new Vector2(REACH, 0.0118), new Vector2(0.0125, R), new Vector2(0.0078, 0.0068));
  return points;
}

export function whistle(b: MeshBuilder): void {
  const angle = 1.12;
  const at = bandAt(angle, 0, 0.055);
  const out = new Vector3(Math.sin(angle) * 1.1, 0.12, Math.cos(angle)).normalize();
  // The mouthpiece points forward and a little down.
  const u = new Vector3(-Math.cos(angle), -0.24, Math.sin(angle));
  u.addScaledVector(out, -u.dot(out)).normalize();
  const w = new Vector3().crossVectors(out, u);
  const middle = place(at.x, at.y, at.z).addScaledVector(out, DEEP + 0.001).addScaledVector(u, -0.008);
  const f: Frame = { at: middle, u, w };
  const n = normalOf(f);
  b.line = 0.6;
  plate(b, f, [outline()], { h0: -DEEP, h1: DEEP, bevel: 0.0016, color: C.brass, edge: C.brassPale, skin: BONE });
  // A turned rim and boss on the side that shows.
  lathe(b, { ...f, at: spot(f, n, 0, 0, DEEP) }, [[0.0102, 0], [0.0094, 0.0014, C.brassPale], [0.0078, 0.0014], [0.007, 0.0004, C.brassDeep], [0.0036, 0.0004, C.brassDeep], [0.0028, 0.002, C.brassPale], [0, 0.0024]], 18, C.brass, BONE);
  // The slot, dark, and the opening one blows into.
  const p = (x: number, y: number, h: number): Vector3 => spot(f, n, x, y, h);
  face(b, p(0.0036, 0.0127, DEEP * 0.72), p(0.0076, 0.0075, DEEP * 0.72), p(0.0076, 0.0075, -DEEP * 0.72), p(0.0036, 0.0127, -DEEP * 0.72), C.ink, BONE);
  face(b, p(REACH + 0.0002, 0.0052, DEEP * 0.7), p(REACH + 0.0002, 0.0052, -DEEP * 0.7), p(REACH + 0.0002, 0.0101, -DEEP * 0.7), p(REACH + 0.0002, 0.0101, DEEP * 0.7), C.ink, BONE);
  // The ring at its end, and the clip that holds it to the band.
  torus(b, p(-R - 0.0045, 0.002, 0), u, w, 0.0052, 0.0011, C.brassDeep, BONE, 14);
  const clip = [new Vector2(-0.0032, -0.0172), new Vector2(0.0032, -0.0172), new Vector2(0.0032, 0.0172), new Vector2(-0.0032, 0.0172)];
  plate(b, { at: p(0.018, 0.002, 0), u, w }, [clip], { h0: -DEEP - 0.004, h1: -DEEP + 0.0035, bevel: 0.0008, color: C.iron, skin: BONE });
  b.line = 1;
}
