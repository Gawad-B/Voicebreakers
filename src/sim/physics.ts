import { angleDelta, wrapAngle } from '../core/math';
import { enter, isAloft, isFallen, knockDown } from './actions';
import {
  ARENA_RADIUS, BOUNCE_SPEED, DT, FIGHTER_RADIUS, GRAVITY, SPLAT_HEIGHT, SPLAT_SPEED, TOUCH_DISTANCE, TURN_PER_TICK,
} from './constants';
import type { PlayerIndex } from '../core/types';
import { standsStill } from './control';
import type { SimFighter, SimMatch } from './state';

const LIMIT = ARENA_RADIUS - FIGHTER_RADIUS;

export function distance(a: { x: number; z: number }, b: { x: number; z: number }): number {
  return Math.hypot(b.x - a.x, b.z - a.z);
}

export function yawTo(a: { x: number; z: number }, b: { x: number; z: number }): number {
  return Math.atan2(b.x - a.x, b.z - a.z);
}

export function turnToward(f: SimFighter, yaw: number): void {
  const d = angleDelta(f.facing, yaw);
  f.facing = wrapAngle(f.facing + Math.max(-TURN_PER_TICK, Math.min(TURN_PER_TICK, d)));
}

/** Moves a fighter along its facing toward the target, stopping at touching distance. */
export function lungeStep(f: SimFighter, target: { x: number; z: number }, step: number): void {
  const s = Math.min(step, Math.max(0, distance(f, target) - TOUCH_DISTANCE));
  f.x += Math.sin(f.facing) * s;
  f.z += Math.cos(f.facing) * s;
}

/** Sticks a fighter thrown hard enough into the wall to it. */
function meetWall(s: SimMatch, i: PlayerIndex): boolean {
  const f = s.fighters[i];
  if (f.action !== 'launched' || !f.splatArmed || f.splatted) return false;
  const r = Math.hypot(f.x, f.z);
  if (r < LIMIT - 1e-6 || (f.vx * f.x + f.vz * f.z) / r <= SPLAT_SPEED) return false;
  if (f.y < SPLAT_HEIGHT && f.vy > 0) return false;
  clampToArena(f);
  enter(f, 'splat');
  f.splatted = true;
  f.vx = f.vy = f.vz = 0;
  f.facing = Math.atan2(-f.x, -f.z);
  const out = ARENA_RADIUS / LIMIT;
  s.events.push({ type: 'splat', who: i, x: f.x * out, y: f.y + 1.1, z: f.z * out });
  return true;
}

export function integrate(s: SimMatch, i: PlayerIndex): void {
  const f = s.fighters[i];
  if (standsStill(f)) {
    f.caught--;
    // The way up after someone waits as well: it is counted down right after this.
    if (f.chaseLeft > 0) f.chaseLeft++;
    return;
  }
  f.x += f.vx * DT;
  f.z += f.vz * DT;
  if (f.pushTicks > 0) {
    f.pushTicks--;
    f.x += f.pushX * DT;
    f.z += f.pushZ * DT;
  }
  if (f.action === 'splat' || meetWall(s, i)) return;
  // A fighter let go by the wall at floor height still has to land.
  if (f.y <= 0 && f.vy <= 0 && f.action !== 'launched') return;
  // Under a kite or on a beam the fighter's own rule sets the fall, and a dash up there stays level.
  if (f.action !== 'glide' && f.action !== 'hover' && f.action !== 'dash') f.vy -= GRAVITY * DT;
  f.y += f.vy * DT;
  if (f.y > 0) {
    if (f.action === 'jump' && f.vy < 0) enter(f, 'fall');
    return;
  }
  const landing = isAloft(f) || f.action === 'attack' || f.action === 'dash';
  f.y = 0;
  f.vy = 0;
  f.chaseLeft = 0;
  if (f.action === 'launched' && f.bouncing) {
    f.bouncing = false;
    f.vy = BOUNCE_SPEED;
    s.events.push({ type: 'bounce', who: i });
    return;
  }
  const hard = f.action === 'launched';
  if (hard) {
    f.vx = f.vz = 0;
    knockDown(f);
  } else if (landing) {
    enter(f, 'land');
  }
  s.events.push({ type: 'land', who: i, hard });
}

