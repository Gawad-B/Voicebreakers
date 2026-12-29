/** As much of two fighters' models as a fight touches. */
import { Bone, Group, Object3D } from 'three';
import { newMatch } from '../sim/helpers';

export function roomActors() {
  const [sample] = newMatch().fighters;
  const actor = () => ({
    model: {
      root: new Group(), bones: { spine3: new Bone(), footL: new Bone(), footR: new Bone(), hips: new Bone() },
      weaponTip: new Object3D(), weaponBase: new Object3D(), setGlow() {}, setWeaponVisible() {}, leaveAfterimage() {}, updateSprings() {},
    },
    animator: { setCinematicPose() {}, update() {} },
    before: { ...sample }, state: { ...sample },
  });
  return { tamsin: actor(), juno: actor(), ibo: actor(), quill: actor() };
}
