/** What he carries: the harness of dark straps with its oil gauge, the tank on his back, and the lamp on its hinged iron arm. */
import { B } from '../bones';
import { JOINT, LAMP } from '../marlo/lamp';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import type { ChainSpec } from '../springs';
import { straps } from './gearStraps';
import { OUTLET, tank } from './gearTank';
import { lamp } from './lamp';
import { hose, lampArm } from './lampArm';
import { sheen } from './lampKit';

export function gear(b: MeshBuilder, rig: Rig): ChainSpec[] {
  // The first chain on his chest: his props and his standing pose look for the lamp's two bones there and turn them. No spring does.
  const [arm, held] = addChain(rig, B.spine3, [JOINT, LAMP]) as [number, number];
  const line = b.line;
  b.line = 1.15;
  sheen(b, () => {
    lamp(b, rigid(held));
    lampArm(b, arm, held);
  });
  hose(b, OUTLET, arm, held);
  b.line = line;
  sheen(b, () => tank(b));
  straps(b);
  return [];
}
