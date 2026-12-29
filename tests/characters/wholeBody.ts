/**
 * A fighter as the game draws them, in node: the mesh on its bones, moved by the whole animator with its floor step.
 * A file that uses it mocks `rigOf` to give back the model's own `parts`.
 */
import { Group, Matrix4, Object3D, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { createStyledAnimator } from '../../src/characters/animator';
import { B, BONE_NAMES } from '../../src/characters/bones';
import { MeshBuilder } from '../../src/characters/meshBuilder';
import type { FighterDesign } from '../../src/characters/model';
import type { Rig } from '../../src/characters/rig';
import { buildRig } from '../../src/characters/rig';
import { Springs } from '../../src/characters/springs';
import type { ChainSpec } from '../../src/characters/springs';
import type { FighterStyle } from '../../src/characters/style';
import type { FighterModel } from '../../src/core/contracts';
import type { FighterAction, FighterId, MoveSlot } from '../../src/core/types';
import type { SimFighter } from '../../src/sim/state';
import { fight } from '../sim/helpers';
import { FIGHTING, fighterBody } from './fighterBody';

export type Foot = 'L' | 'R';
export const FEET = ['L', 'R'] as const;

/** A corner of a shoe: where it is in the frames of its two bones, and the share of the second. */
interface Corner { at: Vector3; a: number; b: number; share: number }
interface Made { geometry: BufferGeometry; inverse: Matrix4[] }

const made = new Map<FighterId, Made>();
const toes = { L: B.toeL, R: B.toeR } as const;
const ankles = { L: B.footL, R: B.footR } as const;

/** The mesh, built once for each fighter, with the bones it was built on, and the chains that hang from this body's own. */
function meshOf(id: FighterId, design: FighterDesign, rig: Rig, root: Group): { mesh: Made; chains: readonly ChainSpec[] } {
  const builder = new MeshBuilder();
  const chains = design.body(builder, rig);
  root.updateMatrixWorld(true);
  let one = made.get(id);
  if (!one) made.set(id, one = { geometry: builder.build(), inverse: rig.skinBones.map((bone) => bone.matrixWorld.clone().invert()) });
  return { mesh: one, chains };
}

function corner({ geometry }: Made, i: number): Corner {
  const weight = geometry.getAttribute('skinWeight').getY(i);
  const joint = geometry.getAttribute('skinIndex');
  return { at: new Vector3().fromBufferAttribute(geometry.getAttribute('position'), i), a: joint.getX(i), b: joint.getY(i), share: weight };
}

function corners({ geometry }: Made, bones: readonly number[]): Corner[] {
  const at = geometry.getAttribute('position');
  const joint = geometry.getAttribute('skinIndex');
  const weight = geometry.getAttribute('skinWeight');
  const out: Corner[] = [];
  for (let i = 0; i < at.count; i++) {
    const [a, b, share] = [joint.getX(i), joint.getY(i), weight.getY(i)];
    if (bones.includes(share > 0.5 ? b : a)) out.push({ at: new Vector3().fromBufferAttribute(at, i), a, b, share });
  }
  return out;
}

/** `changed` is laid over the fighter's own style. */
export function wholeBody(id: FighterId, changed: Partial<FighterStyle> = {}) {
  const [, own, design] = FIGHTING.find((f) => f[0] === id)!;
  const style = { ...own, ...changed };
  const { lib } = fighterBody(style, design);
  const root = new Group();
  const rig = buildRig(design.proportions, lib, root);
  const { mesh, chains } = meshOf(id, design, rig, root);
  const springs = new Springs(chains, rig.skinBones);
  const shoes = { L: corners(mesh, [B.footL, B.toeL]), R: corners(mesh, [B.footR, B.toeR]) };
  const holder = new Object3D();
  holder.quaternion.copy(rig.restQuat[B.handR]!).invert();
  const weaponTip = new Object3D();
  weaponTip.position.set(0, 0, design.trail[1]);
  rig.bones[B.handR]!.add(holder.add(weaponTip));
  /** What the animator last told the model about standing. */
  const told = { standing: false };
  const parts = { rig, setPoseHidesWeapon: () => {}, setStanding: (standing: boolean) => { told.standing = standing; } };
  const model = {
    id, root, weaponTip, parts, setExpression: () => {}, setWeaponOpen: () => {},
    bones: Object.fromEntries(BONE_NAMES.map((name, i) => [name, rig.bones[i]!])),
  } as unknown as FighterModel;
  const animator = createStyledAnimator(model, lib, style);
  const at = fight({ fighters: [id, 'juno'] }, 4).fighters[0] as SimFighter;
  let was: SimFighter = { ...at, x: 0, y: 0, z: 0, facing: 0 };

  const [p, q] = [new Vector3(), new Vector3()];
  const place = (c: Corner, out: Vector3): Vector3 => {
    out.copy(c.at).applyMatrix4(mesh.inverse[c.a]!).applyMatrix4(rig.skinBones[c.a]!.matrixWorld);
    if (c.share > 0) out.lerp(q.copy(c.at).applyMatrix4(mesh.inverse[c.b]!).applyMatrix4(rig.skinBones[c.b]!.matrixWorld), c.share);
    return out;
  };

  return {
    style, rig, root, told, animator,
    /** Runs one tick of an action. */
    tick(action: FighterAction, tick: number, move: MoveSlot | null = null, more: Partial<SimFighter> = {}): void {
      const now: SimFighter = { ...at, x: 0, y: 0, z: 0, facing: 0, ...more, action, move, actionTick: tick };
      animator.update(was, now, 1, 1 / 60);
      was = now;
      root.updateMatrixWorld(true);
    },
    /** Runs an action from its first tick to its last, looking after each. */
    play(action: FighterAction, ticks: number, look: (tick: number) => void = () => {}, move: MoveSlot | null = null): void {
      for (let t = 0; t <= ticks; t++) {
        this.tick(action, t, move);
        look(t);
      }
    },
    /** Lets what hangs swing for a tick, as the model does after the animator. */
    swing(): void {
      springs.update(1 / 60, 0);
      root.updateMatrixWorld(true);
    },
    geometry: mesh.geometry,
    /** Where these vertices of the mesh are drawn now, whenever it is called. */
    points(vertices: readonly number[]): () => Vector3[] {
      const some = vertices.map((i) => corner(mesh, i));
      const out = some.map(() => new Vector3());
      return () => {
        some.forEach((c, i) => place(c, out[i]!));
        return out;
      };
    },
    bone: (i: number): Vector3 => rig.bones[i]!.getWorldPosition(new Vector3()),
    ankle: (foot: Foot): Vector3 => rig.bones[ankles[foot]]!.getWorldPosition(new Vector3()),
    toe: (foot: Foot): Vector3 => rig.bones[toes[foot]]!.getWorldPosition(new Vector3()),
    /** The lowest point drawn of a shoe. */
    sole(foot: Foot): number {
      let least = Infinity;
      for (const c of shoes[foot]) least = Math.min(least, place(c, p).y);
      return least;
    },
    /** The points of a shoe that satisfy `where`, given in the frame the body was built in. */
    shoe(foot: Foot, where: (built: Vector3) => boolean): () => Vector3[] {
      const some = shoes[foot].filter((c) => where(c.at));
      return () => some.map((c) => place(c, new Vector3()).clone());
    },
  };
}

export type WholeBody = ReturnType<typeof wholeBody>;
