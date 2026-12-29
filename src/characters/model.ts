import { Bone, Group, Matrix4, Mesh, Object3D, Quaternion, Skeleton, SkinnedMesh, Vector3 } from 'three';
import type { BufferGeometry, Material } from 'three';
import type { Expression, FighterModel } from '../core/contracts';
import type { FighterId } from '../core/types';
import { occluder, STAND_INS } from '../render/occluders';
import { LAYER_NOT_MIRRORED } from '../render/shared';
import { outlineMaterial } from '../render/toon';
import { createAfterimage } from './afterimage';
import { B, BONE_NAMES } from './bones';
import { ATLAS_COLUMNS, ATLAS_ROWS, EXPRESSIONS, drawFaceAtlas, faceCellOf } from './faceTexture';
import type { FaceSpec, Look } from './faceTexture';
import { shoeTip } from './ground';
import { buildFacePatch } from './head';
import type { HeadDims } from './head';
import { MeshBuilder } from './meshBuilder';
import type { MotionLibrary } from './motion';
import { buildRig } from './rig';
import type { Proportions, Rig } from './rig';
import { Springs } from './springs';
import type { ChainSpec } from './springs';
import { faceMaterial, fighterMaterial } from './surfaceMaterial';

export interface FighterDesign {
  /** A `FighterId` once the fighter is on the list; until then only the picture page shows it. */
  id: string;
  proportions: Proportions;
  head: HeadDims;
  face: FaceSpec;
  /** The surface the face is drawn on, where the head is not the common one. */
  facePatch?: () => BufferGeometry;
  outline: number;
  glow: number;
  /** The colour of the afterimage. */
  ghost: number;
  /** Fills the skinned body; may add spring bones to the rig. */
  body(b: MeshBuilder, rig: Rig): ChainSpec[];
  /** A rigid weapon built along +Z from the grip, held in the right hand. */
  weapon?: (b: MeshBuilder) => void;
  /** The same weapon in its other shape, on the same grip. */
  weaponOpen?: (b: MeshBuilder) => void;
  /** Swing trail ends: metres from the grip along the weapon, or from the right wrist along the hand. */
  trail: readonly [number, number];
}

/** Seconds a blink lasts, from one to the next, and between the two of a double one, which comes this often. */
const BLINK = 0.11;
const BLINK_EVERY = [2.5, 5] as const;
const AGAIN_AFTER = 0.12;
const TWICE = 0.15;
/** Seconds the eyes stay straight between two glances aside, and that a glance lasts. */
const DART_AFTER = [2, 6] as const;
const DART = [0.4, 1.2] as const;

/** The share of the way to the camera that must lie sideways for a glance to find it: straight ahead the eyes meet it anyway. */
const ASIDE = 0.15;

const view = new Matrix4();
const viewer = new Vector3();

/**
 * The side of a face that a camera is on, as the face itself is drawn: 1 is the right of the picture, which is the
 * left of the one it belongs to. `rest` is how the head's bone was turned when the face was built.
 */
export function sideOf(face: Object3D, rest: Quaternion, camera: Object3D): Look {
  viewer.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(view.copy(face.matrixWorld).invert()).applyQuaternion(rest);
  const { x, z } = viewer;
  return Math.abs(x) < ASIDE * Math.hypot(x, z) ? 0 : x > 0 ? 1 : -1;
}

/** When the eyes blink and glance at the camera. `random` gives numbers from 0 up to 1, as `Math.random` does. */
export class EyeClock {
  blinking = false;
  look: Look = 0;
  /** Seconds until the lids next move. */
  private lids: number;
  /** Seconds until the eyes next move, counted only while they may. */
  private eyes: number;
  private again = false;
  private second = false;

  constructor(private readonly random: () => number) {
    this.lids = this.between(BLINK_EVERY);
    this.eyes = this.between(DART_AFTER);
  }

  private between([low, high]: readonly [number, number]): number {
    return low + (high - low) * this.random();
  }

  /** Runs both on by `dt` seconds. `darting` says whether they may glance, and `side` where to. True when either changed. */
  update(dt: number, darting: boolean, side: Look): boolean {
    let changed = false;
    this.lids -= dt;
    if (this.lids <= 0) {
      this.blinking = !this.blinking;
      changed = true;
      if (this.blinking) {
        this.lids = BLINK;
        this.again = !this.second && this.random() < TWICE;
      } else {
        this.second = this.again;
        this.lids = this.again ? AGAIN_AFTER : this.between(BLINK_EVERY) - BLINK;
        this.again = false;
      }
    }
    if (this.look !== 0) {
      this.eyes -= dt;
      if (this.eyes <= 0 || !darting || this.blinking || side === -this.look) {
        this.look = 0;
        this.eyes = this.between(DART_AFTER);
        changed = true;
      }
    } else if (darting) {
      this.eyes -= dt;
      // A glance is over before the next blink, cut short if it must be; with no room for one it waits the blink out.
      if (this.eyes <= 0 && side !== 0 && !this.blinking && !this.second && this.lids > DART[0]) {
        this.look = side;
        this.eyes = Math.min(this.between(DART), this.lids);
        changed = true;
      }
    }
    return changed;
  }
}

