/** What she wears in her hair: the clock above her right temple on its gold band, and a small clip behind her left ear. */
import { Vector2, Vector3 } from 'three';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { extrude, rod } from '../shapes';
import { C } from './build';
import { dial, piping, stud } from './clockwork';
import type { Seat } from './clockwork';
import { place } from './headShape';

const BONE = rigid(B.head);

/** A seat that looks along `out`, its upper edge toward `up`. */
function seat(at: Vector3, out: Vector3, up: Vector3): Seat {
  const n = out.clone().normalize();
  const w = up.clone().addScaledVector(n, -up.dot(n)).normalize();
  return { at, u: new Vector3().crossVectors(w, n), w, skin: BONE };
}

export function worn(b: MeshBuilder): void {
  const out = new Vector3(-0.52, 0.3, 0.8);
  const clock = seat(place(-0.235, 0.905, 0.365), out, new Vector3(0.12, 1, 0));
  dial(b, clock, { radius: 0.036, depth: 0.014, hour: 12, minute: 0, bare: true });
  // A small turned knob on its rim, where a watch would have its ring.
  const rim = (d: number): Vector3 => clock.at.clone().addScaledVector(clock.w, d * 0.92).addScaledVector(clock.u, d * 0.39);
  rod(b, rim(0.0345), rim(0.0405), 0.0036, 0.0036, C.goldDeep, BONE, 10);
  rod(b, rim(0.0405), rim(0.0445), 0.0056, 0.0048, C.gold, BONE, 12);
  // The band runs on under the clock into the hair, with a round end.
  const along = (d: number, back: number): Vector3 => clock.at.clone()
    .addScaledVector(clock.u, -d * 0.86).addScaledVector(clock.w, -d * 0.5).addScaledVector(out, -back);
  piping(b, [0.02, 0.034, 0.046, 0.055].map((d, i) => ({ p: along(d, 0.004 - i * 0.002), skin: BONE })), 0.0042);
  stud(b, seat(along(0.056, -0.002), out, new Vector3(0, 1, 0)), 0.0065);

  // The small clip: a flat star of three points, the longest one down along the hair.
  const side = new Vector3(0.9, 0.22, 0.35);
  const clip = seat(place(0.51, 0.71, 0.075), side, new Vector3(0, 1, -0.5));
  const star = Array.from({ length: 6 }, (_, i) => {
    const a = Math.PI / 6 + (Math.PI * i) / 3;
    const r = i % 2 ? 0.0045 : i === 4 ? 0.023 : 0.013;
    return new Vector2(Math.cos(a) * r, Math.sin(a) * r);
  });
  extrude(b, star, clip.at, clip.u, clip.w, 0.005, C.gold, BONE);
}
