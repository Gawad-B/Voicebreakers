import { Bone, Group } from 'three';
import { outlineMaterial } from '../render/toon';
import { MeshBuilder } from './meshBuilder';
import { held, type FighterDesign } from './model';
import { fighterMaterial } from './surfaceMaterial';

/** Half way between the pommel and the tip of the crescent, measured from the grip. */
const MIDDLE = 0.453;

/** The pendulum blade on its own, lying flat about its middle so a turn about Y spins it like a thrown blade. */
export function thrownPendulum(design: FighterDesign): Group {
  const builder = new MeshBuilder();
  design.weapon?.(builder);
  const geometry = builder.build();
  // The group is moved by the game; the blade's one bone is a child of it and carries the mesh along.
  const holder = new Bone();
  holder.position.z = -MIDDLE;
  holder.rotation.z = Math.PI / 2;
  const material = fighterMaterial(design.glow).material;
  const blade = held(geometry, material, outlineMaterial({ color: design.outline, widthPx: 2, surface: true }), holder);
  const group = new Group();
  group.add(holder);
  holder.add(blade.mesh);
  return group;
}
