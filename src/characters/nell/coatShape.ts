import type { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { torsoSkin } from '../body';
import { B } from '../bones';
import type { Skin } from '../meshBuilder';
import type { Rig } from '../rig';
import { v } from '../shapes';
import { BACK, FRONT, TRUNK, trunkPoint } from './build';

export const HEM = 0.44;
export const COLLAR = 1.165;
export const RAIL = 1.108;
export const BELT = 0.93;
/** How far each front edge stands from the middle of the front, radians. */
const open = (y: number): number => lerp(0.62, 0.5, clamp01((y - HEM) / (BELT - HEM))) + 0.2 * smoothstep(clamp01((y - 1.03) / 0.12));

/** The angle of the coat `s` of the way from the edge on her left round the back to the edge on her right. */
export const coatAngle = (s: number, y: number): number => FRONT + open(y) + s * (Math.PI * 2 - open(y) * 2);

/** Gathered tight on the rail, pinched by the rope, and falling in even folds that deepen to the hem. */
function fold(angle: number, y: number): number {
  const depth = y > RAIL ? 0.004 * clamp01((COLLAR - y) / (COLLAR - RAIL))
    : y > BELT ? lerp(0.004, 0.013, Math.sin(Math.PI * 0.85 * clamp01((y - BELT) / (RAIL - BELT))))
      : lerp(0.007, 0.042, smoothstep(clamp01((BELT - y) / 0.4)));
  // Round ridges with a narrow valley between each two, as a drawn curtain hangs.
  return depth * Math.abs(Math.sin((angle - BACK) * 5.5 + Math.PI / 2)) ** 0.6;
}

const WAIST = TRUNK.find((s) => s[0] >= BELT)!;

/** A point on the coat, `lift` metres outside its cloth. */
export function coatPoint(y: number, angle: number, lift: number): Vector3 {
  const grow = 0.013 + fold(angle, y) + lift;
  if (y >= BELT) return trunkPoint(y, angle, grow);
  // Below the rope it hangs free of the body and flares a little.
  const down = clamp01((BELT - y) / (BELT - HEM)) ** 0.4;
  const wide = v(Math.cos(angle) * (lerp(WAIST[1], 0.172, down) + grow), y, -Math.sin(angle) * (lerp(WAIST[2], 0.128, down) + grow));
  const near = trunkPoint(Math.max(TRUNK[0]![0], y), angle, grow);
  const free = 1 - smoothstep(clamp01((y - 0.84) / (BELT - 0.84)));
  near.y = y;
  return near.lerp(wide, free);
}

/** Below the waist the cloth goes partly with the leg under it, soon enough to clear a lifted thigh: much at the front edges, less behind. */
export function coatSkin(rig: Rig, p: Vector3): Skin {
  if (p.y >= 0.88) return torsoSkin(rig, p.y);
  const side = smoothstep(clamp01(Math.abs(p.x) / 0.1));
  const share = lerp(0.5, 0.86, smoothstep(clamp01(p.z / 0.1 + 0.5)));
  return [B.hips, p.x >= 0 ? B.thighL : B.thighR, share * side * smoothstep(clamp01((0.88 - p.y) / 0.16))];
}
