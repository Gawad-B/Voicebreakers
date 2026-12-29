import { Mesh, Quaternion, Vector3 } from 'three';
import type { AnimationClip } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { SOURCE_NAMES } from './bones';

export interface MotionLibrary {
  /** World rest rotation of each rig bone in the library's T-pose. */
  restQuat: readonly Quaternion[];
  /** World rest position of each rig bone, metres. */
  restPos: readonly Vector3[];
  /** Rotation of the node above the hips; hip tracks are expressed in its frame. */
  rootQuat: Quaternion;
  clips: ReadonlyMap<string, AnimationClip>;
}

export async function loadMotionLibrary(url = '/vendor/motion/AnimationLibrary_Godot_Standard.gltf'): Promise<MotionLibrary> {
  const gltf = await new GLTFLoader().loadAsync(url);
  gltf.scene.updateMatrixWorld(true);
  const restQuat: Quaternion[] = [];
  const restPos: Vector3[] = [];
  const rootQuat = new Quaternion();
  SOURCE_NAMES.forEach((name, i) => {
    const node = gltf.scene.getObjectByName(name);
    if (!node) throw new Error(`Motion library has no bone ${name}`);
    restQuat.push(node.getWorldQuaternion(new Quaternion()));
    restPos.push(node.getWorldPosition(new Vector3()));
    if (i === 0) node.parent?.getWorldQuaternion(rootQuat);
  });
  // Only the skeleton and clips are used; the mannequin mesh is dropped.
  gltf.scene.traverse((o) => { if (o instanceof Mesh) o.geometry.dispose(); });
  return { restQuat, restPos, rootQuat, clips: new Map(gltf.animations.map((c) => [c.name, c])) };
}