function clampToArena(f: SimFighter): void {
  const r = Math.hypot(f.x, f.z);
  if (r > LIMIT) {
    f.x *= LIMIT / r;
    f.z *= LIMIT / r;
  }
}

/** Rounds of pushing: at the wall each leaves about a thousandth of the overlap to the next. */
const PART_STEPS = 4;

/** On the way into a hold, which says itself where both end up. */
const drawnIn = (f: SimFighter): boolean => f.action === 'held' && f.pushTicks > 0;

/** So far a tick someone comes out of a body that gives no way: they are seen to slide off it, not to jump. */
const SLIDE_STEP = 0.2;

/** Moves `f` out of someone who has lost a round and stays where they are: straight off them, or round to where the wall leaves room. */
function moveOff(f: SimFighter, fallen: SimFighter): void {
  let x = f.x - fallen.x;
  let z = f.z - fallen.z;
  const d = Math.hypot(x, z);
  if (d >= TOUCH_DISTANCE) return;
  const r = Math.hypot(fallen.x, fallen.z);
  if (d < 1e-6) {
    // Both on one spot: toward the middle of the court.
    x = r < 1e-6 ? 0 : -fallen.x / r;
    z = r < 1e-6 ? 1 : -fallen.z / r;
  } else {
    x /= d;
    z /= d;
  }
  const off = TOUCH_DISTANCE + 1e-6;
  // How directly outward that far from the fallen is still inside: the cosine of the angle to the way out.
  const most = r < 1e-6 ? 1 : (LIMIT * LIMIT - r * r - off * off) / (2 * r * off);
  if ((x * fallen.x + z * fallen.z) / (r || 1) > most) {
    const ux = fallen.x / r;
    const uz = fallen.z / r;
    const side = (x * uz - z * ux < 0 ? -1 : 1) * Math.sqrt(1 - most * most);
    x = ux * most + uz * side;
    z = uz * most - ux * side;
  }
  const toX = fallen.x + x * off - f.x;
  const toZ = fallen.z + z * off - f.z;
  const way = Math.hypot(toX, toZ);
  // What their own speed has carried them in comes off with it, or a dash would sink into the body.
  const against = Math.max(0, -(f.vx * toX + f.vz * toZ) / way) * DT;
  const share = Math.min(1, (SLIDE_STEP + against) / way);
  f.x += toX * share;
  f.z += toZ * share;
  clampToArena(f);
}

/** Keeps the two bodies apart and inside the wall, moving them only along the line between them. */
export function separate(a: SimFighter, b: SimFighter): void {
  clampToArena(a);
  clampToArena(b);
  // A roll goes through the other, and so does one whose own rule says so.
  if (a.action === 'roll' || b.action === 'roll' || a.passing > 0 || b.passing > 0) return;
  if (drawnIn(a) || drawnIn(b)) return;
  if (isFallen(a) !== isFallen(b)) return isFallen(a) ? moveOff(b, a) : moveOff(a, b);
  for (let k = 0; k < PART_STEPS; k++) {
    let dx = b.x - a.x;
    let dz = b.z - a.z;
    let d = Math.hypot(dx, dz);
    if (d >= TOUCH_DISTANCE) return;
    const overlap = TOUCH_DISTANCE + 1e-6 - d;
    if (d < 1e-6) {
      // Both on one spot: the line to the centre, or any line if that is where they are.
      const r = Math.hypot(a.x, a.z);
      dx = r < 1e-6 ? 0 : a.x;
      dz = r < 1e-6 ? 1 : a.z;
      d = r < 1e-6 ? 1 : r;
    }
    // Both give way by half. What the wall refuses is left to the one with room, nearer the centre.
    const share = k === 0 ? 0.5 : Math.hypot(a.x, a.z) < Math.hypot(b.x, b.z) ? 1 : 0;
    a.x -= (dx / d) * overlap * share;
    a.z -= (dz / d) * overlap * share;
    b.x += (dx / d) * overlap * (1 - share);
    b.z += (dz / d) * overlap * (1 - share);
    clampToArena(a);
    clampToArena(b);
  }
}
