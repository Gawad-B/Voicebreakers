/**
 * The bag and the heel wheels, which no pose can move. The bag comes off the back into the hand for the blows made with
 * it, and round to the front for a guard; both ways are a weight that only changes so fast, so that a move broken off
 * takes it home without a jump. The wheels turn by the ground they cover.
 */
import { Quaternion, Vector3 } from 'three';
import type { Bone } from 'three';
import { clamp, clamp01, smoothstep } from '../../core/math';
import type { MoveSlot } from '../../core/types';
import { FIGHTERS } from '../../sim/fighters';
import { B } from '../bones';
import { Eased } from '../idle';
import type { Gear } from '../style';
import { SATCHEL_BONE } from './satchel';
import { TICK } from './standing';
import { WHEEL_BONES, WHEEL_RADIUS } from './wheels';

/** The middle of the case from its bone, in the frame the bag was built in. */
export const BAG_CENTRE = new Vector3(0, 0, -0.133);
/** How far past the hand the middle of the bag flies, for each blow that is made with it. */
const SWUNG: Partial<Record<MoveSlot, number>> = { light3: 0.28, heavy2: 0.28, hammer: 0.28, air3: 0.28, special: 0.42 };
/** Shares of the way a second: out to the hand, round to the front, and home again. */
const [DRAW, RAISE, HOME] = [15, 10, 9];
/** How far out to the right the bag swings to get past the body. */
const ROUND = 0.32;
const X = new Vector3(1, 0, 0);
const UP = new Vector3(0, 1, 0);
const FORE = new Vector3(0, 0, 1);

const toward = (from: number, to: number, most: number, back: number): number => clamp(to, from - back, from + most);

