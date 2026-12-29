import { Bone, Object3D, PerspectiveCamera, Vector3, type Group, type SkinnedMesh } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Graphics, ScreenId } from '../../src/core/contracts';
import type { FighterModel } from '../../src/core/contracts';
import type { FighterId } from '../../src/core/types';
import { APART, createBackdrop, PLACES, REST } from '../../src/game/backdrop';
import type { Actor } from '../../src/game/cast';
import { quillProps } from '../../src/game/props/quill';
import type { PlaceId } from '../../src/core/contracts';
import { fakeCast } from './fakeCast';

const actor = (): Actor => ({
  model: { root: { visible: true }, updateSprings: () => {}, setGlow: () => {}, setWeaponVisible: () => {} },
  animator: { update: () => {}, setCinematicPose: () => {} },
  before: {}, state: {},
} as unknown as Actor);

function setUp(aspect = 16 / 9, arena?: () => PlaceId) {
  const actors = { tamsin: actor(), juno: actor() } satisfies Partial<Record<FighterId, Actor>>;
  const camera = new PerspectiveCamera(50, aspect, 0.1, 200);
  const backdrop = createBackdrop(fakeCast(actors), camera, arena);
  const run = (row: keyof Graphics | null, seconds: number): void => {
    for (let k = 0; k < seconds * 60; k++) backdrop.frame('settings', 1 / 60, 'tamsin', 'tamsin', false, row);
  };
  return { camera, run, actors };
}

const ROWS = Object.keys(PLACES) as (keyof Graphics)[];

/** Where a point of the court shows: -1 at the left edge, 1 at the right. */
function across(camera: PerspectiveCamera, x: number, y: number, z: number): number {
  camera.updateMatrixWorld();
  return new Vector3(x, y, z).project(camera).x;
}

describe('the picture beside the settings', () => {
  it('has a place for every row whose work is hard to see on the pair', () => {
    expect(ROWS.sort()).toEqual(['caustics', 'glow', 'materials', 'occlusion', 'reflections', 'scattering', 'shadows', 'smoothing']);
  });

  it('puts what it looks at in the middle of the part the panel leaves free, on any window', () => {
    for (const aspect of [21 / 9, 16 / 9, 16 / 10, 4 / 3]) {
      for (const row of ROWS) {
        const { camera, run } = setUp(aspect);
        run(row, 0.1);
        const share = Math.min(480 / 1280, 480 / (720 * aspect));
        const [x, y, z] = PLACES[row]!.at;
        expect(across(camera, x, y, z), `${row} at ${aspect}`).toBeCloseTo(share, 5);
      }
    }
  });

  it('shows the pair where the arena behind has no puddle and no lamp of the tower', () => {
    const at = (row: keyof Graphics | null, arena: PlaceId): number[] => {
      const { camera, run } = setUp(16 / 9, () => arena);
      run(row, 0.1);
      return camera.position.toArray();
    };
    for (const row of ['reflections', 'caustics', 'glow'] as const) {
      expect(at(row, 'harbour'), row).toEqual(at(null, 'harbour'));
      expect(at(row, 'tower'), row).not.toEqual(at(null, 'tower'));
    }
    // The others look at the two themselves, who stand in every arena.
    expect(at('shadows', 'harbour')).toEqual(at('shadows', 'tower'));
  });

  it('goes there softly, all but arrived within half a second', () => {
    const { camera, run } = setUp();
    run(null, 1);
    const from = camera.position.clone();
    const there = setUp();
    there.run('shadows', 0.1);
    const to = there.camera.position;
    run('shadows', 1 / 60);
    expect(camera.position.distanceTo(from)).toBeLessThan(from.distanceTo(to) * 0.2);
    run('shadows', 0.5);
    expect(camera.position.distanceTo(to)).toBeLessThan(from.distanceTo(to) * 0.02);
    run(null, 1);
    expect(camera.position.distanceTo(from)).toBeLessThan(0.01);
  });

  it('never passes through a body, the wall or the floor, on the way from any place to any other', () => {
    const all: (keyof Graphics | null)[] = [null, ...ROWS];
    for (const aspect of [21 / 9, 16 / 9, 4 / 3]) {
      for (const first of all) {
        for (const second of all) {
          const { camera, run } = setUp(aspect);
          run(first, 0.1);
          for (let k = 0; k < 40; k++) {
            run(second, 1 / 60);
            const { x, y, z } = camera.position;
            const way = `${first} to ${second} at ${aspect.toFixed(2)}: ${x.toFixed(2)} ${y.toFixed(2)} ${z.toFixed(2)}`;
            expect(Math.hypot(x, z), way).toBeLessThan(16);
            expect(y, way).toBeGreaterThan(0.5);
            if (y < 1.75) expect(Math.min(Math.hypot(x - APART, z), Math.hypot(x + APART, z)), way).toBeGreaterThan(0.5);
          }
        }
      }
    }
  });
});

