/** The hinged iron arm that carries the lamp behind his right shoulder, and the rubber hose that feeds it from the tank. */
import { Vector3 } from 'three';
import { smoothstep } from '../../core/math';
import { B } from '../bones';
import { fine } from '../marrow/figureFittings';
import { JOINT, ROOT } from '../marlo/lamp';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { sweep } from '../voss/clockworkKit';
import { C } from './build';
import { AHEAD, RIGHT, UP, at, facing, rivet, spun, tube } from './lampKit';

/** Where the upper length takes hold of the lamp: at the pin on the side of his head, so that it stays joined however the lamp turns. */
const HUB = at(-0.04, 0.272, 0);

const lowerWay = JOINT.clone().sub(ROOT).normalize();
const upperWay = HUB.clone().sub(JOINT).normalize();
/** Both lengths swing about axes that stand across them, pointing away from his back. */
export const HINGE = lowerWay.clone().cross(upperWay).normalize();
if (HINGE.z > 0) HINGE.negate();

/** A flat iron bar with cut edges between two pins, its broad side across the hinge. */
function bar(b: MeshBuilder, from: Vector3, to: Vector3, half: number, skin: Skin): void {
  const along = to.clone().sub(from).normalize();
  const side = HINGE.clone().cross(along).normalize();
  const rings = [0, 0.12, 0.88, 1].map((t) => ([[-1, -0.0025], [-0.75, -0.006], [0.75, -0.006], [1, -0.0025], [1, 0.0025], [0.75, 0.006], [-0.75, 0.006], [-1, 0.0025]] as const)
    .map(([x, up]) => from.clone().lerp(to, t).addScaledVector(side, x * half * (t === 0 || t === 1 ? 1 : 0.72)).addScaledVector(HINGE, up)));
  sweep(b, rings, { color: () => C.iron, skin: () => skin });
}

/** A hinge: a drum between the bars, and a brass cap on it. */
function hinge(b: MeshBuilder, p: Vector3, from: number, to: number, skin: Skin): void {
  spun(b, facing(p, HINGE, skin), 14, [
    { color: C.ironDeep, rings: [[0, from], [0.026, from], [0.026, to - 0.012]] },
    { color: C.iron, rings: [[0.026, to - 0.012], [0.034, to - 0.011], [0.034, to - 0.002], [0.03, to]] },
    { color: C.brass, rings: [[0.021, to], [0.021, to + 0.005], [0.015, to + 0.01], [0, to + 0.012]] },
  ]);
}

export function lampArm(b: MeshBuilder, arm: number, held: number): void {
  const back = rigid(B.spine3);
  const armSkin = rigid(arm);
  const lampSkin = rigid(held);
  fine(b, 0.8, () => {
    for (const s of [1, -1]) {
      const off = HINGE.clone().multiplyScalar(s * 0.02);
      bar(b, ROOT.clone().add(off), JOINT.clone().add(off), 0.0215, back);
    }
    // Two rungs with brass heads between the bars.
    for (const t of [0.33, 0.67]) {
      spun(b, facing(ROOT.clone().lerp(JOINT, t), HINGE, back), 8, [
        { color: C.ironDeep, rings: [[0.007, -0.02], [0.007, 0.026]] }, { color: C.brass, rings: [[0.0095, 0.025], [0.0085, 0.0305], [0, 0.032]] },
      ]);
    }
    hinge(b, ROOT, -0.045, 0.036, back);
    hinge(b, JOINT, -0.036, 0.036, armSkin);
    // The upper length is one straight pipe: its foot goes with the arm and its head with the lamp.
    tube(b, [JOINT.clone().addScaledVector(upperWay, 0.02), JOINT.clone().lerp(HUB, 0.33), JOINT.clone().lerp(HUB, 0.67), HUB], {
      radius: () => 0.0165, sides: 10, rings: 1, color: C.iron, skin: (t) => (t < 0.5 ? armSkin : lampSkin),
    });
    // Its socket on the joint, and the ball by which it holds the lamp.
    spun(b, facing(JOINT, upperWay, armSkin), 10, [
      { color: C.ironDeep, rings: [[0.0235, 0.012], [0.0235, 0.056]] }, { color: C.brass, rings: [[0.026, 0.056], [0.027, 0.06], [0.027, 0.068], [0.024, 0.072], [0.016, 0.0725]] },
    ]);
    spun(b, { at: HUB, u: AHEAD, w: UP.clone().negate(), skin: lampSkin }, 10, [
      { color: C.iron, rings: [[0.012, -0.026], [0.024, -0.018], [0.0285, -0.004], [0.026, 0.01]] }, { color: C.brass, rings: [[0.018, 0.012], [0.018, 0.018], [0.013, 0.023], [0, 0.025]] },
    ]);
  });
}

/** Where the hose leaves the tank, and where it goes into the lamp. */
const INLET = at(-0.155, 0.142, -0.142);
const INLET_WAY = RIGHT.clone().sub(UP).normalize();

export function hose(b: MeshBuilder, outlet: Vector3, arm: number, held: number): void {
  const above = (t: number, up: number, off: number): Vector3 => ROOT.clone().lerp(JOINT, t).addScaledVector(UP, up).addScaledVector(HINGE, off);
  const beside = (t: number, off: number): Vector3 => JOINT.clone().lerp(HUB, t).addScaledVector(HINGE, off);
  const points = [
    outlet, outlet.clone().add(new Vector3(0, 0.05, -0.004)), above(-0.12, 0.058, 0.01), above(0.12, 0.05, 0.02), above(0.45, 0.042, 0.012), above(0.8, 0.045, 0.012),
    above(1.03, 0.075, 0.05), beside(0.3, 0.055), beside(0.5, 0.075), INLET.clone().addScaledVector(INLET_WAY, 0.06), INLET.clone().addScaledVector(INLET_WAY, 0.012),
  ];
  // Its parts by the way along it: on the tank, on his back, on the arm, and over to the lamp.
  const skin = (t: number): Skin => (t < 0.2 ? [B.spine2, B.spine3, smoothstep((t - 0.03) / 0.15)] : t < 0.66 ? [B.spine3, arm, smoothstep((t - 0.5) / 0.16)] : [arm, held, smoothstep((t - 0.68) / 0.26)]);
  tube(b, points, { radius: () => 0.0115, sides: 8, rings: 33, color: C.hose, skin, paint: (j) => (j % 3 === 0 ? 0.3 : 1) });
  fine(b, 0.6, () => {
    spun(b, facing(INLET, INLET_WAY, rigid(held)), 10, [
      { color: C.brassDeep, rings: [[0.024, -0.012], [0.022, 0.009]] }, { color: C.brass, rings: [[0.017, 0.009], [0.018, 0.012], [0.018, 0.028], [0.0145, 0.032], [0.011, 0.032]] },
    ]);
    // Two clips hold it to the iron.
    for (const t of [0.45, 0.8]) rivet(b, facing(above(t, 0.024, 0.024), HINGE, rigid(B.spine3)), 0.009, C.brass);
  });
}