export function taviGear(bones: readonly Bone[]): Gear {
  const bag = bones.find((b) => b.name === SATCHEL_BONE);
  const wheels = WHEEL_BONES.map((name) => bones.find((b) => b.name === name)!);
  // A body put together without its parts has nothing here to move.
  if (!bag || wheels.includes(undefined!)) return () => {};
  const restPos = bag.position.clone();
  const restQuat = bag.quaternion.clone();
  const wheelRest = wheels.map((w) => w.quaternion.clone());
  const angle = [0, 0];
  const was = [new Vector3(), new Vector3()];
  let last = Number.NaN;
  let swung = 0;
  let raised = 0;
  let past = 0.28;
  let both = false;
  const [round, across] = [new Eased(), new Eased()];
  const [spine, root] = [bones[B.spine2]!, bones[B.hips]!.parent!];
  const [centre, home, hand, dir, spot, forward] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const [swingAt, frontAt] = [new Vector3(), new Vector3()];
  const [swingTurn, frontTurn] = [new Quaternion(), new Quaternion()];
  const [turned, aim, parent, facing, spun] = [new Quaternion(), new Quaternion(), new Quaternion(), new Quaternion(), new Quaternion()];

  /** Adds where one hand is to `hand`, and where its arm points to `dir`. */
  const reach = (shoulder: number, share: number): void => {
    bones[shoulder + 2]!.getWorldPosition(spot);
    hand.addScaledVector(spot, share);
    dir.addScaledVector(spot, share * 2);
    dir.addScaledVector(bones[shoulder]!.getWorldPosition(spot), -share);
    dir.addScaledVector(bones[shoulder + 1]!.getWorldPosition(spot), -share);
  };

  return (action, move, tick, seconds) => {
    const dt = Number.isNaN(last) ? 0 : clamp(seconds - last, 0, 0.1);
    last = seconds;

    let flung = 0;
    const d = action === 'attack' && move ? SWUNG[move] : undefined;
    if (d !== undefined) {
      const def = FIGHTERS.tavi.moves[move!]!;
      const over = def.startup + def.active + (move === 'special' ? 0 : 2);
      const back = move === 'special' ? 12 : def.recovery - 5;
      flung = smoothstep(clamp01(tick / (def.startup - 1))) * (1 - smoothstep(clamp01((tick - over) / back)));
      past = d;
      both = move === 'hammer';
    }
    const guarding = action === 'guard' || action === 'guardHit' || action === 'perfectGuard';
    swung = toward(swung, flung, DRAW * dt, HOME * dt);
    raised = toward(raised, guarding ? 1 : 0, RAISE * dt, HOME * dt);

    bag.position.copy(restPos);
    bag.quaternion.copy(restQuat);
    // Standing, it swings on after each tick of the heel, about the body's own axis so that it never goes into it.
    const late = (tick / 60) * TICK * Math.PI * 2 - 1.4;
    const stands = action === 'idle' ? 1 : 0;
    bag.quaternion.multiply(spun.setFromAxisAngle(UP, round.toward(stands * Math.sin(late) * 0.11, action, tick, seconds)));
    bag.quaternion.multiply(spun.setFromAxisAngle(FORE, across.toward(stands * Math.sin(late - 0.8) * 0.07, action, tick, seconds)));
    if (swung > 0 || raised > 0) {
      spine.getWorldQuaternion(parent);
      root.getWorldQuaternion(facing);
      turned.copy(parent).multiply(bag.quaternion);
      home.copy(restPos).applyMatrix4(spine.matrixWorld);
      centre.copy(BAG_CENTRE).applyQuaternion(turned).add(home);
      // While a hand has it, where it is flying to follows the hand. Let go, it comes home from where that was last.
      if (swung > 0) {
        if (flung > 0) {
          hand.set(0, 0, 0);
          dir.set(0, 0, 0);
          reach(B.upperArmR, both ? 0.5 : 1);
          if (both) reach(B.upperArmL, 0.5);
          dir.normalize();
          root.worldToLocal(swingAt.copy(hand).addScaledVector(dir, past));
          swingTurn.copy(facing).invert().multiply(aim.setFromUnitVectors(X, dir));
        }
        turned.slerp(aim.copy(facing).multiply(swingTurn), swung);
        centre.lerp(spot.copy(swingAt).applyMatrix4(root.matrixWorld), swung);
      }
      if (raised > 0) {
        if (guarding) {
          hand.set(0, 0, 0);
          dir.set(0, 0, 0);
          reach(B.upperArmR, 0.5);
          reach(B.upperArmL, 0.5);
          hand.addScaledVector(forward.set(0, 0, 1).applyQuaternion(facing), 0.11);
          hand.y += 0.1;
          hand.addScaledVector(forward.set(1, 0, 0).applyQuaternion(facing), -0.03);
          root.worldToLocal(frontAt.copy(hand));
          frontTurn.setFromAxisAngle(UP, Math.PI);
        }
        turned.slerp(aim.copy(facing).multiply(frontTurn), raised);
        centre.lerp(spot.copy(frontAt).applyMatrix4(root.matrixWorld), raised);
      }
      spot.set(-ROUND, 0, 0).applyQuaternion(facing);
      centre.addScaledVector(spot, Math.max(Math.sin(Math.PI * swung), Math.sin(Math.PI * raised)));
      centre.y = Math.max(centre.y, 0.13);
      spot.copy(BAG_CENTRE).applyQuaternion(turned);
      spine.worldToLocal(bag.position.copy(centre).sub(spot));
      bag.quaternion.copy(parent.invert()).multiply(turned);
    }

    for (let i = 0; i < wheels.length; i++) {
      const wheel = wheels[i]!;
      wheel.getWorldPosition(spot);
      const dx = spot.x - was[i]!.x;
      const dz = spot.z - was[i]!.z;
      const far = Math.hypot(dx, dz);
      // Only on the floor, and not over a change of place that no wheel rolled. Standing, the heel's tick lifts a wheel and rolls none.
      if (action !== 'idle' && dt > 0 && spot.y < 0.13 && far > 0.002 && far < 0.4) {
        forward.set(0, 0, 1).applyQuaternion(wheel.parent!.getWorldQuaternion(spun));
        angle[i]! += (dx * forward.x + dz * forward.z < 0 ? -far : far) / WHEEL_RADIUS;
      }
      was[i]!.copy(spot);
      // Waiting for the start, the back wheel spins where it is.
      if (action === 'charge' && i === 1) angle[1]! += dt * 34;
      wheel.quaternion.copy(wheelRest[i]!).multiply(spun.setFromAxisAngle(X, angle[i]!));
    }
  };
}
