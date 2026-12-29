import { Group, Mesh, Object3D, Scene } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MotionLibrary } from '../../src/characters/motion';
import { createCast, thingsOf } from '../../src/game/cast';

const made = vi.hoisted(() => ({ log: [] as string[], pieces: [] as string[] }));

vi.mock('../../src/characters', () => ({
  *fighterSteps(id: string) {
    made.log.push(`begin ${id}`);
    yield;
    made.pieces.push(id);
    yield;
    made.pieces.push(id);
    made.log.push(`built ${id}`);
    const root = new Group();
    const afterimages = new Group();
    return {
      id, root, afterimages,
      dispose: () => {
        made.log.push(`let go ${id}`);
        root.removeFromParent();
        afterimages.removeFromParent();
      },
    };
  },
  createAnimator: () => ({}),
}));
/** The one called `p` has a thing of its own, which would show until it is put away. The one called `s` has a scenery. */
vi.mock('../../src/game/roster', () => ({
  ROSTER: new Proxy({}, {
    get: (_all, id) => (id === 's' ? {
      scenery: () => {
        const root = new Group();
        const tree = new Mesh();
        tree.castShadow = true;
        root.add(tree);
        return { root, update: () => {}, reset: () => {}, dispose: () => made.log.push('scenery gone') };
      },
    } : id !== 'p' ? {} : {
      props: () => {
        const thing = new Group();
        return { objects: [thing], reset: () => { thing.visible = false; }, dispose: () => {} };
      },
    }),
  }),
}));
vi.mock('../../src/sim/match', () => ({ createMatch: () => ({ fighters: [{}, {}] }) }));

/** The cast is indifferent to who they are, so it can be tried with more than the game has so far. */
type Id = Parameters<ReturnType<typeof createCast>['get']>[0];
const ids = (...names: string[]): Id[] => names as Id[];
const who = (cast: ReturnType<typeof createCast>): string[] => cast.present.map((a) => a.id);

beforeEach(() => {
  made.log.length = made.pieces.length = 0;
  vi.stubGlobal('window', { setTimeout: (cb: () => void) => setTimeout(cb, 0), clearTimeout });
  vi.stubGlobal('requestAnimationFrame', (cb: () => void) => setTimeout(cb, 0));
});

