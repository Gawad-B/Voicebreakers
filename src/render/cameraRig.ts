import { Vector3, type PerspectiveCamera } from 'three';
import type { CameraRig, CameraShot } from '../core/contracts';
import { clamp, clamp01, damp, lerp, smoothstep, wrapAngle } from '../core/math';
import type { MatchPhase, MatchState, PlayerIndex } from '../core/types';

const MAX_FOV = 72;
/** A long lens: it keeps a far opponent large next to the player. */
const BASE_FOV = 33.7;
const MAX_RADIUS = 25;
const TURN_RATE = 3;
/** How fast the view may turn off the line between the two as they close in or part, radians a second. */
const BEND_RATE = 3.2;
/** Metres between the two up to which a swing keeps its full speed. */
const SWING_ACROSS = 1.6;
/**
 * Seconds after a slip in which the view swings round, in which its middle goes from the old place to the new one, and
 * in which it has widened and tilted enough to hold the new one.
 */
const SWING_TIME = 0.5;
const TRACE_TIME = 0.35;
const FIND_TIME = 0.23;
const SHAKE_TIME = 0.28;
/** A blow this hard also pushes the view in for a moment. */
const PUSH_FROM = 0.9;
const PUSH_TIME = 0.1;
const PUSH_IN = 0.04;
/** Seconds in which the view goes round when a roll has changed their sides: slower than after a slip, so it does not whip. */
const ROLL_SWING_TIME = 0.8;
/** While one holds the other the view comes in by this share, at this rate. */
const HOLD_IN = 0.07;
const HOLD_RATE = 8;
/** How fast the camera follows a fight into the air: most of the way within a quarter of a second. */
const RISE_RATE = 14;
/** The share of a jump of the person's own that the camera follows while the other stays down. */
const LONE_RISE = 0.3;
/** Depth of the player in front of the camera, close in and at full separation. */
const NEAR_DEPTH = 6.1;
const FAR_DEPTH = 7.5;
const PITCH = 0.115;
const SIDE_VIEW = (50 * Math.PI) / 180;
/** Seen from the side, the farthest the camera goes back: from there on the lens widens, so the ring wall stays near it. */
const LEVEL_DEPTH = 8.8;
/** Head height used for framing, with the hair on the taller fighter. */
const HEAD = 1.85;
const HALF_BODY = 0.45;
/** Shares of the half picture that feet and heads may use. The top belongs to the health bars. */
const FEET_ROOM = 0.95;
const HEAD_ROOM = 0.7;

/** What a slip leaves of where the fighter was: the picture lets go of it bit by bit. */
interface Trace {
  /** From where the fighter now is to where the picture still has them, at the slip. */
  readonly from: Vector3;
  age: number;
  slipping: boolean;
}

interface Fit { half: number; pitch: number }

/** Metres kept between the two fighters on screen, measured at the nearer one. */
function screenGap(sep: number): number {
  return lerp(0.95, 1.25, clamp01((sep - 1.2) / 1.8));
}

/**
 * Angle between the camera's view and the line through the fighters that puts them `screenGap`
 * apart on screen, half each side of the middle.
 */
function viewAngle(sep: number, depth: number): number {
  const at = Math.max(1.2, sep);
  const gap = screenGap(at);
  const k = gap / (2 * depth);
  const angle = Math.atan(k) + Math.asin(Math.min(1, gap / (at * Math.hypot(1, k))));
  return sep >= 1.2 ? angle : lerp(SIDE_VIEW, angle, smoothstep(clamp01((sep - 0.6) / 0.6)));
}