describe('after a team fight', () => {
  it.each([['title', true], ['mode', true], ['select', true], ['results', false]] as const)('on the %s screen the fourth is given back: %s', (screen, given) => {
    const actors: Record<string, Actor> = { tamsin: actor(), juno: actor(), ibo: actor(), quill: actor() };
    const cast = fakeCast(actors);
    const want = vi.fn(async (_ids: readonly FighterId[]) => {});
    Object.assign(cast, { want });
    createBackdrop(cast, new PerspectiveCamera(50, 16 / 9, 0.1, 200)).frame(screen, 1 / 60, 'ibo', 'tamsin', false, null, 'quill');
    if (!given) return expect(want).not.toHaveBeenCalled();
    const kept = want.mock.calls[0]![0];
    expect(kept).toHaveLength(3);
    // The one looked at and the person's own stay.
    if (screen === 'select') expect(kept).toEqual(expect.arrayContaining(['ibo', 'quill']));
  });
});

describe('who the select screen shows', () => {
  /** A cast with Tamsin only, who records what is asked of it. */
  function alone() {
    const actors: Record<string, Actor> = { tamsin: actor() };
    const cast = fakeCast(actors);
    const want = vi.fn(async (_ids: readonly FighterId[]) => {});
    Object.assign(cast, { want });
    const backdrop = createBackdrop(cast, new PerspectiveCamera(50, 16 / 9, 0.1, 200));
    const look = (who: FighterId, seconds: number): void => {
      for (let t = 0; t < seconds - 1e-9; t += 1 / 60) backdrop.frame('select', 1 / 60, who, 'tamsin', false);
    };
    return { actors, want, look };
  }

  it('builds nobody while the highlight is passing', () => {
    const { want, look } = alone();
    look('juno', REST * 0.8);
    look('tamsin', 0.5);
    expect(want).not.toHaveBeenCalled();
  });

  it('asks once for one it rests on, and keeps the last one up meanwhile', () => {
    const { actors, want, look } = alone();
    look('tamsin', 0.1);
    look('juno', REST + 0.5);
    expect(want.mock.calls).toEqual([[['juno', 'tamsin']]]);
    expect(actors.tamsin!.model.root.visible).toBe(true);
  });

  it('never lets your own fighter go while you look through the others', () => {
    // Nobody but the backdrop minds who they are, so it can be tried with more than the game has so far.
    const [mine, ...others] = ['mine', 'b', 'c', 'd', 'e'] as unknown as FighterId[];
    const actors: Record<string, Actor> = {};
    const cast = fakeCast(actors);
    const present = cast.present as Actor[];
    const asked: FighterId[][] = [];
    const want = async (ids: readonly FighterId[]): Promise<void> => {
      asked.push([...ids]);
      for (const id of Object.keys(actors)) if (!ids.includes(id as FighterId)) delete actors[id];
      for (const id of ids) actors[id] ??= Object.assign(actor(), { id, props: null });
      present.splice(0, present.length, ...present.filter((a) => ids.includes(a.id)), ...ids.filter((id) => !present.some((a) => a.id === id)).map((id) => actors[id]!));
    };
    Object.assign(cast, { want });
    const backdrop = createBackdrop(cast, new PerspectiveCamera(50, 16 / 9, 0.1, 200));
    const look = (who: FighterId): void => {
      for (let t = 0; t < REST + 0.1; t += 1 / 60) backdrop.frame('select', 1 / 60, who, mine!, false, null, mine);
    };
    look(mine!);
    for (const other of [...others, ...others]) {
      look(other);
      expect(present.map((a) => a.id), other).toContain(mine);
      expect(asked.at(-1)!.length, other).toBeLessThanOrEqual(3);
      // The one looked at comes first, your own next.
      expect(asked.at(-1)!.slice(0, 2), other).toEqual([other, mine]);
    }
  });
});

