/** Where fighters and their props, such as a thrown blade, are: close to the floor, which darkens under them, and as casters of shadow. */
import { Vector3, type Object3D, type Vector4 } from 'three';
import type { Cast } from './cast';

const PARTS = [['footL', 0.26], ['footR', 0.26], ['hips', 0.5]] as const;
const PROP = 0.3;
/** Balls that hold all a fighter, and a prop, cast a shadow with. */
const BODY_BALL = 2;
const PROP_BALL = 0.8;
/** A prop with its middle this close to a fighter's has its whole ball inside theirs, and needs none of its own. */
const WITHIN = BODY_BALL - PROP_BALL;
/** More than two fighters ever have out: up to eight at once. */
const MOST_PROPS = 12;

/** Call every drawn frame, after posing. */
export function createContacts(cast: Cast, contacts: readonly Vector4[], casters: readonly Vector4[]): () => void {
  const at = new Vector3();
  /** The camera's focus: between the fighters. */
  const focus = new Vector3();
  // Four in a team fight, while both sides change at once.
  const bodies = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  /** The props in the picture, the nearest to the focus first. */
  const near: Object3D[] = [];
  const far = new Float64Array(MOST_PROPS);
  let used = 0;
  let shaded = 0;
  let standing = 0;
  let props = 0;

  function add(place: Vector3, radius: number): void {
    contacts[used++]?.set(place.x, Math.max(0, place.y), place.z, radius);
  }

  function sort(prop: Object3D): void {
    const distance = focus.distanceToSquared(prop.position);
    let k = Math.min(props, MOST_PROPS - 1);
    if (props === MOST_PROPS && distance >= far[k]!) return;
    for (; k > 0 && far[k - 1]! > distance; k--) {
      far[k] = far[k - 1]!;
      near[k] = near[k - 1]!;
    }
    far[k] = distance;
    near[k] = prop;
    props = Math.min(props + 1, MOST_PROPS);
  }

  function inABody(place: Vector3): boolean {
    for (let k = 0; k < standing; k++) if (bodies[k]!.distanceToSquared(place) <= WITHIN * WITHIN) return true;
    return false;
  }

  return () => {
    used = shaded = standing = props = 0;
    focus.set(0, 0, 0);
    let seen = 0;
    for (let k = 0; k < cast.present.length; k++) if (cast.present[k]!.model.root.visible) seen++;
    for (let k = 0; k < cast.present.length; k++) {
      const { model } = cast.present[k]!;
      if (!model.root.visible) continue;
      model.bones.hips.getWorldPosition(at);
      bodies[standing++]!.copy(at);
      focus.add(at);
      casters[shaded++]?.set(at.x, at.y, at.z, BODY_BALL);
      const first = used;
      let low = false;
      for (let p = 0; p < PARTS.length; p++) {
        const part = PARTS[p]!;
        add(model.bones[part[0]].getWorldPosition(at), part[1]);
        low ||= at.y < part[1];
      }
      // While teams change places there are too few for all, and nobody this high leaves a shadow on the floor. Two always
      // have room, and darken the wall beside them as well.
      if (!low && seen > 2) used = first;
    }
    if (standing > 0) focus.divideScalar(standing);
    for (let k = 0; k < cast.present.length; k++) {
      const objects = cast.present[k]!.props?.objects;
      for (let o = 0; objects && o < objects.length; o++) {
        const prop = objects[o]!;
        if (prop.visible && !prop.userData['still']) sort(prop);
      }
    }
    for (let k = 0; k < props; k++) {
      const { position } = near[k]!;
      add(position, PROP);
      if (shaded < casters.length && !inABody(position)) casters[shaded++]!.set(position.x, position.y, position.z, PROP_BALL);
    }
    for (let i = used; i < contacts.length; i++) contacts[i]!.w = 0;
    for (let i = shaded; i < casters.length; i++) casters[i]!.set(0, 0, 0, 0);
  };
}
