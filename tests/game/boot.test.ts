import { Group, Object3D, PerspectiveCamera, Scene, Vector3, Vector4 } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameUi } from '../../src/core/contracts';
import { PRESETS, DEFAULT_SETTINGS } from '../../src/core/settings';
import { loadWorld, MissingFile } from '../../src/game/boot';
import type { Programs } from '../../src/render/programs';
import type { Actor } from '../../src/game/cast';

const made = vi.hoisted(() => ({ log: [] as string[], surfaces: true, shown: (): string => '', clock: undefined as number | undefined, lost: false, tell: (_state: 'lost' | 'back'): void => {},
  /** Whether the driver says when a program is ready. */
  ahead: false }));

vi.mock('../../src/characters/motion', () => ({ loadMotionLibrary: async () => ({}) }));
vi.mock('../../src/render/arena/surfaces', () => ({
  loadSurfaces: async () => {
    if (!made.surfaces) throw new Error('no picture');
    return {};
  },
}));
vi.mock('../../src/render/stage', () => ({
  createStage: () => {
    const scene = new Scene();
    const camera = new PerspectiveCamera();
    const contacts = [new Vector4(1, 0, 1, 0.5)];
    const casters = [new Vector4(1, 1, 1, 2)];
    made.shown = () => scene.children.filter((o) => o.visible).map((o) => o.name).join(' ')
      + (contacts[0]!.w > 0 ? ' contact' : '') + (casters[0]!.w > 0 ? ' caster' : '');
    return {
      scene, camera, contacts, casters,
      renderer: {
        compile: (thing: Object3D) => made.log.push(`compile ${thing.name}`),
        getContext: () => ({ isContextLost: () => made.lost }),
      },
      setGraphics: () => made.log.push('graphics'),
      onGraphics: (cb: typeof made.tell) => {
        made.tell = cb;
      },
      captureSurroundings: (mood: string) => made.log.push(`capture ${mood} ${made.shown()}`),
      render: () => made.log.push(`draw ${made.shown()}`),
    };
  },
}));
vi.mock('../../src/render/programs', () => ({
  createPrograms: (): Programs => ({
    ahead: made.ahead,
    async build(things, all, most, pause, on = () => true) {
      const names = things.map((o) => (o instanceof Scene ? 'scene' : o.name)).join(' ');
      made.log.push(`build ${all ? 'all' : 'shown'} of ${names}, ${most()} at once`);
      for (let k = 0; k < 2 && on() && !made.lost; k++) await pause();
      made.log.push(`${on() ? 'built' : 'stopped'} ${names}`);
    },
  }),
}));
vi.mock('../../src/render/arena', () => ({
  createArena: () => {
    let on = '';
    const clocks: Record<string, number> = {};
    return {
      setMood: (mood: string, blend: number) => {
        on = mood;
        made.log.push(`mood ${mood} ${blend}`);
      },
      ripple: () => {},
      update: (_dt: number, now: number) => {
        clocks[on] = now;
      },
      photograph: () => {
        made.log.push(`photograph ${made.shown()}`);
        made.clock = clocks['midnight'];
      },
    };
  },
}));
vi.mock('../../src/render/fx', () => ({
  createFx: (scene: Scene) => {
    const effect = new Object3D();
    effect.name = 'effect';
    scene.add(effect);
    return { burst: () => {}, trail: () => {}, update: () => {}, clear: () => {}, setAmount: () => made.log.push('amount') };
  },
}));
vi.mock('../../src/game/cast', () => {
  const named = (name: string, scene: Scene): Group => {
    const g = new Group();
    g.name = name;
    scene.add(g);
    return g;
  };
  return {
    createCast: (_lib: unknown, scene: Scene) => {
      const present: unknown[] = [];
      const built = new Set<string>();
      let tell: (actor: unknown, wanted: () => boolean) => Promise<void> | void = () => {};
      let wanted: readonly string[] = [];
      return {
        present,
        has: (id: string) => built.has(id),
        get: (id: string) => (present as { id: string }[]).find((a) => a.id === id),
        onBuilt: (cb: typeof tell) => {
          tell = cb;
        },
        want: async (ids: readonly string[]) => {
          wanted = ids;
          for (const id of ids.filter((i) => !built.has(i))) {
            built.add(id);
            // The first has a prop, hidden while it is not in use.
            const model = {
              root: named(id, scene), afterimages: named(`${id}-after`, scene), leaveAfterimage: (seconds: number) => made.log.push(`afterimage ${seconds}`), updateSprings: () => made.log.push('springs'),
              weaponTip: new Object3D(), weaponBase: new Object3D(),
            };
            const blade = id === 'tamsin' ? named('blade', scene) : null;
            if (blade) blade.visible = false;
            // The second has a scenery with a part that shows only at its moment.
            let scenery = null;
            if (id !== 'tamsin') {
              const root = named(`${id}-scenery`, scene);
              root.visible = false;
              const later = new Group();
              later.visible = false;
              root.add(later);
              scenery = { root, later, reset: () => {} };
            }
            const actor = { scenery, id, model, props: blade ? { objects: [blade], reset: () => { blade.visible = false; } } : null };
            await tell(actor, () => wanted.includes(id));
            present.push(actor);
          }
        },
      };
    },
    pretend: () => {},
    thingsOf: ({ model, props, scenery }: Actor) => [model.root, model.afterimages, ...(props?.objects ?? []), ...(scenery ? [scenery.root] : [])],
  };
});