describe('the cast', () => {
  it('holds three at most, and lets the others go before it builds', async () => {
    const scene = new Scene();
    const cast = createCast({} as MotionLibrary, scene);
    await cast.want(ids('a', 'b', 'c', 'd'));
    expect(who(cast)).toEqual(['a', 'b', 'c']);
    made.log.length = 0;
    const done = cast.want(ids('c', 'e', 'f'));
    expect(who(cast)).toEqual(['c']);
    await done;
    expect(made.log).toEqual(['let go b', 'let go a', 'begin e', 'built e', 'begin f', 'built f']);
    expect(who(cast)).toEqual(['c', 'e', 'f']);
    expect(scene.children).toHaveLength(6);
  });

  it('holds four for a team fight, and gives one back when asked for fewer again', async () => {
    const cast = createCast({} as MotionLibrary, new Scene());
    await cast.want(ids('a', 'b', 'c', 'd'), 4);
    expect(who(cast)).toEqual(['a', 'b', 'c', 'd']);
    expect(made.log.filter((l) => l.startsWith('begin') || l.startsWith('built')))
      .toEqual(['begin a', 'built a', 'begin b', 'built b', 'begin c', 'built c', 'begin d', 'built d']);
    await cast.want(ids('a', 'b'));
    expect(who(cast)).toEqual(['a', 'b']);
  });

  it('gives up one it is building when that one is no longer asked for', async () => {
    const cast = createCast({} as MotionLibrary, new Scene());
    const first = cast.want(ids('a'));
    const second = cast.want(ids('b'));
    await Promise.all([first, second]);
    expect(who(cast)).toEqual(['b']);
    expect(made.log).toEqual(['begin a', 'begin b', 'built b']);
  });

  it('runs no further piece of one that is no longer asked for: a fight may have begun meanwhile', async () => {
    const cast = createCast({} as MotionLibrary, new Scene());
    await cast.want(ids('a'));
    made.pieces.length = 0;
    const browsing = cast.want(ids('a', 'b'));
    expect(made.log.at(-1)).toBe('begin b');
    await cast.want(ids('a'));
    await browsing;
    expect(made.pieces).toEqual([]);
    expect(who(cast)).toEqual(['a']);
  });

  it('brings everybody in hidden, with what is theirs', async () => {
    const cast = createCast({} as MotionLibrary, new Scene());
    await cast.want(ids('a', 'p'));
    expect(cast.present.map((a) => a.model.root.visible)).toEqual([false, false]);
    expect(cast.present[1]!.props!.objects[0]!.visible).toBe(false);
  });

  it('builds a scenery with its fighter, hidden and without shadow, and lets it go with them', async () => {
    const scene = new Scene();
    const cast = createCast({} as MotionLibrary, scene);
    const told: (readonly Object3D[])[] = [];
    cast.onBuilt((actor) => {
      told.push(thingsOf(actor));
    });
    await cast.want(ids('s'));
    const { root } = cast.present[0]!.scenery!;
    expect(root.parent).toBe(scene);
    expect(root.visible).toBe(false);
    expect(root.children[0]!.castShadow).toBe(false);
    const { model } = cast.present[0]!;
    expect(told).toEqual([[model.root, model.afterimages, root]]);
    await cast.want(ids('a'));
    expect(root.parent).toBeNull();
    expect(made.log).toContain('scenery gone');
    expect(cast.present[0]!.scenery).toBeNull();
  });

  it('brings nobody in before they are ready to be drawn', async () => {
    const scene = new Scene();
    const cast = createCast({} as MotionLibrary, scene);
    let ready = (): void => {};
    cast.onBuilt(() => new Promise<void>((done) => { ready = done; }));
    const asked = cast.want(ids('s'));
    await vi.waitFor(() => expect(made.log).toContain('built s'));
    await new Promise((done) => setTimeout(done, 5));
    expect([cast.has(ids('s')[0]!), scene.children.length]).toEqual([false, 0]);
    ready();
    await asked;
    expect([cast.has(ids('s')[0]!), scene.children.length]).toEqual([true, 3]);
  });

  it('lets one go with all that is theirs who is no longer asked for by then', async () => {
    const scene = new Scene();
    const cast = createCast({} as MotionLibrary, scene);
    let ready = (): void => {};
    cast.onBuilt(() => new Promise<void>((done) => { ready = done; }));
    const asked = cast.want(ids('s'));
    await vi.waitFor(() => expect(made.log).toContain('built s'));
    await new Promise((done) => setTimeout(done, 5));
    await cast.want([]);
    ready();
    await asked;
    expect([who(cast), scene.children.length]).toEqual([[], 0]);
    expect(made.log.slice(-2)).toEqual(['scenery gone', 'let go s']);
  });

  it('says whether they are still wanted while they are got ready', async () => {
    const cast = createCast({} as MotionLibrary, new Scene());
    let ready = (): void => {};
    let wanted = (): boolean => false;
    cast.onBuilt((_actor, still) => {
      wanted = still;
      return new Promise<void>((done) => { ready = done; });
    });
    const asked = cast.want(ids('a', 'b'));
    await vi.waitFor(() => expect(wanted()).toBe(true));
    // As a fight does that begins with somebody else.
    void cast.want(ids('c'));
    expect(wanted()).toBe(false);
    void cast.want(ids('a'));
    expect(wanted()).toBe(true);
    ready();
    await asked;
    expect(who(cast)).toEqual(['a']);
  });

  it('lets one go who could not be got ready, and says so', async () => {
    const scene = new Scene();
    const cast = createCast({} as MotionLibrary, scene);
    const broken = new Error('broken');
    cast.onBuilt(async () => {
      throw broken;
    });
    await expect(cast.want(ids('s'))).rejects.toBe(broken);
    expect(made.log.slice(-2)).toEqual(['scenery gone', 'let go s']);
    expect([who(cast), scene.children.length]).toEqual([[], 0]);
  });

  it('says so when asked for someone who is not there', () => {
    const cast = createCast({} as MotionLibrary, new Scene());
    expect(cast.has(ids('a')[0]!)).toBe(false);
    expect(() => cast.get(ids('a')[0]!)).toThrow('has not been built');
  });
});
