/** Reading a timeline at a tick. Pure, and nothing is allocated. */
import { clamp01, lerp } from '../../core/math';
import type { FighterId, UltTier } from '../../core/types';
import { ROSTER } from '../roster';
import type { Local, PlaceKey, PoseSpan, ShotSpan, Timeline, ValueKey } from './types';

export function timelineFor(id: FighterId, tier: UltTier): Timeline {
  return tier === 'weak' ? ROSTER[id].weakUlt : ROSTER[id].ult;
}

export function spanAt<T extends { from: number; to: number }>(spans: readonly T[], tick: number): T {
  for (let i = 0; i < spans.length; i++) {
    if (tick < spans[i]!.to) return spans[i]!;
  }
  return spans[spans.length - 1]!;
}

const progress = (span: { from: number; to: number }, tick: number): number =>
  clamp01((tick - span.from) / Math.max(1, span.to - 1 - span.from));

export function poseT(span: PoseSpan, tick: number): number {
  return lerp(span.t0, span.t1, progress(span, tick));
}

export interface Placement { f: number; r: number; u: number; yaw: number }

export function placeAt(path: readonly PlaceKey[], tick: number, out: Placement): void {
  let i = 0;
  while (i + 1 < path.length && path[i + 1]!.at <= tick) i++;
  const a = path[i]!;
  const next = path[i + 1];
  const b = next && !next.cut ? next : a;
  const t = b === a ? 0 : clamp01((tick - a.at) / (b.at - a.at));
  out.f = lerp(a.f, b.f, t);
  out.r = lerp(a.r, b.r, t);
  out.u = lerp(a.u, b.u, t);
  out.yaw = lerp(a.yaw, b.yaw, t);
}

export function valueAt(keys: readonly ValueKey[], tick: number): number {
  let i = 0;
  while (i + 1 < keys.length && keys[i + 1]!.at <= tick) i++;
  const a = keys[i]!;
  const b = keys[i + 1];
  if (!b || tick <= a.at) return a.value;
  return lerp(a.value, b.value, clamp01((tick - a.at) / (b.at - a.at)));
}

export interface ShotSample { eye: [number, number, number]; look: [number, number, number]; fov: number; roll: number }

function mix(a: Local, b: Local | undefined, t: number, out: [number, number, number]): void {
  for (let k = 0; k < 3; k++) out[k] = b ? lerp(a[k]!, b[k]!, t) : a[k]!;
}

export function shotAt(shots: readonly ShotSpan[], tick: number, out: ShotSample): void {
  const s = spanAt(shots, tick);
  const t = progress(s, tick);
  mix(s.eye, s.eyeEnd, t, out.eye);
  mix(s.look, s.lookEnd, t, out.look);
  if (s.orbit) {
    const angle = lerp(s.orbit.from, s.orbit.to, t);
    out.eye[0] = out.look[0] + Math.cos(angle) * s.orbit.radius;
    out.eye[1] = out.look[1] + Math.sin(angle) * s.orbit.radius;
  }
  out.fov = lerp(s.fov, s.fovEnd ?? s.fov, t);
  out.roll = lerp(s.roll ?? 0, s.rollEnd ?? s.roll ?? 0, t);
}
