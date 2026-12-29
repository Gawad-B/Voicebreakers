/** Small constructors that keep the timeline files readable. */
import type { PlaceKey, PoseSpan, ScenePose } from './types';

/** Where the victim stands, metres forward of the attacker. */
export const VICTIM_AT = 6;

export const pose = (from: number, to: number, name: ScenePose, t0 = 0, t1 = t0): PoseSpan => ({ from, to, pose: name, t0, t1 });

export const place = (at: number, f: number, r: number, u: number, yaw: number): PlaceKey => ({ at, f, r, u, yaw });
export const jump = (at: number, f: number, r: number, u: number, yaw: number): PlaceKey => ({ at, f, r, u, yaw, cut: true });

/** A point on a ring round the victim, facing it. */
export function around(at: number, angle: number, radius: number): PlaceKey {
  const f = Math.cos(angle) * radius;
  const r = Math.sin(angle) * radius;
  return jump(at, VICTIM_AT + f, r, 0, Math.atan2(r, -f));
}
