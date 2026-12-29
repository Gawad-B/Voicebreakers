/** Her body and clothes from the neck down, without her arms. */
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import type { ChainSpec } from '../springs';
import { collar } from './figureCollar';
import { jacketBody } from './figureJacket';
import { sash } from './figureSash';
import { shins } from './figureShins';
import { shoes } from './figureShoes';
import { tail } from './figureTail';
import { trousers } from './figureTrousers';

export function figure(b: MeshBuilder, rig: Rig): ChainSpec[] {
  trousers(b);
  shoes(b);
  jacketBody(b);
  collar(b);
  return [...tail(b, rig), ...sash(b, rig), ...shins(b, rig)];
}
