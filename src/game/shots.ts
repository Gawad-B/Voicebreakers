/** Camera shots of a fighter from in front, kept clear of the other one and inside the wall. */
import { Vector3 } from 'three';
import type { CameraShot } from '../core/contracts';

const WALL = 16.4;
const CLEARANCE = 1.2;

export function newShot(): CameraShot {
  return { position: new Vector3(), target: new Vector3(), fov: 50, roll: 0 };
}

export interface Spot { x: number; y: number; z: number }

export interface Framing {
  /** Radians round from straight ahead. */
  angle: number;
  distance: number;
  eye: number;
  look: number;
  fov: number;
}

export function frontShot(shot: CameraShot, at: Spot, facing: number, frame: Framing, other: Spot): void {
  let yaw = facing + frame.angle;
  let x = at.x + Math.sin(yaw) * frame.distance;
  let z = at.z + Math.cos(yaw) * frame.distance;
  if (Math.hypot(x - other.x, z - other.z) < CLEARANCE) {
    yaw = facing - frame.angle - 0.7;
    x = at.x + Math.sin(yaw) * frame.distance;
    z = at.z + Math.cos(yaw) * frame.distance;
  }
  if (Math.hypot(x, z) > WALL) {
    const inward = Math.atan2(-at.x, -at.z) + frame.angle * 0.5;
    x = at.x + Math.sin(inward) * frame.distance;
    z = at.z + Math.cos(inward) * frame.distance;
  }
  shot.position.set(x, at.y + frame.eye, z);
  shot.target.set(at.x, at.y + frame.look, at.z);
  shot.fov = frame.fov;
  shot.roll = 0;
}

/** A low view from the side of the line between two fighters, on the side nearer the middle. */
export function sideShot(shot: CameraShot, loser: Spot, winner: Spot): void {
  const dx = loser.x - winner.x;
  const dz = loser.z - winner.z;
  const length = Math.hypot(dx, dz) || 1;
  const x = loser.x * 0.7 + winner.x * 0.3;
  const z = loser.z * 0.7 + winner.z * 0.3;
  const side = (-dz * x + dx * z) / length > 0 ? -1 : 1;
  shot.position.set(x - (dz / length) * 4.6 * side, 0.6, z + (dx / length) * 4.6 * side);
  shot.target.set(x, 0.7 + loser.y * 0.6, z);
  shot.fov = 46;
  shot.roll = 0.06 * side;
}
