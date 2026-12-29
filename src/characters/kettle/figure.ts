/** Her body and clothes from the neck down, without gauntlets and boiler. */
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import type { ChainSpec } from '../springs';
import { arms } from './figureArms';
import { belt } from './figureBelt';
import { boots } from './figureBoots';
import { jacketTrim } from './figureCollar';
import { jacketBody } from './figureJacket';
import { top } from './figureTop';
import { trousers } from './figureTrousers';

export function figure(b: MeshBuilder, _rig: Rig): ChainSpec[] {
  top(b);
  jacketBody(b);
  jacketTrim(b);
  arms(b);
  trousers(b);
  belt(b);
  boots(b);
  return [];
}
