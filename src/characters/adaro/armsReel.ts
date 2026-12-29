/** The line reel on the back of her glove: a spool between two pierced cheeks, a crank on the thumb's side, and the line's way out. */
import { Vector2, Vector3 } from 'three';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import { torus } from '../shapes';
import { piping } from '../voss/clockwork';
import { lathe, plate } from '../voss/clockworkKit';
import type { Frame } from '../voss/clockworkKit';
import { backAt, fingerOn, fingerSkin } from './armsHand';
import { C } from './build';

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const DOWN = new Vector3(0, -1, 0);

/** The axle: along the hand and above its bones; it lies across the hand, a little toward the thumb. */
const AXLE = { x: 0.056, y: 0.0535, z: 0.001 };
const RADIUS = 0.0285;
/** Half the way between the cheeks. */
const HALF = 0.0125;

const circle = (r: number, n: number, x = 0, y = 0, from = 0): Vector2[] =>
  Array.from({ length: n }, (_, i) => new Vector2(x + r * Math.cos(from + (i * Math.PI * 2) / n), y + r * Math.sin(from + (i * Math.PI * 2) / n)));
const box = (x: number, y: number, cut: number): Vector2[] =>
  [[x, cut - y], [x, y - cut], [x - cut, y], [cut - x, y], [-x, y - cut], [-x, cut - y], [cut - x, -y], [x - cut, -y]].map(([u, w]) => new Vector2(u, w));

export function reel(b: MeshBuilder, rig: Rig): void {
  const wrist = rig.restPos[B.handL]!;
  const skin = rigid(B.handL);
  const held = b.line;
  const at = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z).add(wrist);
  const axle = (z: number): Vector3 => at(AXLE.x, AXLE.y, AXLE.z + z);
  /** Looking out of the thumb's side, or out of the other. */
  const facing = (s: number, z: number): Frame => ({ at: axle(s * z), u: X, w: s > 0 ? Y : DOWN });

  b.line = held * 0.7;
  // The saddle, bowed leather under brass.
  const top = backAt(AXLE.x, AXLE.z);
  plate(b, { at: at(AXLE.x, top, AXLE.z), u: X, w: Z.clone().negate() }, [box(0.0275, 0.0205, 0.008)], { h0: -0.008, h1: 0.0032, bevel: 0.0015, color: C.brassDeep, edge: C.brass, skin });
  for (const s of [1, -1]) {
    // A cheek with its five holes and a raised rim.
    const holes = Array.from({ length: 5 }, (_, k) => {
      const turn = ((k + 0.25) * Math.PI * 2) / 5;
      return circle(0.0058, 7, 0.0158 * Math.cos(turn), 0.0158 * Math.sin(turn)).reverse();
    });
    plate(b, facing(s, HALF), [circle(RADIUS, 22), ...holes], { h0: 0, h1: 0.003, bevel: 0.001, color: C.brass, edge: C.brassPale, skin });
    lathe(b, facing(s, HALF), [[RADIUS - 0.0036, 0.0028], [RADIUS - 0.003, 0.0044], [RADIUS - 0.0004, 0.0044], [RADIUS + 0.0006, 0.0026]].reverse().map(([r, h]) => [r!, h!] as const), 22, C.brassPale, skin);
    // The leg it stands on, up to the axle.
    const leg = [[0.0115, 0.0325], [0.0045, 0.0015], [0.0022, -0.0038], [-0.0022, -0.0038], [-0.0045, 0.0015], [-0.0115, 0.0325]].map(([x, y]) => new Vector2(x, y! * -s));
    plate(b, facing(s, HALF), [s > 0 ? leg.reverse() : leg], { h0: 0.0036, h1: 0.0062, bevel: 0.0008, color: C.brassDeep, edge: C.brass, skin });
  }
  // The spool, wound full: the line lies on it in rows.
  const rows = 6;
  const wound = Array.from({ length: rows * 2 + 1 }, (_, k) => [k % 2 ? 0.0215 : 0.0202, -HALF + (k * HALF) / rows] as const);
  b.line = 0;
  lathe(b, facing(1, 0), wound, 18, C.thread, skin);
  b.line = held * 0.6;
  // The nut on the far side; on the thumb's side the crank with its wooden knob.
  lathe(b, facing(-1, HALF), [[0.0052, 0.006], [0.0052, 0.0086], [0.0034, 0.0102], [0, 0.0106]], 6, C.brassPale, skin);
  lathe(b, facing(1, HALF), [[0.0062, 0.006], [0.0062, 0.0092], [0.0046, 0.0112], [0, 0.0116]], 10, C.brassPale, skin);
  const turn = 0.9;
  const [cx, cy] = [Math.cos(turn), Math.sin(turn)];
  const lever = [[-0.0075, -0.003], [0.0195, -0.0024], [0.0225, 0], [0.0195, 0.0024], [-0.0075, 0.003], [-0.0095, 0]].map(([x, y]) => new Vector2(x! * cx - y! * cy, x! * cy + y! * cx));
  plate(b, facing(1, HALF), [lever], { h0: 0.0092, h1: 0.0116, bevel: 0.0007, color: C.brass, edge: C.brassPale, skin });
  const knob: Frame = { ...facing(1, HALF), at: axle(HALF).add(new Vector3(cx * 0.019, cy * 0.019, 0)) };
  lathe(b, knob, [[0.0022, 0.0112], [0.0022, 0.0132], [0.0046, 0.0138], [0.0056, 0.0175], [0.005, 0.0222], [0.003, 0.0242], [0, 0.0246]], 9, C.toggle, skin);

  // The line runs off the spool, through an eye at the knuckles, and along the first finger to a ring on it.
  const eye = at(0.1005, backAt(0.1, 0.014) + 0.0088, 0.0135);
  torus(b, eye, Z, Y, 0.0055, 0.0015, C.brass, skin, 12);
  lathe(b, { at: at(0.1005, backAt(0.1, 0.014) - 0.001, 0.0135), u: Z, w: X }, [[0.0042, 0], [0.0042, 0.002], [0.002, 0.003], [0.0016, 0.0046]], 8, C.brass, skin);
  const finger = fingerOn(rig, 1, 0.0011);
  const ring = finger(0.52, Math.PI / 2).add(finger(0.52, -Math.PI / 2)).multiplyScalar(0.5);
  torus(b, ring, Z, Y, 0.0104, 0.0016, C.brass, fingerSkin(1, 0.5), 14);
  const line = [
    { p: axle(0.004).add(new Vector3(0.0085, 0.0196, 0)), skin }, { p: eye.clone().add(new Vector3(0, -0.0008, 0)), skin },
    { p: at(0.111, backAt(0.112, 0.022) + 0.0022, 0.022), skin }, { p: finger(0.1, 1.45, 0.0022), skin: fingerSkin(1, 0.04) }, { p: finger(0.55, 1.45, 0.0022), skin: fingerSkin(1, 0.5) },
  ];
  b.line = held * 0.8;
  piping(b, line, 0.00085, C.thread);
  b.line = held;
}