describe("Quill's kites on the select screen", () => {
  /** Quill with real props on a stand-in body: the hands and head about where the standing pose has them. */
  function quill() {
    const root = new Object3D();
    const bone = (x: number, y: number, z: number): Bone => {
      const b = new Bone();
      b.position.set(x, y, z);
      root.add(b);
      return b;
    };
    const model = Object.assign(actor().model, { root, bones: { handL: bone(0.39, 0.87, 0), handR: bone(-0.27, 1.11, 0.36), head: bone(0, 1.5, 0) } });
    const props = quillProps(model as unknown as FighterModel);
    return { props, actor: Object.assign(actor(), { model, props }) };
  }

  function setUpQuill(aspect = 16 / 9) {
    const { props, actor: q } = quill();
    const actors: Record<string, Actor> = { quill: q, tamsin: actor(), juno: actor() };
    const camera = new PerspectiveCamera(50, aspect, 0.1, 200);
    const backdrop = createBackdrop(fakeCast(actors), camera);
    const run = (screen: ScreenId, who: FighterId, seconds = 0.5): void => {
      for (let k = 0; k < seconds * 60; k++) backdrop.frame(screen, 1 / 60, who, 'tamsin', false);
    };
    const root = props.objects[0] as Group;
    /** The bones of the two kites themselves. */
    const bones = (root.children.find((c) => 'skeleton' in c) as SkinnedMesh).skeleton.bones;
    return { camera, run, root, props, kites: [bones[0]!, bones[1]!] };
  }

  it('hover beside them while they stand there alone, above the floor', () => {
    const { run, root, kites } = setUpQuill();
    run('select', 'quill');
    expect(root.visible).toBe(true);
    for (const kite of kites) {
      expect(kite.scale.x).toBeGreaterThan(0.9);
      expect(kite.position.y).toBeGreaterThan(1.2);
    }
    expect(kites[0]!.position.x).toBeGreaterThan(0.4);
    expect(kites[1]!.position.x).toBeLessThan(-0.4);
    const before = kites[0]!.position.y;
    run('select', 'quill', 1);
    expect(kites[0]!.position.y).not.toBeCloseTo(before, 3);
  });

  it('stay clear of the plates at the sides and under the banner on any window', () => {
    for (const aspect of [21 / 9, 16 / 9, 16 / 10, 4 / 3]) {
      const { camera, run, kites } = setUpQuill(aspect);
      // The interface is 1280 by 720, scaled to fit: the plates reach 426 in from either side.
      const free = 1 - (2 * 426) / (1280 * Math.max(1, aspect / (16 / 9)));
      for (let k = 0; k < 20; k++) {
        run('select', 'quill', 0.4);
        camera.updateMatrixWorld();
        for (const kite of kites) {
          for (const [x, y] of [[-0.19, 0.07], [0.19, 0.07], [0, 0.25]] as const) {
            const at = new Vector3(x, y, 0).applyQuaternion(kite.quaternion).multiplyScalar(kite.scale.x).add(kite.position).project(camera);
            expect(Math.abs(at.x), `corner at ${aspect.toFixed(2)}`).toBeLessThan(free);
            expect(at.y, `top at ${aspect.toFixed(2)}`).toBeLessThan(0.75);
          }
        }
      }
    }
  });

  it('are freed with the rest of what is Quill\'s', () => {
    const { run, root, props } = setUpQuill();
    run('select', 'quill');
    let freed = 0;
    let meshes = 0;
    root.traverse((o) => {
      if (!('geometry' in o)) return;
      meshes++;
      (o as SkinnedMesh).geometry.addEventListener('dispose', () => freed++);
    });
    props.dispose();
    expect(meshes).toBeGreaterThan(0);
    expect(freed).toBeGreaterThanOrEqual(meshes);
  });

  it('are gone with anyone else, in every other scene and behind the loading screen', () => {
    for (const [screen, who] of [['select', 'tamsin'], ['title', 'quill'], ['settings', 'quill'], ['results', 'quill'], ['loading', 'quill']] as const) {
      const { run, root } = setUpQuill();
      run('select', 'quill');
      run(screen, who, 0.3);
      expect(root.visible, `${screen} ${who}`).toBe(false);
    }
  });
});