export function createCameraRig(camera: PerspectiveCamera): CameraRig {
  const position = new Vector3();
  const target = new Vector3();
  const shotPosition = new Vector3();
  const shotTarget = new Vector3();
  const look = new Vector3();
  const focus = new Vector3();
  camera.userData['focus'] = focus;

  let yaw = 0;
  /** The yaw without what is left of a swing. */
  let line = 0;
  let bend = 0;
  let swing = 0;
  let swingAge = SWING_TIME;
  let swingTime = SWING_TIME;
  let closer = 0;
  let depth = NEAR_DEPTH;
  let height = 0;
  let climb = 0;
  let turnSign = 1;
  let phase: MatchPhase | null = null;
  /** Two people: seen from the side, and the stick goes by the camera. */
  let level = false;

  let shot = false;
  let shotFov = BASE_FOV;
  let shotRoll = 0;
  let releaseTime = 0;
  let releaseLeft = 0;

  const traces: readonly [Trace, Trace] = [
    { from: new Vector3(), age: TRACE_TIME, slipping: false },
    { from: new Vector3(), age: TRACE_TIME, slipping: false },
  ];
  /** Where each is drawn, and where the picture has them: the same but after a slip. */
  const drawn: readonly [Vector3, Vector3] = [new Vector3(), new Vector3()];
  const framed: readonly [Vector3, Vector3] = [new Vector3(), new Vector3()];
  const fitted: Fit = { half: 0, pitch: 0 };

  let shakeStrength = 0;
  let shakeAge = SHAKE_TIME;
  let shakeSide = 1;
  let pushLeft = 0;

  /** A critically damped spring: it starts from rest, so there is no jerk, and never overshoots. */
  function rise(to: number, dt: number): void {
    const decay = Math.exp(-RISE_RATE * dt);
    const off = height - to;
    const drive = (climb + RISE_RATE * off) * dt;
    climb = (climb - RISE_RATE * drive) * decay;
    height = to + (off + drive) * decay;
  }

  function apply(pos: Vector3, at: Vector3, fov: number, roll: number, dt: number): void {
    camera.position.copy(pos);
    camera.position.y = Math.max(0.5, camera.position.y);
    look.copy(at);
    if (shakeAge < SHAKE_TIME) {
      shakeAge += dt;
      const fade = clamp01(1 - shakeAge / SHAKE_TIME);
      const offset = Math.sin(shakeAge * 70) * fade * fade * shakeStrength * 0.18;
      // Kicks along the screen's own axes, mostly downwards, alternating sides.
      const dx = look.x - camera.position.x;
      const dz = look.z - camera.position.z;
      const length = Math.hypot(dx, dz) || 1;
      const x = (-dz / length) * offset * 0.6 * shakeSide;
      const z = (dx / length) * offset * 0.6 * shakeSide;
      camera.position.x += x;
      camera.position.z += z;
      camera.position.y -= offset;
      look.x += x;
      look.z += z;
      look.y -= offset;
    }
    camera.lookAt(look);
    if (roll !== 0) camera.rotateZ(roll);
    let zoomed = fov;
    const pushed = pushLeft > 0 ? PUSH_IN * (pushLeft / PUSH_TIME) : 0;
    const narrowed = Math.max(pushed, closer);
    if (narrowed > 0) zoomed = (Math.atan(Math.tan((fov * Math.PI) / 360) * (1 - narrowed)) * 360) / Math.PI;
    pushLeft = Math.max(0, pushLeft - dt);
    if (Math.abs(camera.fov - zoomed) > 0.01) {
      camera.fov = zoomed;
      camera.updateProjectionMatrix();
    }
  }

  /** Finds where a fighter is drawn. True when they have just slipped: they are somewhere else without having moved there. */
  function place(prev: MatchState, now: MatchState, i: PlayerIndex, alpha: number, dt: number, snap: boolean): boolean {
    const p = prev.fighters[i];
    const f = now.fighters[i];
    const trace = traces[i];
    const at = drawn[i];
    const slipping = f.action === 'slip';
    const slipped = slipping && !trace.slipping && !snap;
    trace.slipping = slipping;
    // Nobody is ever on the way of a slip.
    const share = slipping && p.action !== 'slip' ? 1 : alpha;
    at.set(lerp(p.x, f.x, share), lerp(p.y, f.y, share), lerp(p.z, f.z, share));
    if (slipped) {
      trace.from.copy(framed[i]).sub(at);
      trace.age = 0;
    } else trace.age = snap ? TRACE_TIME : Math.min(TRACE_TIME, trace.age + dt);
    framed[i].copy(at).addScaledVector(trace.from, 1 - smoothstep(trace.age / TRACE_TIME));
    return slipped;
  }

  /** Widens only when the two would not fit, then tilts just enough to hold heads and feet. `before` 1: as if nobody had slipped. */
  function fit(fx: number, fz: number, before: number): Fit {
    let top = -Math.PI;
    let bottom = Math.PI;
    let tanNeeded = 0;
    for (let i = 0; i < 2; i++) {
      const at = drawn[i]!;
      const { from, age } = traces[i]!;
      const left = age < FIND_TIME ? before : 0;
      const dx = at.x + from.x * left - position.x;
      const dz = at.z + from.z * left - position.z;
      const y = at.y + from.y * left - position.y;
      const deep = Math.max(1, dx * fx + dz * fz);
      tanNeeded = Math.max(tanNeeded, (Math.abs(dz * fx - dx * fz) + HALF_BODY) / deep / camera.aspect / 0.95);
      top = Math.max(top, Math.atan((y + HEAD) / deep));
      bottom = Math.min(bottom, Math.atan(y / deep));
    }
    const half = Math.min((MAX_FOV * Math.PI) / 360, Math.max((BASE_FOV * Math.PI) / 360, Math.atan(tanNeeded), (top - bottom) / (FEET_ROOM + HEAD_ROOM)));
    const lowest = -bottom - half * FEET_ROOM;
    fitted.half = half;
    fitted.pitch = clamp(PITCH, lowest, Math.max(lowest, half * HEAD_ROOM - top));
    return fitted;
  }

  function follow(prev: MatchState, now: MatchState, alpha: number, dt: number, watched: PlayerIndex | null): void {
    level = watched === null;
    const player = watched ?? 0;
    // Only a match begins with an intro, with the fighters in their corners. Every later round goes on from where they are.
    const snap = phase === null || (now.phase === 'intro' && phase !== 'intro');
    phase = now.phase;
    if (snap) releaseLeft = 0;
    const other: PlayerIndex = player === 0 ? 1 : 0;
    const slippedA = place(prev, now, player, alpha, dt, snap);
    const slippedB = place(prev, now, other, alpha, dt, snap);
    const slipped = slippedA || slippedB;
    const a = drawn[player];
    const b = drawn[other];
    const { x: ax, y: ay, z: az } = framed[player];
    const { x: bx, y: by, z: bz } = framed[other];

    // `yaw` follows the line to the opponent only, so holding forward always walks at them. The
    // framing turns the view away from it without touching the controls.
    const apart = Math.hypot(b.x - a.x, b.z - a.z);
    let wanted = apart > 0.05 ? Math.atan2(b.x - a.x, b.z - a.z) : line;
    // Seen from the side, the line has no head or tail: whoever passes the other changes sides instead of the view going round.
    if (level && !snap && Math.abs(wrapAngle(wanted - line)) > Math.PI / 2) wanted = wrapAngle(wanted + Math.PI);
    const rolling = now.fighters[0].action === 'roll' || now.fighters[1].action === 'roll';
    // Rolled through: the two have changed places, and the line between them points the other way at once.
    const crossed = !slipped && !snap && rolling && apart > 0.5 && Math.abs(wrapAngle(wanted - line)) > Math.PI / 2;
    let diff = wrapAngle(wanted - (slipped || crossed ? yaw : line));
    // A slip is a half turn, as far one way as the other: the way round on which the one who slipped passes behind.
    if (slipped) turnSign = slippedB ? 1 : -1;
    else if (crossed) turnSign = now.fighters[other].action === 'roll' ? 1 : -1;
    // Near a half turn the short way flips from frame to frame, so keep the last direction.
    if (Math.abs(diff) > 2.6) {
      if (diff * turnSign < 0) diff += 2 * Math.PI * turnSign;
    } else if (Math.abs(diff) > 0.05) turnSign = Math.sign(diff);
    if (snap || slipped || crossed) {
      // After a slip, or a roll through, the line is somewhere else at once, and the view swings round to it.
      line = wanted;
      swing = snap ? 0 : -diff;
      swingTime = crossed ? ROLL_SWING_TIME : SWING_TIME;
      swingAge = 0;
    } else {
      // The farther apart they are, the farther the same turn takes them across the screen.
      swingAge = Math.min(swingTime, swingAge + dt * Math.min(1, SWING_ACROSS / apart));
      const closeness = smoothstep(clamp01((apart - 0.4) / 1));
      // Passing through each other, the line between them says nothing until they are apart again.
      const passing = rolling && Math.abs(diff) > Math.PI / 2;
      const step = passing ? 0 : clamp(diff * (1 - Math.exp(-9 * dt)), -TURN_RATE * dt, TURN_RATE * dt);
      line = wrapAngle(line + step * closeness);
    }
    yaw = wrapAngle(line + swing * (1 - smoothstep(swingAge / swingTime)));
    const holding = now.fighters[0].action === 'held' || now.fighters[1].action === 'held'
      || now.fighters[0].action === 'throwing' || now.fighters[1].action === 'throwing';
    closer = snap ? 0 : damp(closer, holding ? HOLD_IN : 0, HOLD_RATE, dt);
    const sep = Math.hypot(bx - ax, bz - az);

    const back = level
      ? clamp((sep / 2 + HALF_BODY) / (Math.tan((BASE_FOV * Math.PI) / 360) * camera.aspect * 0.92), NEAR_DEPTH, LEVEL_DEPTH)
      : lerp(NEAR_DEPTH, FAR_DEPTH, smoothstep(clamp01((sep - 3) / 11)));
    depth = snap ? back : damp(depth, back, 4, dt);
    // Both in the air take the camera with them; with one up, the framing below holds both.
    const low = Math.min(ay, by);
    // From the side neither's jump counts for more.
    const lift = low + (level ? (LONE_RISE / 2) * (Math.max(ay, by) - low) : LONE_RISE * (ay - low));
    if (snap) {
      height = lift;
      climb = 0;
    } else rise(lift, dt);

    const off = level ? Math.PI / 2 : viewAngle(sep, depth);
    bend = snap ? off : bend + clamp((off - bend) * (1 - Math.exp(-14 * dt)), -BEND_RATE * dt, BEND_RATE * dt);
    const view = yaw + bend;
    const fx = Math.sin(view);
    const fz = Math.cos(view);
    // Each fighter along the view and to its right. Right of (fx, fz) is (-fz, fx).
    const aAlong = ax * fx + az * fz;
    const bAlong = bx * fx + bz * fz;
    const aSide = az * fx - ax * fz;
    const bSide = bz * fx - bx * fz;
    // `depth` is measured to whichever fighter is nearer the camera.
    const along = Math.min(aAlong, bAlong) - depth;
    const aDeep = aAlong - along;
    const bDeep = bAlong - along;
    // Sideways position at which the two sit the same distance either side of the middle.
    const side = (aSide / aDeep + bSide / bDeep) / (1 / aDeep + 1 / bDeep);
    position.set(fx * along - fz * side, 1.95 + height, fz * along + fx * side);
    const radius = Math.hypot(position.x, position.z);
    if (radius > MAX_RADIUS) {
      position.x *= MAX_RADIUS / radius;
      position.z *= MAX_RADIUS / radius;
    }
    focus.set((ax + bx) / 2, 0, (az + bz) / 2);

    let { half, pitch } = fit(fx, fz, 0);
    const found = Math.min(traces[0].age, traces[1].age) / FIND_TIME;
    if (found < 1) {
      // The one who slipped may stand far below: widen and tilt to them evenly, from what held them before.
      const share = smoothstep(found);
      const to = half;
      const down = pitch;
      ({ half, pitch } = fit(fx, fz, 1));
      half = lerp(half, to, share);
      pitch = lerp(pitch, down, share);
    }
    const fov = (half * 360) / Math.PI;
    target.set(position.x + fx * 10, position.y - Math.tan(pitch) * 10, position.z + fz * 10);

    if (shot) {
      apply(shotPosition, shotTarget, shotFov, shotRoll, dt);
      return;
    }
    if (releaseLeft > 0) {
      releaseLeft = Math.max(0, releaseLeft - dt);
      const t = smoothstep(1 - releaseLeft / releaseTime);
      position.lerpVectors(shotPosition, position, t);
      target.lerpVectors(shotTarget, target, t);
      apply(position, target, lerp(shotFov, fov, t), shotRoll * (1 - t), dt);
    } else apply(position, target, fov, 0, dt);
  }

  return {
    get yaw() {
      return level ? wrapAngle(yaw + Math.PI / 2) : yaw;
    },
    follow,
    setShot(next: CameraShot) {
      shot = true;
      releaseLeft = 0;
      shotPosition.copy(next.position);
      shotTarget.copy(next.target);
      shotFov = next.fov;
      shotRoll = next.roll;
      focus.set(next.target.x, 0, next.target.z);
      apply(shotPosition, shotTarget, shotFov, shotRoll, 0);
    },
    release(seconds: number) {
      if (!shot) return;
      shot = false;
      releaseTime = Math.max(0.001, seconds);
      releaseLeft = releaseTime;
    },
    shake(strength: number) {
      shakeStrength = shakeAge < SHAKE_TIME ? Math.max(shakeStrength, strength) : strength;
      shakeAge = 0;
      shakeSide = -shakeSide;
      if (strength >= PUSH_FROM) pushLeft = PUSH_TIME;
    },
  };
}