const ui = { screen: 'loading' } as { screen: GameUi['screen'] };
const load = (setLoading: GameUi['setLoading'] = () => {}) => loadWorld({} as HTMLCanvasElement, Object.assign(ui, { setLoading }) as unknown as GameUi, { ...DEFAULT_SETTINGS, preset: 'low', graphics: { ...PRESETS.low } });

beforeEach(() => {
  ui.screen = 'loading';
  made.log.length = 0;
  made.surfaces = true;
  made.lost = made.ahead = false;
  vi.stubGlobal('window', { setTimeout: (cb: () => void) => setTimeout(cb, 0), clearTimeout });
  vi.stubGlobal('requestAnimationFrame', (cb: () => void) => setTimeout(cb, 0));
});

/** From now on every frame of the page is in the log, after what `seen` does in it. */
function watchFrames(seen: (frame: number) => void = () => {}): void {
  let frame = 0;
  // With its real delays, or what covers a page that is not drawing would come before the frame.
  vi.stubGlobal('window', { setTimeout, clearTimeout });
  vi.stubGlobal('requestAnimationFrame', (cb: () => void) => setTimeout(() => {
    seen(++frame);
    made.log.push('frame');
    cb();
  }, 0));
}
const draws = () => made.log.filter((l) => l.startsWith('draw'));
const photographs = () => made.log.filter((l) => l.startsWith('photograph'));

