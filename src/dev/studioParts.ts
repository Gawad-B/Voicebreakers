/**
 * Her metal parts laid out on a board, for `studio.html?parts=1&views=facefront`. With `only=weapon` the blade lies flat
 * instead, seen best with `views=torso`; `spin=` turns either about the board's middle, degrees.
 */
import { Vector3 } from 'three';
import { rigid } from '../characters/meshBuilder';
import type { MeshBuilder } from '../characters/meshBuilder';
import { C } from '../characters/voss/build';
import { buckle, chain, dial, drop, gear, piping, stud } from '../characters/voss/clockwork';
import type { Seat } from '../characters/voss/clockwork';
import { weapon } from '../characters/voss/weapon';

const v = (x: number, y: number, z = 0): Vector3 => new Vector3(x, y, z);
const UP = v(0, 1, 0);

/** Everything `build` adds is moved by `move` on its way into the mesh. */
function moved(b: MeshBuilder, move: (p: Vector3) => Vector3, build: () => void): void {
  const put = b.vertex;
  b.vertex = (p, ...rest) => put.call(b, move(p.clone()), ...rest);
  build();
  b.vertex = put;
}

export function parts(b: MeshBuilder): void {
  const params = new URLSearchParams(location.search);
  const spin = (Number(params.get('spin') ?? 0) * Math.PI) / 180;
  if (params.get('only') === 'weapon') {
    // The haft lies across the picture, the clock to the right.
    moved(b, (p) => v(p.z - 0.45, p.y + 1.3, -p.x).applyAxisAngle(UP, spin), () => weapon(b));
    return;
  }
  moved(b, (p) => p.applyAxisAngle(UP, spin), () => board(b));
}

function board(b: MeshBuilder): void {
  const skin = rigid(0);
  const seat = (x: number, y: number): Seat => ({ at: v(x, 1.65 + y), u: v(1, 0, 0), w: v(0, 1, 0), skin });
  const knots = (...at: [number, number][]) => at.map(([x, y]) => ({ p: v(x, 1.65 + y), skin }));
  gear(b, seat(-0.21, 0.11), { radius: 0.065, teeth: 12, depth: 0.016 });
  gear(b, seat(-0.07, 0.11), { radius: 0.045, teeth: 12, depth: 0.012 });
  gear(b, seat(0.04, 0.11), { radius: 0.03, teeth: 10, depth: 0.008 });
  dial(b, seat(0.16, 0.1), { radius: 0.05, depth: 0.018, hour: 10, minute: 10 });
  chain(b, knots([-0.28, 0.02], [-0.16, -0.05], [-0.03, 0.01]), 0.016);
  const line: [number, number][] = [[0.03, 0.02], [0.13, 0.02], [0.08, -0.04], [0.19, -0.05], [0.27, 0.03]];
  piping(b, knots(...line), 0.004);
  piping(b, knots(...line.map(([x, y]) => [x, y - 0.04] as [number, number])), 0.0045, C.gold, { thickness: 0.0015, toward: UP });
  stud(b, seat(-0.22, -0.12), 0.012);
  buckle(b, seat(-0.11, -0.12), 0.06, 0.05);
  drop(b, seat(-0.01, -0.12), 0.05);
  gear(b, seat(0.09, -0.12), { radius: 0.035, teeth: 8, depth: 0.01, star: true });
  dial(b, seat(0.2, -0.12), { radius: 0.0375, depth: 0.014, hour: 12, minute: 0, bare: true });
}