export interface FighterRig {
  rig: Rig;
  /** Lets a pose put the weapon away without fighting `setWeaponVisible`. */
  setPoseHidesWeapon(hidden: boolean): void;
  /** Says whether the fighter stands and waits: only then do the eyes leave the other for a moment. */
  setStanding(standing: boolean): void;
  /** Metres from the joint of its toes to where its shoe touches the floor on tiptoe, measured on this body. */
  shoeAhead?: number;
}

const registry = new WeakMap<FighterModel, FighterRig>();

export function rigOf(model: FighterModel): FighterRig {
  const found = registry.get(model);
  if (!found) throw new Error('Model was not built by buildFighter');
  return found;
}

/** A mesh that follows bones, never culled: its place is theirs. */
export function skinned(geometry: BufferGeometry, material: Material, skeleton: Skeleton, bind: Matrix4): SkinnedMesh {
  const mesh = new SkinnedMesh(geometry, material);
  mesh.bind(skeleton, bind);
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * A rigid weapon that hangs from `holder` and is still drawn as the body is, by the same programs: a skeleton of one
 * bone, the holder itself. Its geometry is in the holder's space.
 */
export function held(geometry: BufferGeometry, material: Material, ink: Material, holder: Bone, shade = true): { mesh: SkinnedMesh; skeleton: Skeleton } {
  const skeleton = new Skeleton([holder], [new Matrix4()]);
  const mesh = skinned(geometry, material, skeleton, new Matrix4());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const line = skinned(geometry, ink, skeleton, new Matrix4());
  line.layers.set(LAYER_NOT_MIRRORED);
  mesh.add(line);
  if (shade) occluder(mesh);
  return { mesh, skeleton };
}

/**
 * Frees what the meshes under `root` hold of their own: geometries, skeletons and their stand-ins for the creases.
 * Materials are left alone: disposing the last one that uses a program throws the program away, and the next fighter
 * would have to compile it again.
 */
export function release(root: Object3D): void {
  root.traverse((o) => {
    const at = STAND_INS.indexOf(o as Mesh);
    if (at >= 0) STAND_INS.splice(at, 1);
    if (!(o instanceof Mesh)) return;
    (o.geometry as BufferGeometry).dispose();
    if (o instanceof SkinnedMesh) o.skeleton.dispose();
  });
  root.removeFromParent();
}

export function assembleFighter(design: FighterDesign, lib: MotionLibrary): FighterModel {
  const steps = assembleSteps(design, lib);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/**
 * The same in pieces, so that no frame has to wait for all of it. Given up between two of them, it leaves nothing
 * behind: nothing has reached the graphics chip yet, and nothing outside knows of it.
 */
export function* assembleSteps(design: FighterDesign, lib: MotionLibrary): Generator<void, FighterModel> {
  const root = new Group();
  root.name = design.id;
  const rig = buildRig(design.proportions, lib, root);
  const builder = new MeshBuilder();
  const chains = design.body(builder, rig);
  yield;
  const bodyGeometry = builder.build();
  yield;
  root.updateMatrixWorld(true);
  const skeleton = new Skeleton(rig.skinBones);
  const { material, amount } = fighterMaterial(design.glow);
  const ink = outlineMaterial({ color: design.outline, widthPx: 2, surface: true });

  const body = skinned(bodyGeometry, material, skeleton, root.matrixWorld);
  body.castShadow = true;
  body.receiveShadow = true;
  const line = skinned(bodyGeometry, ink, skeleton, root.matrixWorld);
  line.layers.set(LAYER_NOT_MIRRORED);
  root.add(body, line);

  // Face: rigid on the head bone, with its geometry moved into that bone's frame.
  const head = rig.bones[B.head];
  const faceGeometry = design.facePatch?.() ?? buildFacePatch(design.head);
  const { chinY, scale } = design.head;
  faceGeometry.translate(0, -chinY, 0).scale(scale, scale, scale).translate(0, chinY, 0);
  const headInverse = head.matrixWorld.clone().invert();
  faceGeometry.applyMatrix4(headInverse);
  const atlas = drawFaceAtlas(design.face);
  const face = faceMaterial(atlas);
  const faceMesh = new Mesh(faceGeometry, face.material);
  faceMesh.receiveShadow = true;
  let side: Look = 0;
  faceMesh.onBeforeRender = (_renderer, _scene, camera) => {
    side = sideOf(faceMesh, rig.restQuat[B.head], camera);
  };
  head.add(faceMesh);
  yield;

  const hand = rig.bones[B.handR];
  const handInverse = rig.restQuat[B.handR].clone().invert();
  const grip = new Vector3(-0.075 * design.proportions.handScale, -0.02, 0.012).applyQuaternion(handInverse);
  const holder = new Bone();
  holder.position.copy(grip);
  holder.quaternion.copy(handInverse);
  hand.add(holder);
  let weapon: SkinnedMesh | null = null;
  let weaponTriangles = 0;
  const ghosts = [{ geometry: bodyGeometry, skeleton, mesh: body, shown: () => true }];
  if (design.weapon) {
    const wb = new MeshBuilder();
    design.weapon(wb);
    const geometry = wb.build();
    const carried = held(geometry, material, ink, holder, false);
    weapon = carried.mesh;
    holder.add(weapon);
    weaponTriangles = wb.triangles;
    ghosts.push({ geometry, skeleton: carried.skeleton, mesh: weapon, shown: () => carried.mesh.visible });
  }
  let unfolded: SkinnedMesh | null = null;
  /** What the other shape hangs from, so that it can turn about its shaft. */
  const turning = new Bone();
  holder.add(turning);
  if (design.weaponOpen) {
    const wb = new MeshBuilder();
    design.weaponOpen(wb);
    const geometry = wb.build();
    const carried = held(geometry, material, ink, turning, false);
    unfolded = carried.mesh;
    unfolded.visible = false;
    holder.add(unfolded);
    ghosts.push({ geometry, skeleton: carried.skeleton, mesh: unfolded, shown: () => carried.mesh.visible });
  }
  const afterimage = createAfterimage(ghosts, design.ghost);
  const along = design.weapon ? new Vector3(0, 0, 1) : new Vector3(-1, 0, 0);
  const marker = (distance: number): Object3D => {
    const o = new Object3D();
    o.position.copy(along).multiplyScalar(distance);
    holder.add(o);
    return o;
  };

  root.updateMatrixWorld(true);
  const springs = new Springs(chains, rig.skinBones);

  let expression = 0;
  const eyes = new EyeClock(Math.random);
  const showCell = (): void => {
    const cell = faceCellOf(expression, eyes.blinking, eyes.look);
    face.cell.set((cell % ATLAS_COLUMNS) / ATLAS_COLUMNS, 1 - (Math.floor(cell / ATLAS_COLUMNS) + 1) / ATLAS_ROWS);
  };
  showCell();

  let userVisible = true;
  let poseHidden = false;
  let standing = false;
  let open = false;
  const showWeapon = (): void => {
    const shown = userVisible && !poseHidden;
    if (weapon) weapon.visible = shown && !(open && unfolded);
    if (unfolded) unfolded.visible = shown && open;
  };
  const rootPosition = new Vector3();
  const rootQuaternion = new Quaternion();
  const rootScale = new Vector3();

  const bones = Object.fromEntries(BONE_NAMES.map((name, i) => [name, rig.bones[i]])) as FighterModel['bones'];
  const model: FighterModel = {
    id: design.id as FighterId,
    root,
    bones,
    weaponBase: marker(design.trail[0]),
    weaponTip: marker(design.trail[1]),
    triangles: builder.triangles + faceGeometry.index!.count / 3 + weaponTriangles,
    setExpression(e: Expression): void {
      expression = Math.max(0, EXPRESSIONS.indexOf(e));
      showCell();
    },
    setGlow(value: number): void { amount.value = Math.min(1, Math.max(0, value)); },
    setWeaponVisible(visible: boolean): void {
      userVisible = visible;
      showWeapon();
    },
    setWeaponOpen(value: boolean, spin = 0): void {
      turning.rotation.z = spin;
      if (value === open) return;
      open = value;
      showWeapon();
    },
    afterimages: afterimage.root,
    leaveAfterimage(seconds: number): void {
      afterimage.leave(seconds, root.position.y);
    },
    updateSprings(dt: number): void {
      afterimage.update(dt);
      root.updateWorldMatrix(true, false);
      root.matrixWorld.decompose(rootPosition, rootQuaternion, rootScale);
      springs.update(dt, rootPosition.y + 0.02);
      // Only the calm and the fierce, the first two, have eyes drawn aside.
      if (eyes.update(dt, standing && expression < 2, side)) showCell();
    },
    dispose(): void {
      release(root);
      atlas.dispose();
      // Not `afterimage.dispose`, which takes its material with it. Its geometries are those of the body and weapon.
      for (const copy of afterimage.root.children) (copy as SkinnedMesh).skeleton.dispose();
      afterimage.root.removeFromParent();
    },
  };
  // Last, because the stand-ins are listed where others see them.
  occluder(body);
  if (weapon) occluder(weapon);
  if (unfolded) occluder(unfolded);
  registry.set(model, {
    rig,
    shoeAhead: shoeTip(bodyGeometry, rig.restPos[B.toeL]),
    setPoseHidesWeapon(hidden: boolean): void {
      if (hidden === poseHidden) return;
      poseHidden = hidden;
      showWeapon();
    },
    setStanding(value: boolean): void {
      standing = value;
    },
  });
  return model;
}
