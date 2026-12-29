/** The fighters' models, shared by the fight, the cinematics and the menus. At most three exist at once, four in a team fight. */
import type { Object3D, Scene } from 'three';
import { createAnimator, fighterSteps } from '../characters';
import { isStyled } from '../characters/animator';
import type { MotionLibrary } from '../characters/motion';
import type { Animator, FighterModel } from '../core/contracts';
import type { FighterAction, FighterId, FighterState } from '../core/types';
import { createMatch } from '../sim/match';
import { breathe } from './breathe';
import type { Scenery } from './director/types';
import { ROSTER } from './roster';
import type { Props } from './roster/types';

export const MOST = 3;

export interface Actor {
  id: FighterId;
  model: FighterModel;
  animator: Animator;
  /** A stand-in state for showing the fighter outside the sim. */
  before: FighterState;
  state: FighterState;
  props: Props | null;
  scenery: Scenery | null;
}

export interface Cast {
  /** Someone who is there. Whoever has just been built is hidden: who wants them seen shows them. */
  get(id: FighterId): Actor;
  has(id: FighterId): boolean;
  /** Everybody who is there. The same list all along. */
  readonly present: readonly Actor[];
  /**
   * These are to be there, `most` at most. Everybody else is let go at once; whoever is missing is built over the next
   * frames, one after the other. Settles when nobody asked for is missing, which a later call may have changed meanwhile.
   */
  want(ids: readonly FighterId[], most?: number): Promise<void>;
  /**
   * Told who is about to come into the scene, so that all of theirs can be got ready to be drawn. They come in when that is
   * done. It may stop as soon as they are no longer `wanted`: a fight may have begun without them.
   */
  onBuilt(cb: (actor: Actor, wanted: () => boolean) => Promise<void> | void): void;
}

/** Everything of theirs that is in the scene. */
export const thingsOf = ({ model, props, scenery }: Actor): Object3D[] =>
  [model.root, model.afterimages, ...(props?.objects ?? []), ...(scenery ? [scenery.root] : [])];

export function createCast(lib: MotionLibrary, scene: Scene): Cast {
  const present: Actor[] = [];
  let wanted: readonly FighterId[] = [];
  let filling: Promise<void> | null = null;
  let tell: (actor: Actor, wanted: () => boolean) => Promise<void> | void = () => {};

  const has = (id: FighterId): boolean => {
    for (let k = 0; k < present.length; k++) if (present[k]!.id === id) return true;
    return false;
  };

  function make(id: FighterId, model: FighterModel): Actor {
    const animator = createAnimator(model, lib);
    const sample = createMatch({ fighters: [id, id], controllers: ['human', 'human'], roundsToWin: 1, roundSeconds: 1, seed: 1 }).fighters[0];
    const props = ROSTER[id].props?.(model) ?? null;
    // Unseen until somebody poses and shows it: nothing does while the loading screen is up.
    model.root.visible = false;
    props?.reset();
    const scenery = ROSTER[id].scenery?.() ?? null;
    if (scenery) {
      scenery.root.visible = false;
      // It is painted light and shade: it throws none.
      scenery.root.traverse((o) => {
        o.castShadow = false;
      });
    }
    return { id, model, animator, before: { ...sample }, state: { ...sample }, props, scenery };
  }

  function letGo({ model, props, scenery }: Actor): void {
    props?.dispose();
    scenery?.root.removeFromParent();
    scenery?.dispose();
    model.dispose();
  }

  function drop(at: number): void {
    const [actor] = present.splice(at, 1);
    letGo(actor!);
    // Nobody may go on holding on to them.
    for (const { animator } of present) if (isStyled(animator)) animator.hold(null);
  }

  /** One at a time, with a frame between the pieces of each. */
  async function fill(): Promise<void> {
    for (let id = wanted.find((w) => !has(w)); id !== undefined; id = wanted.find((w) => !has(w))) {
      const steps = fighterSteps(id, lib);
      let step = steps.next();
      while (!step.done && wanted.includes(id)) {
        await breathe();
        // No longer asked for since the last piece: a fight may have begun, and has no room for another.
        if (wanted.includes(id)) step = steps.next();
      }
      if (!step.done) continue;
      await breathe();
      if (!wanted.includes(id)) {
        step.value.dispose();
        continue;
      }
      const actor = make(id, step.value);
      try {
        await tell(actor, () => wanted.includes(actor.id));
      } catch (error) {
        letGo(actor);
        throw error;
      }
      if (!wanted.includes(id)) {
        letGo(actor);
        continue;
      }
      scene.add(...thingsOf(actor));
      present.push(actor);
    }
  }

  return {
    present,
    has,
    onBuilt(cb) {
      tell = cb;
    },
    get(id) {
      for (let k = 0; k < present.length; k++) if (present[k]!.id === id) return present[k]!;
      throw new Error(`${id} has not been built`);
    },
    want(ids, most = MOST) {
      wanted = [...new Set(ids)].slice(0, most);
      for (let k = present.length - 1; k >= 0; k--) if (!wanted.includes(present[k]!.id)) drop(k);
      if (wanted.every(has)) return Promise.resolve();
      filling ??= fill().finally(() => {
        filling = null;
      });
      return filling;
    },
  };
}

/** Poses an actor from a stand-in state: `tick` ticks into `action` at this place. */
export function pretend(actor: Actor, action: FighterAction, tick: number, x: number, y: number, z: number, facing: number, dt: number): void {
  const { before, state } = actor;
  state.action = before.action = action;
  state.x = before.x = x;
  state.y = before.y = y;
  state.z = before.z = z;
  state.facing = before.facing = facing;
  state.actionTick = tick;
  before.actionTick = tick - 1;
  actor.animator.setCinematicPose(null, 0);
  actor.animator.update(before, state, 1, dt);
}

/** Leaves nothing of a fight, or of the menus, on any of the models. */
export function resetActors(cast: Cast): void {
  for (let k = 0; k < cast.present.length; k++) {
    const { model, animator, props, scenery } = cast.present[k]!;
    animator.setCinematicPose(null, 0);
    model.setGlow(0);
    model.setWeaponVisible(true);
    model.root.visible = true;
    props?.reset();
    if (scenery) {
      scenery.root.visible = false;
      scenery.reset();
    }
  }
}
