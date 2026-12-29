/**
 * What a team fight adds to the picture: whoever waits is not drawn, and whoever leaves leaps up and back out of it. That
 * one is only a picture, posed from a stand-in state, so nothing of the rules can see or touch them.
 */
import type { FighterId, GameEvent, MatchState, PlayerIndex } from '../core/types';
import { pretend, type Actor, type Cast } from './cast';

export const LEAVE_TICKS = 20;
/** Metres up and back the leap has gone by its end: out of the picture. */
const UP = 5;
const BACK = 4;
/** The see-through copy left where they stood fades in this long, before the leap is over. */
const GHOST_SECONDS = 0.25;

interface Leaver { actor: Actor | null; tick: number; x: number; z: number; facing: number }

export function createTeamStage(cast: Cast) {
  const leaver = (): Leaver => ({ actor: null, tick: 0, x: 0, z: 0, facing: 0 });
  const gone: [Leaver, Leaver] = [leaver(), leaver()];

  function done(one: Leaver): void {
    if (!one.actor) return;
    one.actor.model.leaveAfterimage(0);
    one.actor.model.root.visible = false;
    one.actor = null;
  }

  const onCourt = (s: MatchState, id: FighterId): boolean => s.fighters[0].id === id || s.fighters[1].id === id;

  return {
    /** Call for the event, before anyone is posed for this frame: the copy left behind is of the pose last shown. */
    leave(e: Extract<GameEvent, { type: 'tag' }>, s: MatchState): void {
      const one = gone[e.who];
      done(one);
      const actor = cast.get(e.from);
      actor.props?.reset();
      actor.model.setWeaponVisible(true);
      actor.model.setGlow(0);
      actor.model.leaveAfterimage(GHOST_SECONDS);
      one.actor = actor;
      one.tick = 0;
      one.x = e.x;
      one.z = e.z;
      // Both look at the same foe.
      one.facing = s.fighters[e.who].facing;
    },

    /** Once a drawn frame of a fight, after the fighters are posed. */
    update(s: MatchState, dt: number): void {
      if (s.fighters[0].partner === null) return;
      const cut = s.phase === 'intro' || s.phase === 'ultWindow' || s.phase === 'ultCinematic';
      for (let k = 0; k < 2; k++) {
        const one = gone[k as PlayerIndex];
        const { actor } = one;
        if (!actor) continue;
        one.tick += dt * 60;
        if (cut || one.tick >= LEAVE_TICKS || onCourt(s, actor.id)) {
          done(one);
          continue;
        }
        const t = one.tick / LEAVE_TICKS;
        const back = BACK * t;
        pretend(actor, 'jump', one.tick, one.x - Math.sin(one.facing) * back, UP * t * (2 - t), one.z - Math.cos(one.facing) * back, one.facing, dt);
        actor.model.updateSprings(dt);
      }
      for (let k = 0; k < cast.present.length; k++) {
        const actor = cast.present[k]!;
        actor.model.root.visible = onCourt(s, actor.id) || gone[0].actor === actor || gone[1].actor === actor;
      }
    },

    reset(): void {
      done(gone[0]);
      done(gone[1]);
    },
  };
}
