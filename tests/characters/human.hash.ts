/** One number for everything a fighter's design builds, to see that it has not moved. */
import { Group } from 'three';
import type { BufferGeometry } from 'three';
import { buildFacePatch } from '../../src/characters/head';
import { MeshBuilder } from '../../src/characters/meshBuilder';
import type { FighterDesign } from '../../src/characters/model';
import { buildRig } from '../../src/characters/rig';
import { fighterBody } from './fighterBody';
import { TAMSIN_STYLE } from '../../src/characters/tamsinStyle';

export function hashOf(design: FighterDesign): string {
  const { lib } = fighterBody(TAMSIN_STYLE, design);
  const rig = buildRig(design.proportions, lib, new Group());
  const body = new MeshBuilder();
  design.body(body, rig);
  const geometries: BufferGeometry[] = [body.build(), buildFacePatch(design.head)];
  if (design.weapon) {
    const weapon = new MeshBuilder();
    design.weapon(weapon);
    geometries.push(weapon.build());
  }
  let hash = 0x811c9dc5;
  const add = (n: number): void => { hash = Math.imul(hash ^ (Math.round(n * 1e4) | 0), 0x01000193) >>> 0; };
  for (const g of geometries) {
    for (const name of Object.keys(g.attributes).sort()) g.getAttribute(name).array.forEach(add);
    g.getIndex()!.array.forEach(add);
  }
  for (const p of rig.restPos) p.toArray().forEach(add);
  return hash.toString(16);
}
