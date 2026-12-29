/** Marlo standing, seen from either side of a fight and well past his shoulders: the lamp does not cover his head. */
import { Bone, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { B, RIG_BONES } from '../../src/characters/bones';
import { BECK as MARLO } from '../../src/characters/beck';
import { JOINT, LAMP } from '../../src/characters/marlo/lamp';
import { LAMP_DOWN, MARLO_IDLE, marloGear } from '../../src/characters/marlo/standing';
import { MARLO_STYLE } from '../../src/characters/marlo/style';
import { PARAMS } from '../../src/characters/poseParams';
import { createPose } from '../../src/characters/solver';
import { fighterBody } from './fighterBody';

const { rig, solver } = fighterBody(MARLO_STYLE, MARLO);
const AHEAD = new Vector3(0, -0.19, 1).normalize();
/** Balls that cover the lamp: [from its middle as built, radius]. Housing, glass, back, chimney and handle. */
const LAMP_BALLS: readonly (readonly [Vector3, number])[] = [
  [new Vector3(), 0.23], [AHEAD.clone().multiplyScalar(0.18), 0.22], [AHEAD.clone().multiplyScalar(-0.18), 0.2],
  [new Vector3(0, 0.25, -0.08), 0.08], [new Vector3(0, 0.26, 0.12), 0.05],
];
const HEAD_RADIUS = 0.16;
/** A fight's camera looks down from head height and more; the dev page's near one looks up from the chest. */
const HEIGHTS = [1.2, 1.9];
const DISTANCES = [4.4, 7];

/** The lamp arm on its chest, as `lamp()` hangs them, for the gear to turn. */
function arm(): { bones: Bone[]; arm: Bone } {
  const bones = Array.from({ length: RIG_BONES }, () => new Bone());
  const held = new Bone();
  held.quaternion.copy(rig.restQuat[B.spine3]).invert();
  held.add(new Bone());
  bones[B.spine3]!.add(held);
  return { bones: [...bones, held], arm: held };
}

describe('Marlo\'s lamp while he stands', () => {
  it('leaves his head free from 40 degrees before to 40 behind, on both sides', () => {
    const fake = arm();
    const gear = marloGear(fake.bones);
    const out = createPose();
    const p = new Float32Array(PARAMS);
    const reach = LAMP.clone().sub(JOINT);
    const chest = new Quaternion();
    const head = new Vector3();
    const eye = new Vector3();
    const ball = new Vector3();
    let least = Infinity;
    let where = '';
    for (let seconds = 0; seconds <= 20; seconds += 0.5) {
      p.set(MARLO_IDLE.pose);
      MARLO_IDLE.alive!(seconds, p);
      solver.solve(p, out);
      solver.fk(out);
      solver.gaze(out, MARLO_STYLE.gaze, MARLO_IDLE.head, 1);
      solver.fk(out);
      gear('idle', null, 0, seconds);
      chest.copy(solver.world[B.spine3]!).multiply(rig.restQuat[B.spine3].clone().invert());
      // How far the gear has turned the arm, in the frame he is built in.
      const turned = rig.restQuat[B.spine3].clone().multiply(fake.arm.quaternion);
      const centre = reach.clone().applyQuaternion(turned).add(JOINT).sub(rig.restPos[B.spine3]).applyQuaternion(chest).add(solver.pos[B.spine3]!);
      head.set(0, 0.09, 0).applyQuaternion(solver.world[B.head]!.clone().multiply(rig.restQuat[B.head].clone().invert())).add(solver.pos[B.head]!);
      for (const side of [1, -1]) {
        for (let degrees = -40; degrees <= 40; degrees += 5) {
          const a = (side * (90 + degrees) * Math.PI) / 180;
          for (const height of HEIGHTS) {
            for (const distance of DISTANCES) {
              eye.set(Math.sin(a) * distance, height, Math.cos(a) * distance);
              const toHead = head.clone().sub(eye);
              for (const [offset, radius] of LAMP_BALLS) {
                const toBall = ball.copy(offset).applyQuaternion(chest).add(centre).sub(eye);
                if (toBall.length() > toHead.length() + radius) continue;
                const gap = toBall.angleTo(toHead) - Math.asin(radius / toBall.length()) - Math.asin(HEAD_RADIUS / toHead.length());
                if (gap < least) [least, where] = [gap, `at ${seconds} s, side ${side}, ${degrees} degrees, eye ${height} m, ${distance} m`];
              }
            }
          }
        }
      }
    }
    expect(least, where).toBeGreaterThan(0);
  });

  it('is let down only while he stands', () => {
    const fake = arm();
    const built = fake.arm.quaternion.clone();
    const gear = marloGear(fake.bones);
    gear('idle', null, 0, 1);
    expect(fake.arm.quaternion.angleTo(built)).toBeGreaterThan(1);
    gear('run', null, 0, 1);
    expect(fake.arm.quaternion.angleTo(built)).toBeLessThan(1e-6);
    expect(LAMP_DOWN.angleTo(new Quaternion())).toBeGreaterThan(1);
  });
});