describe('loading', () => {
  it('puts the settings in force before anything is drawn', async () => {
    await load();
    expect(made.log.slice(0, 2)).toEqual(['graphics', 'amount']);
  });

  it('photographs the arena with fighters, effects and contacts out of it, and then draws them all', async () => {
    await load();
    expect(made.log.filter((l) => l.startsWith('photograph'))).toEqual(['photograph ']);
    const warm = made.log.slice(made.log.findIndex((l) => l.startsWith('photograph')) + 1).filter((l) => l.startsWith('draw'));
    expect(warm).toHaveLength(7);
    for (const draw of warm) {
      for (const name of ['effect', 'tamsin', 'tamsin-after', 'juno', 'juno-after', 'blade', 'juno-scenery']) expect(draw.split(' ')).toContain(name);
    }
  });

  it('leaves every scenery hidden, and shows all its parts while it draws it', async () => {
    const world = await load();
    const { root, later } = world.cast.present[1]!.scenery as unknown as { root: Object3D; later: Object3D };
    expect([root.visible, later.visible]).toEqual([false, false]);
    const seen: boolean[] = [];
    Object.assign(world.stage, { render: () => seen.push(root.visible && later.visible) });
    await world.restore();
    expect(seen.length).toBeGreaterThan(1);
    expect(seen).not.toContain(false);
    expect([root.visible, later.visible]).toEqual([false, false]);
  });

  it('compiles what comes with a fighter who is built after loading', async () => {
    const world = await load();
    expect(made.log.filter((l) => l.startsWith('compile'))).toEqual([]);
    await world.cast.want(['tamsin', 'juno', 'ibo']);
    expect(made.log.filter((l) => l.startsWith('compile'))).toEqual(['compile ibo', 'compile ibo-after', 'compile ibo-scenery']);
  });

  it('draws whoever was built for a team fight once, with no new photograph, so that they are ready to come on', async () => {
    const world = await load();
    expect(world.isDrawn(['tamsin', 'juno'])).toBe(true);
    await world.cast.want(['tamsin', 'juno', 'ibo']);
    expect(world.isDrawn(['tamsin', 'ibo'])).toBe(false);
    made.log.length = 0;
    world.warmUp();
    expect(made.log.filter((l) => l.startsWith('photograph'))).toEqual([]);
    // Once, in the mood the fight begins in: the arena has been drawn in the others.
    expect(draws()).toHaveLength(1);
    expect(draws()[0]!.split(' ')).toContain('ibo');
    expect(made.log.find((l) => l.startsWith('mood'))).toBe('mood dusk 0');
    expect(world.isDrawn(['tamsin', 'juno', 'ibo'])).toBe(true);
    // Somebody who is not there at all.
    expect(world.isDrawn(['quill'])).toBe(false);
  });

  it('compiles again after a loss what loading did, and leaves the running fight as it was', async () => {
    const world = await load();
    const [effect, tamsin] = world.stage.scene.children as [Object3D, Object3D];
    tamsin.visible = false;
    tamsin.position.set(3, 0, 4);
    const blade = world.cast.present[0]!.props!.objects[0]!;
    blade.position.set(5, 1, 0);
    world.stage.camera.position.set(7, 8, 9);
    world.stage.contacts[0]!.w = world.stage.casters[0]!.w = 0.5;
    world.arena.setMood('boiler', 0.7);
    const focus = world.stage.camera.userData['focus'] = new Vector3(3, 0, 4);
    made.log.length = 0;
    expect(await world.restore()).toBe(true);
    expect(photographs()).toEqual(['photograph ']);
    expect(draws()).toHaveLength(7);
    for (const draw of draws()) {
      for (const name of ['effect', 'tamsin', 'tamsin-after', 'juno', 'juno-after', 'blade']) expect(draw.split(' ')).toContain(name);
    }
    expect(made.log.at(-1)).toBe('mood boiler 0.7');
    expect([effect.visible, tamsin.visible, blade.visible]).toEqual([true, false, false]);
    expect(tamsin.position.toArray()).toEqual([3, 0, 4]);
    expect(blade.position.toArray()).toEqual([5, 1, 0]);
    expect(world.stage.camera.position.toArray()).toEqual([7, 8, 9]);
    // Or the shadows would follow the middle of the court for the rest of the fight.
    expect(world.stage.camera.userData['focus']).toBe(focus);
    expect(focus.toArray()).toEqual([3, 0, 4]);
    expect([world.stage.contacts[0]!.w, world.stage.casters[0]!.w]).toEqual([0.5, 0.5]);
  });

  it('photographs midnight at the clock\'s zero, however late in the fight', async () => {
    const world = await load();
    expect(made.clock).toBe(0);
    world.arena.setMood('midnight', 1);
    world.arena.update(1 / 60, 73);
    await world.restore();
    expect(made.clock).toBe(0);
  });

  it('photographs and compiles again at the end when the graphics went and came back while it loaded', async () => {
    await load((_progress, label) => {
      if (label !== 'Ready') return;
      made.log.length = 0;
      made.tell('lost');
      made.tell('back');
    });
    expect(made.log.filter((l) => l.startsWith('photograph'))).toEqual(['photograph ']);
    expect(made.log.filter((l) => l.startsWith('draw'))).toHaveLength(7);
  });

  it('begins afresh when they go and come back once more while it draws again', async () => {
    let times = 0;
    await load((_progress, label) => {
      if (label !== 'Ready') return;
      made.log.length = 0;
      made.tell('back');
      watchFrames((frame) => {
        if (frame !== 3) return;
        times++;
        made.lost = true;
        made.tell('lost');
        setTimeout(() => {
          made.lost = false;
          made.log.push('back');
          made.tell('back');
        }, 0);
      });
    });
    expect(times).toBe(1);
    const after = made.log.slice(made.log.indexOf('back')).filter((l) => /^(draw|photograph)/.test(l)).map((l) => l.split(' ')[0]);
    expect(after.slice(-8)).toEqual([...Array.from({ length: 7 }, () => 'draw'), 'photograph']);
  });

  it('calls a surface picture that cannot be read a missing file', async () => {
    made.surfaces = false;
    await expect(load()).rejects.toBeInstanceOf(MissingFile);
  });
});

