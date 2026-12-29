import { BoxGeometry, Group, Mesh, PerspectiveCamera, Points, Scene, ShaderMaterial, type Object3D, type WebGLRenderer } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { createCuts, eachCut } from '../../src/render/arena/reveal';
import { createPrograms } from '../../src/render/programs';

/** A driver that finishes one program with every pause, and three.js as far as it is asked. */
interface Program { name: string; ready: boolean; isReady(): boolean; getUniforms(): void; uses: number }
const driver = { programs: [] as Program[], handed: [] as string[], most: 0, lost: false, ahead: true };
const waiting = () => driver.programs.filter(({ ready }) => !ready).length;
let kept = new WeakMap<object, { programs: Map<string, Program> }>();
const renderer = {
  extensions: { has: () => driver.ahead },
  getContext: () => ({ isContextLost: () => driver.lost }),
  info: { get programs() { return driver.programs; } },
  properties: { get: (material: object) => kept.get(material) ?? {} },
  compile(thing: Mesh) {
    const material = thing.material as ShaderMaterial;
    const name = `${thing.name}${material.defines['CUT'] === undefined ? '' : ` ${material.defines['CUT']}`}`;
    let program = driver.programs.find((p) => p.name === name);
    if (!program) {
      const made: Program = { name, ready: false, uses: 0, isReady: () => made.ready, getUniforms: () => { made.uses++; } };
      driver.handed.push(name);
      driver.programs.push(program = made);
      driver.most = Math.max(driver.most, waiting());
    }
    const own = kept.get(material) ?? { programs: new Map<string, Program>() };
    kept.set(material, own);
    own.programs.set(name, program);
  },
} as unknown as WebGLRenderer;
const pause = async (): Promise<void> => {
  const next = driver.programs.find(({ ready }) => !ready);
  if (next) next.ready = true;
};

const thing = (name: string, defines: Record<string, number> = {}): Mesh => {
  const mesh = new Mesh(new BoxGeometry(), new ShaderMaterial({ defines }));
  mesh.name = name;
  return mesh;
};
const programs = () => createPrograms(renderer, new PerspectiveCamera(), new Scene());
const several = (count: number): Object3D => new Group().add(...Array.from({ length: count }, (_, k) => thing(`t${k}`)));

beforeEach(() => {
  Object.assign(driver, { programs: [], handed: [], most: 0, lost: false, ahead: true });
  kept = new WeakMap();
});

