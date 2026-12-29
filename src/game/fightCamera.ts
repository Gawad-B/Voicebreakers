/** Which view the fight shows: intro, ultimate window, cinematic, knockout, winner or following. */
import type { CameraRig, CameraShot } from '../core/contracts';
import { lerp, smoothstep } from '../core/math';
import type { FighterAction, MatchState, PlayerIndex } from '../core/types';
import { TAG_TICKS } from '../sim/constants';
import { other } from '../sim/state';
import { DROP_TICKS } from '../sim/tag';
import { ROSTER } from './roster';
import { frontShot, newShot, sideShot, type Framing, type Spot } from './shots';

export type View = 'follow' | 'introFoe' | 'introSelf' | 'introBack' | 'window' | 'cine' | 'koSide' | 'winner';

const INTRO_FOE_UNTIL = 30;
const INTRO_SELF_UNTIL = 60;
const RELEASE: Readonly<Record<View, number>> = {
  follow: 0, introFoe: 0.5, introSelf: 0.5, introBack: 0.5, window: 0.35, cine: 0.5, koSide: 0.001, winner: 0.001,
};

/** Whoever is in one of these is not standing for a picture. */
const STRUCK: readonly FighterAction[] = ['hit', 'guardHit', 'stagger', 'launched', 'splat', 'down', 'getup'];

const spot = (): Spot => ({ x: 0, y: 0, z: 0 });

/**
 * Over the first of these ticks of a drop the view takes on this share of the height, and over the second, where somebody
 * stays up for longer than a drop lasts, the rest of it: at once it would tilt and widen with a jerk.
 */
const DROP_EASE = 10;
const DROP_REST = 30;
const DROP_SHARE = 0.6;

function shareSeen(since: number): number {
  if (since < DROP_TICKS) return DROP_SHARE * smoothstep(since / DROP_EASE);
  return lerp(DROP_SHARE, 1, smoothstep((since - DROP_TICKS) / DROP_REST));
}

/** All that the following view reads of a match. */
const stand = () => ({ phase: 'fight' as MatchState['phase'], fighters: [
  { x: 0, y: 0, z: 0, action: 'idle' as FighterAction }, { x: 0, y: 0, z: 0, action: 'idle' as FighterAction },
] });

/** The end of a round, until both are at rest. The winner is shown once they stand, and may have been thrown a moment ago too. */
function endView(s: MatchState, winner: PlayerIndex, koLeft: number): View {
  const { action } = s.fighters[winner];
  if (s.fighters[0].hp > 0 && s.fighters[1].hp > 0) return action === 'idle' ? 'winner' : 'follow';
  return koLeft > 0 || STRUCK.includes(action) ? 'koSide' : 'winner';
}

export function viewOf(s: MatchState, koLeft: number): View {
  switch (s.phase) {
    case 'ultCinematic': return 'cine';
    case 'ultWindow': return 'window';
    // Two out at once end nothing, so whatever has an end has a winner.
    case 'ko': return endView(s, s.winner!, koLeft);
    case 'roundEnd':
    case 'matchEnd': return 'winner';
    case 'intro':
      return s.phaseTick < INTRO_FOE_UNTIL ? 'introFoe' : s.phaseTick < INTRO_SELF_UNTIL ? 'introSelf' : 'introBack';
    default: return 'follow';
  }
}