describe('drawing everything again', () => {
  const loaded = async (partners: readonly string[] = []) => {
    const world = await load();
    if (partners.length > 0) await world.cast.want(['tamsin', 'juno', ...partners] as Parameters<typeof world.cast.want>[0], 4);
    made.log.length = 0;
    return world;
  };

  it('has a frame of the page between any two moods, and before the first', async () => {
    const world = await loaded();
    watchFrames();
    const done = world.restore();
    expect(made.log).toEqual([]);
    await done;
    const heavy = made.log.filter((l) => /^(frame|draw|photograph)/.test(l)).map((l) => l.split(' ')[0]);
    expect(heavy).toEqual([...Array.from({ length: 7 }, () => ['frame', 'draw']).flat(), 'frame', 'photograph']);
  });

  it('shows the fight as it is in every one of those frames', async () => {
    const world = await loaded();
    const { arena, stage, cast } = world;
    const [first, second] = cast.present;
    second!.model.root.visible = false;
    stage.camera.position.set(7, 8, 9);
    arena.setMood('boiler', 0.7);
    const seen: unknown[] = [];
    watchFrames(() => seen.push([
      made.log.findLast((l) => l.startsWith('mood')), first!.model.root.visible, second!.model.root.visible, stage.camera.position.x,
    ]));
    await world.restore();
    expect(seen).toHaveLength(8);
    for (const each of seen) expect(each).toEqual(['mood boiler 0.7', true, false, 7]);
  });

  it('leaves alone what changes meanwhile, as when the person goes back to the menu', async () => {
    const world = await loaded();
    const { arena, stage, cast } = world;
    arena.setMood('midnight', 1);
    watchFrames((frame) => {
      if (frame !== 4) return;
      arena.setMood('dusk', 0);
      cast.present[0]!.model.root.visible = false;
      stage.camera.position.set(1, 2, 3);
    });
    expect(await world.restore()).toBe(true);
    expect(made.log.at(-1)).toBe('mood dusk 0');
    expect(cast.present[0]!.model.root.visible).toBe(false);
    expect(stage.camera.position.toArray()).toEqual([1, 2, 3]);
  });

  it('stops when the graphics go again, and does all of it once they are back', async () => {
    const world = await loaded();
    watchFrames((frame) => {
      if (frame === 4) made.lost = true;
    });
    expect(await world.restore()).toBe(false);
    expect(draws()).toHaveLength(3);
    expect(photographs()).toEqual([]);
    made.lost = false;
    made.log.length = 0;
    watchFrames();
    expect(await world.restore()).toBe(true);
    expect([draws().length, photographs().length]).toEqual([7, 1]);
  });

  it('is done once when it is asked for again meanwhile, also if they came back before it could see them gone', async () => {
    const world = await loaded();
    let second: Promise<boolean> | null = null;
    watchFrames((frame) => {
      if (frame !== 3) return;
      made.log.length = 0;
      second = world.restore();
    });
    expect(await world.restore()).toBe(false);
    expect(await second).toBe(true);
    expect([draws().length, photographs().length]).toEqual([7, 1]);
  });

  it('draws all four of a team fight in every mood', async () => {
    const world = await loaded(['ibo', 'quill']);
    await world.restore();
    expect(draws()).toHaveLength(7);
    for (const draw of draws()) for (const name of ['tamsin', 'juno', 'ibo', 'quill']) expect(draw.split(' ')).toContain(name);
    expect(world.isDrawn(['tamsin', 'juno', 'ibo', 'quill'])).toBe(true);
  });

  it('needs no new photographs for another number of samples a pixel', async () => {
    const world = await loaded();
    expect(await world.resample()).toBe(true);
    expect([draws().length, photographs().length]).toEqual([7, 0]);
  });
});

