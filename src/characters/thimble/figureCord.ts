/** The gold curtain cord round her waist, tied in front on her left, and its two hanging ends with their tassels. */
import { Vector3 } from 'three';
import { lerp } from '../../core/math';
import { B } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import type { ChainSpec } from '../springs';
import { normalOf, spot } from '../voss/clockworkKit';
import { seatOn } from '../voss/figureCloth';
import type { Surface } from '../voss/figureCloth';
import { trunk, trunkSkin } from './figureForm';
import { strands, tassel, tube } from './figureKit';

const THICK = 0.0078;
const KNOT = 0.6;
const HEIGHT = 0.931;
const waist: Surface = (h, a, off = 0) => trunk(h, a, 0.0125 + off);

/** Once round her waist from the knot, `lift` metres higher and `off` further out. */
function turn(b: MeshBuilder, height: (a: number) => number, off: number): void {
  const n = 46;
  const line = Array.from({ length: n + 1 }, (_, k) => {
    const a = KNOT + (k * Math.PI * 2) / n;
    return waist(height(a), a, off);
  });
  tube(b, {
    line, radius: () => THICK, round: 6, color: strands, twisted: 0.62, skin: (j) => trunkSkin(line[j]!.y),
    out: (j) => new Vector3(line[j]!.x, 0, line[j]!.z),
  });
}

export function cord(b: MeshBuilder, rig: Rig): ChainSpec[] {
  turn(b, (a) => HEIGHT + 0.007 - 0.002 * Math.cos(a), THICK * 1.05);
  turn(b, (a) => HEIGHT - 0.0075 - 0.006 * Math.cos(a - KNOT) ** 2 * (Math.cos(a - KNOT) > 0 ? 0 : 1), THICK * 1.1);

  const seat = seatOn(waist, HEIGHT, KNOT, 0.0215, trunkSkin(HEIGHT));
  const out = normalOf(seat);
  const loops = 24;
  const knot = Array.from({ length: loops + 1 }, (_, k) => {
    const t = (k * Math.PI * 2) / loops;
    return spot(seat, out, (Math.sin(t) + 2 * Math.sin(2 * t)) * 0.0062, (Math.cos(t) - 2 * Math.cos(2 * t)) * 0.0056, -Math.sin(3 * t) * 0.0058);
  });
  tube(b, { line: knot, radius: () => THICK * 0.95, round: 6, color: strands, twisted: 0.62, skin: () => seat.skin, out: (j) => out.clone().addScaledVector(knot[j]!.clone().sub(seat.at), 12), paint: () => 0.9 });

  return ([[1, 0.17, 0.022], [-1, 0.105, 0.012]] as const).map(([s, length, drift]): ChainSpec => {
    const from = spot(seat, out, s * 0.009, -0.006, 0.004);
    const at = (t: number): Vector3 => from.clone().addScaledVector(seat.u, s * drift * t).addScaledVector(out, 0.03 * Math.sin(t * 1.9)).add(new Vector3(0, -length * t, 0));
    const [bone] = addChain(rig, B.hips, [from]) as [number];
    const skin = (t: number): Skin => [B.hips, bone, Math.min(1, 0.25 + t * 4)];
    const n = 13;
    tube(b, { line: Array.from({ length: n + 1 }, (_, k) => at(k / n)), radius: (j) => THICK * lerp(0.85, 0.75, j / n), round: 6, color: strands, twisted: 0.7, skin: (j) => skin(j / n), out, paint: () => 0.9 });
    const end = at(0.98);
    const down = at(1).sub(at(0.86)).normalize();
    tassel(b, end, down, 0.078, 0.0205, 12, skin(1));
    return { bones: [bone], end: end.clone().addScaledVector(down, 0.07), stiffness: 0.08, damping: 0.87, gravity: 5, maxAngle: 1.1, keep: { side: 1, slack: 0.04 } };
  });
}
