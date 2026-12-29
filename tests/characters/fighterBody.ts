/** Every fighter's skeleton in node, for tests that pose them without a page. */
import { AnimationClip, Group, Object3D, Quaternion, Vector3 } from 'three';
import gltf from '../../public/vendor/motion/AnimationLibrary_Godot_Standard.gltf?raw';
import { SOURCE_NAMES } from '../../src/characters/bones';
import { MARROW as IBO } from '../../src/characters/marrow';
import { IBO_STYLE } from '../../src/characters/ibo/style';
import { KETTLE as JUNO } from '../../src/characters/kettle';
import { JUNO_STYLE } from '../../src/characters/junoStyle';
import { BECK as MARLO } from '../../src/characters/beck';
import { MARLO_STYLE } from '../../src/characters/marlo/style';
import type { FighterDesign } from '../../src/characters/model';
import type { MotionLibrary } from '../../src/characters/motion';
import { THIMBLE as NELL } from '../../src/characters/thimble';
import { NELL_STYLE } from '../../src/characters/nell/style';
import { ODALYS } from '../../src/characters/odalys';
import { ODALYS_STYLE } from '../../src/characters/odalys/style';
import { ADARO as QUILL } from '../../src/characters/adaro';
import { QUILL_STYLE } from '../../src/characters/quill/style';
import { buildRig } from '../../src/characters/rig';
import { SABLE, SABLE_STYLE } from '../../src/characters/sable';
import { Solver } from '../../src/characters/solver';
import type { FighterStyle } from '../../src/characters/style';
import { VOSS } from '../../src/characters/voss';
import { TAMSIN_STYLE } from '../../src/characters/tamsinStyle';
import { TAVI } from '../../src/characters/tavi';
import { TAVI_STYLE } from '../../src/characters/tavi/style';
import type { FighterId } from '../../src/core/types';

interface Node { name: string; translation?: number[]; rotation?: number[]; scale?: number[]; children?: number[] }

/** The skeleton's rest pose, read from the library's JSON: the loader needs a browser. */
function library(): MotionLibrary {
  const { nodes } = JSON.parse(gltf) as { nodes: Node[] };
  const objects = nodes.map((n) => {
    const o = new Object3D();
    o.name = n.name.replace(/[[\].:/]/g, '');
    if (n.translation) o.position.fromArray(n.translation);
    if (n.rotation) o.quaternion.fromArray(n.rotation);
    if (n.scale) o.scale.fromArray(n.scale);
    return o;
  });
  nodes.forEach((n, i) => n.children?.forEach((c) => objects[i]!.add(objects[c]!)));
  const scene = new Group();
  for (const o of objects) if (!o.parent) scene.add(o);
  scene.updateMatrixWorld(true);
  const bones = SOURCE_NAMES.map((name) => scene.getObjectByName(name)!);
  return {
    restQuat: bones.map((o) => o.getWorldQuaternion(new Quaternion())),
    restPos: bones.map((o) => o.getWorldPosition(new Vector3())),
    rootQuat: new Quaternion(),
    clips: new Map(),
  };
}

const LIB = library();

export const FIGHTING: readonly (readonly [FighterId, FighterStyle, FighterDesign])[] = [
  ['tamsin', TAMSIN_STYLE, VOSS], ['juno', JUNO_STYLE, JUNO], ['ibo', IBO_STYLE, IBO], ['quill', QUILL_STYLE, QUILL], ['marlo', MARLO_STYLE, MARLO],
  ['nell', NELL_STYLE, NELL], ['sable', SABLE_STYLE, SABLE], ['odalys', ODALYS_STYLE, ODALYS], ['tavi', TAVI_STYLE, TAVI],
];

/** A skeleton of the fighter's build, its solver, and the library with empty clips under the names the style asks for. */
export function fighterBody(style: FighterStyle, design: FighterDesign) {
  const clips = new Map([...Object.values(style.clips).map(([name]) => name), 'Roll'].map((name) => [name, new AnimationClip(name, 1, [])]));
  const rig = buildRig(design.proportions, LIB, new Group());
  return { rig, solver: new Solver(rig), lib: { ...LIB, clips } };
}
