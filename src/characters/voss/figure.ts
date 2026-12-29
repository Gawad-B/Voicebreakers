/** What of her body shows, and all she wears below the neck. */
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import type { ChainSpec } from '../springs';
import { arms } from './figureArms';
import { belts } from './figureBelts';
import { boots } from './figureBoots';
import { jacketTrim } from './figureCollar';
import { hands } from './figureHands';
import { jacketBody } from './figureJacket';
import { trousers } from './figureLegs';
import { tails } from './figureTails';
import { underclothes } from './figureTrunk';

export function figure(b: MeshBuilder, rig: Rig): ChainSpec[] {
  underclothes(b);
  jacketBody(b);
  jacketTrim(b);
  arms(b);
  hands(b, rig);
  trousers(b);
  boots(b);
  belts(b);
  return tails(b, rig);
}
