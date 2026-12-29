/** From the loading screen into the fight, with the real cast: who is seen, and when. */
import { Bone, Group, Object3D, PerspectiveCamera, Scene } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MotionLibrary } from '../../src/characters/motion';
import type { FighterState } from '../../src/core/types';
import { createBackdrop } from '../../src/game/backdrop';
import { createCast } from '../../src/game/cast';
import { createFight, type FightDeps } from '../../src/game/fight';

const DT = 1 / 60;
/** What each was last posed as. */
const posed = vi.hoisted(() => new Map<unknown, string>());

vi.mock('../../src/characters', async (original) => ({
  ...await original<typeof import('../../src/characters')>(),
  *fighterSteps(id: string) {
    yield;
    return {
      id, root: new Group(), afterimages: new Group(), weaponTip: new Object3D(), weaponBase: new Object3D(),
      bones: { spine3: new Bone(), footL: new Bone(), footR: new Bone(), hips: new Bone() },
      setGlow: () => {}, setWeaponVisible: () => {}, updateSprings: () => {}, leaveAfterimage: () => {}, dispose: () => {},
    };
  },
  createAnimator: (model: { id: string }) => ({
    setCinematicPose: () => {},
    update: (_before: FighterState, state: FighterState) => { posed.set(model.id, state.action); },
  }),
}));

beforeEach(() => {
  posed.clear();
  vi.stubGlobal('window', { setTimeout: (cb: () => void) => setTimeout(cb, 0), clearTimeout });
  vi.stubGlobal('requestAnimationFrame', (cb: () => void) => setTimeout(cb, 0));
});

describe('one who is built while the loading screen is on', () => {
  it('is not seen until the fight starts, and is posed in its first picture', async () => {
    const camera = new PerspectiveCamera(50, 16 / 9, 0.2, 900);
    const scene = new Scene();
    const cast = createCast({} as MotionLibrary, scene);
    const backdrop = createBackdrop(cast, camera);
    const fight = createFight({
      stage: { camera, stats: {} }, arena: { setMood: () => {}, wetness: () => 0, ripple: () => {} }, cast,
      fx: { burst: () => {}, trail: () => {}, update: () => {}, clear: () => {}, setAmount: () => {} },
      sound: { play: () => {}, stopEffects: () => {} }, ui: { updateHud: () => {}, onEvents: () => {} },
      recognizer: {}, input: { read: () => {}, holdBack: () => {} }, onResults: () => {},
    } as unknown as FightDeps);
    /** Everything of this fighter's that is in the scene and would be drawn. */
    const seen = (id: 'tamsin' | 'juno'): boolean[] => {
      const { model, props } = cast.get(id);
      return [model.root, ...(props?.objects ?? [])].map((o) => scene.children.includes(o) && o.visible);
    };

    // Juno has been picked; Tamsin is missing when Fight is pressed.
    await cast.want(['juno']);
    backdrop.frame('select', DT, 'juno', 'juno', false);
    expect(seen('juno')).toEqual([true]);
    const ready = cast.want(['juno', 'tamsin']);
    backdrop.frame('loading', DT, 'juno', 'juno', false);
    await ready;
    expect(seen('tamsin')).toEqual([false, false]);
    for (let k = 0; k < 5; k++) backdrop.frame('loading', DT, 'juno', 'juno', false);
    expect(seen('tamsin')).toEqual([false, false]);
    expect(posed.get('tamsin')).toBeUndefined();

    fight.start({ player: 'juno', cpu: 'tamsin', difficulty: 'normal' });
    fight.frame(0, DT, DT);
    expect([seen('juno'), seen('tamsin')]).toEqual([[true], [true, false]]);
    expect([posed.get('juno'), posed.get('tamsin')]).toEqual(['intro', 'intro']);
  });
});