describe('loading where the driver says when a program is ready', () => {
  beforeEach(() => {
    made.ahead = true;
  });
  const builds = () => made.log.filter((l) => l.startsWith('build '));

  it('has only what the menus show built, drawn and photographed before the title', async () => {
    const world = await load();
    // The blade is not in use, and a scenery is an ultimate's.
    expect(builds()).toEqual([
      'build shown of scene, 6 at once', 'build shown of tamsin tamsin-after, 6 at once', 'build shown of juno juno-after, 6 at once',
    ]);
    expect(photographs()).toEqual([]);
    expect(made.log.filter((l) => l.startsWith('capture'))).toEqual(['capture dusk ']);
    expect(draws()).toHaveLength(2);
    expect(draws()[0]).toBe('draw  contact caster');
    for (const name of ['tamsin', 'juno']) expect(draws()[1]!.split(' ')).toContain(name);
    for (const name of ['blade', 'juno-scenery']) expect(draws()[1]!.split(' ')).not.toContain(name);
    expect(world.isDrawn(['tamsin', 'juno'])).toBe(true);
  });

  it('draws nothing before all of that is built', async () => {
    await load();
    const first = made.log.findIndex((l) => l.startsWith('draw'));
    for (const name of ['scene', 'tamsin tamsin-after', 'juno juno-after']) {
      expect(made.log.indexOf(`built ${name}`)).toBeGreaterThan(-1);
      expect(made.log.indexOf(`built ${name}`)).toBeLessThan(first);
    }
  });

  it('builds and draws the rest behind the title, one program and one mood a frame, and leaves the picture as it was', async () => {
    const world = await load();
    ui.screen = 'title';
    world.stage.camera.position.set(7, 8, 9);
    made.log.length = 0;
    watchFrames();
    expect(await world.complete()).toBe(true);
    expect(builds()).toEqual(['build all of scene, 1 at once']);
    const drawn = made.log.slice(made.log.indexOf('built scene') + 1).filter((l) => /^(frame|draw|photograph)/.test(l)).map((l) => l.split(' ')[0]);
    expect(drawn).toEqual([...Array.from({ length: 7 }, () => ['frame', 'draw']).flat(), 'frame', 'photograph']);
    for (const draw of draws()) for (const name of ['effect', 'blade', 'juno-scenery']) expect(draw.split(' ')).toContain(name);
    expect(made.log.at(-1)).toBe('mood dusk 0');
    expect(world.stage.camera.position.toArray()).toEqual([7, 8, 9]);
    // Once is enough.
    expect(world.complete()).toBeNull();
  });

  it('hurries with it for somebody who waits for a fight', async () => {
    const world = await load();
    ui.screen = 'loading';
    made.log.length = 0;
    await world.complete();
    expect(builds()).toEqual(['build all of scene, 6 at once']);
  });

  it('has nothing left to do after the graphics went and came back, which draws everything', async () => {
    const world = await load();
    made.log.length = 0;
    const rest = world.complete();
    const again = world.restore();
    expect(await rest).toBe(false);
    expect(await again).toBe(true);
    expect([draws().length, photographs().length]).toEqual([7, 1]);
    expect(world.complete()).toBeNull();
  });

  it('is still to be done when the graphics go meanwhile', async () => {
    const world = await load();
    made.log.length = 0;
    watchFrames((frame) => {
      if (frame === 5) made.lost = true;
    });
    expect(await world.complete()).toBe(false);
    expect(photographs()).toEqual([]);
    made.lost = false;
    watchFrames();
    expect(await world.complete()).toBe(true);
    expect(photographs()).toHaveLength(1);
  });

  it('takes the photographs with another number of samples only if they are still to be taken', async () => {
    const world = await load();
    made.log.length = 0;
    await world.resample();
    expect(photographs()).toHaveLength(1);
    await world.resample();
    expect(photographs()).toHaveLength(1);
  });

  it('has everything of somebody new built before they come in', async () => {
    const world = await load();
    ui.screen = 'select';
    made.log.length = 0;
    const asked = world.cast.want(['tamsin', 'juno', 'ibo']);
    await Promise.resolve();
    expect(world.cast.present.map(({ id }) => id)).toEqual(['tamsin', 'juno']);
    await asked;
    expect(world.cast.present.map(({ id }) => id)).toEqual(['tamsin', 'juno', 'ibo']);
    expect(builds()).toEqual(['build all of ibo ibo-after ibo-scenery, 1 at once']);
  });

  it('stops at that when they are no longer wanted, as in a fight that has begun without them', async () => {
    const world = await load();
    ui.screen = 'select';
    made.log.length = 0;
    const asked = world.cast.want(['tamsin', 'juno', 'ibo']);
    void world.cast.want(['tamsin', 'juno']);
    await asked;
    expect(made.log.at(-1)).toBe('stopped ibo ibo-after ibo-scenery');
  });

  it('moves no hair or coat of those on the screen, and leaves no afterimage of them', async () => {
    const world = await load();
    made.log.length = 0;
    await world.complete();
    await world.restore();
    expect(made.log).not.toContain('springs');
    expect(made.log.filter((l) => l.startsWith('afterimage')).slice(-4)).toEqual(['afterimage 0.35', 'afterimage 0.35', 'afterimage 0', 'afterimage 0']);
    // Behind the loading screen they come to rest instead.
    world.warmUp();
    expect(made.log.filter((l) => l === 'springs')).toHaveLength(60);
  });
});