describe('programs built ahead', () => {
  it('are handed over a few at a time, and are all ready at the end', async () => {
    await programs().build([several(9)], true, () => 3, pause);
    expect([driver.handed.length, driver.most, waiting()]).toEqual([9, 3, 0]);
  });

  it('come faster from the moment somebody waits for them', async () => {
    let most = 1;
    const seen: number[] = [];
    await programs().build([several(8)], true, () => most, async () => {
      seen.push(waiting());
      if (seen.length === 3) most = 4;
      await pause();
    });
    expect(seen.slice(0, 3)).toEqual([1, 1, 1]);
    expect(Math.max(...seen)).toBe(4);
  });

  it('are those of everything, or only of what shows', async () => {
    const root = new Group();
    const [seen, unseen, under] = [thing('seen'), thing('unseen'), thing('under')];
    unseen.visible = false;
    unseen.add(under);
    root.add(seen, unseen, Object.assign(new Points(new BoxGeometry(), new ShaderMaterial()), { name: 'points' }));
    // Whoever is handed over counts as shown: a fighter is hidden until somebody poses them.
    root.visible = false;
    await programs().build([root], false, () => 9, pause);
    expect(driver.handed).toEqual(['seen', 'points']);
    await programs().build([root], true, () => 9, pause);
    expect(driver.handed).toEqual(['seen', 'points', 'unseen', 'under']);
  });

  it('are both of what the circle can cut, and only the one without cuts of what shows now', async () => {
    const [cut, fixed] = [thing('cut', { CUT: 1 }), thing('fixed', { CUT: 0 })];
    createCuts(new Group().add(cut));
    await programs().build([cut, fixed], false, () => 9, pause);
    expect(driver.handed).toEqual(['cut 0', 'fixed 0']);
    await programs().build([cut, fixed], true, () => 9, pause);
    // The other never changes, so one program is all it needs.
    expect(driver.handed).toEqual(['cut 0', 'fixed 0', 'cut 1']);
    expect((cut.material as ShaderMaterial).defines['CUT']).toBe(1);
  });

  it('are used as soon as they are ready, which lets go of their text', async () => {
    await programs().build([several(4)], true, () => 2, pause);
    expect(driver.programs.every(({ uses }) => uses > 0)).toBe(true);
  });

  it('end when told to, and when the graphics go', async () => {
    let on = true;
    await programs().build([several(9)], true, () => 1, async () => {
      if (driver.handed.length === 3) on = false;
      await pause();
    }, () => on);
    expect(driver.handed).toHaveLength(3);
    driver.lost = true;
    await programs().build([several(12)], true, () => 1, pause);
    expect(driver.handed).toHaveLength(3);
  });

  describe('for two at once', () => {
    let next: Promise<void> | null = null;
    let frames = 0;
    /** The next frame of the page, the same for all who wait for it. The driver finishes one program in each. */
    const frame = (): Promise<void> => next ??= new Promise((done) => setTimeout(() => {
      next = null;
      frames++;
      void pause().then(done);
    }, 0));
    const one = () => 1;
    beforeEach(() => {
      frames = 0;
    });

    it('come first for whoever asked last, who then waits for nobody else', async () => {
      const both = programs();
      const rest = both.build([several(20)], true, one, frame);
      await frame();
      await frame();
      const from = frames;
      await both.build([thing('new a'), thing('new b')], true, one, frame);
      // One that was in hand already, and their own two.
      expect(frames - from).toBeLessThanOrEqual(4);
      expect(driver.programs.filter(({ name }) => name.startsWith('new')).every(({ ready }) => ready)).toBe(true);
      expect(driver.handed.length).toBeLessThan(10);
      expect(driver.most).toBe(1);
      await rest;
      expect([driver.handed.length, waiting()]).toEqual([22, 0]);
    });

    it('hold nobody up who needs nothing new', async () => {
      const both = programs();
      const rest = both.build([several(20)], true, one, frame);
      await frame();
      await frame();
      await frame();
      const from = frames;
      await both.build([thing('t0')], true, one, frame);
      expect(frames - from).toBeLessThanOrEqual(1);
      await rest;
      expect(waiting()).toBe(0);
    });

    it('are waited for by both who need the same one', async () => {
      const both = programs();
      const rest = both.build([thing('same')], true, () => 5, frame);
      let there = false;
      const second = both.build([thing('same')], true, () => 5, frame).then(() => { there = driver.programs[0]!.ready; });
      await Promise.all([rest, second]);
      expect([driver.handed, there]).toEqual([['same'], true]);
    });

    it('go on for the first when the second is told to stop', async () => {
      const both = programs();
      const rest = both.build([several(6)], true, one, frame);
      let on = true;
      const second = both.build([several(9), thing('late')], true, one, frame, () => on);
      await frame();
      on = false;
      await Promise.all([rest, second]);
      expect(driver.handed).toEqual(['t0', 't1', 't2', 't3', 't4', 't5']);
      expect(waiting()).toBe(0);
    });
  });

  it('are not waited for once their material is gone', async () => {
    let left = 3;
    await programs().build([thing('gone')], true, () => 9, async () => {
      // It never gets ready: three.js has it off its list.
      if (--left === 0) driver.programs.length = 0;
      if (left < 0) throw new Error('still waiting');
    });
    expect(left).toBe(0);
  });

  it('are not to be had from a driver that does not say when they are ready', () => {
    driver.ahead = false;
    expect(programs().ahead).toBe(false);
  });
});

it('tells three.js of a changed cut each time, and leaves the material as it was', () => {
  const mesh = thing('floor', { CUT: 0 });
  const material = mesh.material as ShaderMaterial;
  createCuts(new Group().add(mesh));
  const { version } = material;
  const seen: unknown[] = [];
  eachCut(material, true, () => seen.push([material.defines['CUT'], material.version]));
  expect(seen).toEqual([[0, version + 1], [1, version + 2]]);
  expect(material.defines['CUT']).toBe(0);
});