export function createFightCamera() {
  const shot: CameraShot = newShot();
  const at: [Spot, Spot] = [spot(), spot()];
  const framing: Framing = { angle: 0, distance: 3, eye: 1.4, look: 1.1, fov: 40 };
  let view: View = 'follow';
  /** Two people: no view from behind either, and the window shows its owner clear of their panel. */
  let level = false;
  const eased = [stand(), stand()] as const;
  /** Whether each has come on and not been down since, and their wait when last looked at: one that grows is a new switch. */
  const dropping: [boolean, boolean] = [false, false];
  const waited: [number, number] = [0, 0];

  /** The match as the view is to see it: itself, but for whoever is dropping in. */
  function seen(s: MatchState, out: ReturnType<typeof stand>): MatchState {
    out.phase = s.phase;
    for (let k = 0; k < 2; k++) {
      const i = k as PlayerIndex;
      const from = s.fighters[i];
      const to = out.fighters[i]!;
      to.x = from.x;
      to.y = dropping[i] ? from.y * shareSeen(TAG_TICKS - from.tagWait) : from.y;
      to.z = from.z;
      to.action = from.action;
    }
    return out as unknown as MatchState;
  }

  function frameOn(who: PlayerIndex, facing: number, angle: number, distance: number, eye: number, look: number, fov: number): void {
    framing.angle = angle;
    framing.distance = distance;
    framing.eye = eye;
    framing.look = look;
    framing.fov = fov;
    frontShot(shot, at[who], facing, framing, at[other(who)]);
  }

  /** Slides the shot sideways, so that who it looks at stands in the half that this one's panel leaves free. */
  function aside(owner: PlayerIndex): void {
    const dx = shot.target.x - shot.position.x;
    const dz = shot.target.z - shot.position.z;
    const length = Math.hypot(dx, dz) || 1;
    // A quarter of a 16:9 picture's width at the fighter's distance: to the camera's left for the left panel.
    const far = Math.hypot(dx, shot.target.y - shot.position.y, dz);
    const step = (owner === 0 ? -0.5 : 0.5) * far * Math.tan((shot.fov * Math.PI) / 360) * (16 / 9);
    const x = (-dz / length) * step;
    const z = (dx / length) * step;
    shot.position.x += x;
    shot.position.z += z;
    shot.target.x += x;
    shot.target.z += z;
  }

  return {
    shot,
    /** `direct` fills `shot` during a cinematic. */
    update(rig: CameraRig, prev: MatchState, now: MatchState, alpha: number, dt: number, koLeft: number, direct: (shot: CameraShot) => void): void {
      let next = viewOf(now, koLeft);
      // Over one shoulder is the one player's view.
      if (level && next === 'introBack') next = 'follow';
      if (next === 'follow' && view !== 'follow') rig.release(RELEASE[view]);
      view = next;
      for (let k = 0; k < 2; k++) {
        const i = k as PlayerIndex;
        const a = prev.fighters[i];
        const b = now.fighters[i];
        at[i].x = lerp(a.x, b.x, alpha);
        at[i].y = lerp(a.y, b.y, alpha);
        at[i].z = lerp(a.z, b.z, alpha);
        if (b.tagWait > waited[i]) dropping[i] = true;
        if (b.y <= 0) dropping[i] = false;
        waited[i] = b.tagWait;
      }
      if (view !== 'follow') {
        const [me] = now.fighters;
        switch (view) {
          case 'introFoe':
          case 'introSelf': {
            const who: PlayerIndex = view === 'introFoe' ? 1 : 0;
            const f = now.fighters[who];
            const eye = ROSTER[f.id].eye;
            const push = (now.phaseTick % INTRO_FOE_UNTIL) / INTRO_FOE_UNTIL;
            frameOn(who, f.facing, 0.4, 2.5 - push * 0.3, eye - 0.1, eye - 0.25, 38);
            break;
          }
          case 'introBack':
            // Behind the player: the front shot turned right round.
            frameOn(0, me.facing, Math.PI - 0.35, 3.4, 2, 1.25, 48);
            break;
          case 'window': {
            const owner = now.ult?.owner ?? 0;
            const f = now.fighters[owner];
            // Of two people each has their own half, so one's picture mirrors the other's: slid aside with the same angle, the
            // nearer opponent would come before Player 1.
            frameOn(owner, f.facing, level && owner === 0 ? -0.6 : 0.6, 3.1, ROSTER[f.id].eye - 0.15, 1.1, 40);
            if (level) aside(owner);
            break;
          }
          case 'koSide':
            sideShot(shot, at[other(now.winner!)], at[now.winner!]);
            break;
          case 'winner':
            frameOn(now.winner!, now.fighters[now.winner!].facing, 0.35, 3.3, 1.15, 1.05, 42);
            break;
          case 'cine':
            direct(shot);
            break;
        }
        rig.setShot(shot);
      }
      // Always called, so shakes keep moving and the follow view is ready.
      const behind = level ? null : 0;
      if (dropping[0] || dropping[1]) rig.follow(seen(prev, eased[0]), seen(now, eased[1]), alpha, dt, behind);
      else rig.follow(prev, now, alpha, dt, behind);
    },
    /** For a new match. `equals`: two people play. */
    reset(equals = false): void {
      level = equals;
      view = 'follow';
      dropping[0] = dropping[1] = false;
      waited[0] = waited[1] = 0;
    },
  };
}
