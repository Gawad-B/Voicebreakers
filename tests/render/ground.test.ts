import {
  BoxGeometry, BufferGeometry, Color, Group, InstancedMesh, Mesh, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, Texture, Vector3,
  type WebGLRenderer,
} from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import type { Stage } from '../../src/core/contracts';
import { createArena } from '../../src/render/arena';
import { floorFragment } from '../../src/render/arena/floorShader';
import { plate, weld } from '../../src/render/arena/geometry';
import { createNoise, NOISE_BELOW } from '../../src/render/arena/noise';
import { paintMaterial } from '../../src/render/arena/paint';
import { createCuts, createReveal } from '../../src/render/arena/reveal';
import { createSky } from '../../src/render/arena/sky';
import type { Surfaces } from '../../src/render/arena/surfaces';
import { markGround } from '../../src/render/ground';
import { CASTERS, CONTACTS } from '../../src/render/shared';
import { SUN_DIR } from '../../src/render/sun';

const contacts = CONTACTS.uContacts.value;
const casters = CASTERS.uCasters.value;

afterEach(() => {
  for (const place of [...contacts, ...casters]) place.set(0, 0, 0, 0);
  markGround();
});

describe('what the ground is told of those who stand on it', () => {
  it('holds every contact in one rectangle, and nothing when there are none', () => {
    contacts[0]!.set(-2, 0, 1, 0.5);
    contacts[3]!.set(3, 1, -4, 1);
    markGround();
    expect(CONTACTS.uContactsWithin.value.toArray()).toEqual([-2.5, -5, 4, 1.5]);
    for (const c of contacts) c.w = 0;
    markGround();
    const { x, y, z, w } = CONTACTS.uContactsWithin.value;
    expect(x > z && y > w).toBe(true);
  });

  /** As the floor's shader looks a place up. */
  const shaded = (p: Vector3): boolean => {
    const level = Math.hypot(SUN_DIR.x, SUN_DIR.z);
    const along = (p.x * SUN_DIR.x + p.z * SUN_DIR.z) / level;
    const x = along * SUN_DIR.y - p.y * level;
    const y = (p.x * SUN_DIR.z - p.z * SUN_DIR.x) / level;
    return CASTERS.uCasterTracks.value.some((t) => t.z > 0 && (x - t.x) ** 2 + (y - t.y) ** 2 < t.z);
  };

  it('looks for a shadow exactly where the ray to the sun passes a ball, give or take the soft edge', () => {
    const ball = new Vector3(1.5, 1.1, -2);
    casters[0]!.set(ball.x, ball.y, ball.z, 1.2);
    markGround();
    const sun = new Vector3(SUN_DIR.x, SUN_DIR.y, SUN_DIR.z).normalize();
    let inside = 0;
    for (let x = -8; x <= 8; x += 0.23) {
      for (let z = -8; z <= 8; z += 0.23) {
        const place = new Vector3(x, 0, z);
        const missed = ball.clone().sub(place).cross(sun).length();
        if (Math.abs(missed - 1.35) < 1e-3) continue;
        expect(shaded(place), `${x} ${z}`).toBe(missed < 1.35);
        if (missed < 1.35) inside++;
      }
    }
    expect(inside).toBeGreaterThan(50);
  });

  it('forgets a caster that has gone', () => {
    casters[1]!.set(0, 1, 0, 1);
    markGround();
    expect(shaded(new Vector3(0, 0, 0))).toBe(true);
    casters[1]!.w = 0;
    markGround();
    expect(shaded(new Vector3(0, 0, 0))).toBe(false);
  });
});

it('has every place of both lists looked at by the floor\'s shader', () => {
  const text = floorFragment(0);
  const numbers = (pattern: RegExp): number[] => [...text.matchAll(pattern)].map((m) => Number(m[1])).sort((a, b) => a - b);
  const { uCasterTracks } = CASTERS;
  expect(numbers(/uniform vec4 uCasterTracks\[(\d+)\]/g)).toEqual([uCasterTracks.value.length]);
  expect(numbers(/at - uCasterTracks\[(\d+)\]\.xy/g)).toEqual([...uCasterTracks.value.keys()]);
  expect(numbers(/uniform vec4 uContacts\[(\d+)\]/g)).toEqual([contacts.length]);
  expect(numbers(/contactDark\(p, uContacts\[(\d+)\]/g)).toEqual([...contacts.keys()]);
});

describe('the shapes of the court', () => {
  it('cuts a plate that covers its whole polygon once and faces up', () => {
    for (const segments of [96, 7]) {
      const flat = plate(17, segments).toNonIndexed().getAttribute('position');
      const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
      let area = 0;
      for (let i = 0; i < flat.count; i += 3) {
        a.fromBufferAttribute(flat, i);
        const up = b.fromBufferAttribute(flat, i + 1).sub(a).cross(c.fromBufferAttribute(flat, i + 2).sub(a)).y / 2;
        expect(up).toBeGreaterThan(0);
        area += up;
      }
      expect(flat.count / 3).toBe(segments - 2);
      expect(area).toBeCloseTo((segments / 2) * 17 ** 2 * Math.sin((Math.PI * 2) / segments), 2);
    }
  });

  it('welds what is alike and leaves edges sharp', () => {
    const loose = new BoxGeometry(1, 2, 3).toNonIndexed();
    const welded: BufferGeometry = weld(loose.clone());
    expect(welded.getAttribute('position').count).toBe(24);
    expect(welded.toNonIndexed().getAttribute('position').array).toEqual(loose.getAttribute('position').array);
    expect(welded.toNonIndexed().getAttribute('normal').array).toEqual(loose.getAttribute('normal').array);
  });
});

it('has no cloud where the sky does not look for one', () => {
  const { data } = createNoise().image as { data: Uint8Array };
  let [one, two] = [0, 0];
  for (let i = 0; i < data.length; i += 4) {
    one = Math.max(one, data[i]!);
    two = Math.max(two, data[i + 1]!);
  }
  // The shares of the two as the sky adds them up.
  const reveal = createReveal(1, { value: -1 }, { value: 0 }, { value: new Color() });
  const { fragmentShader } = createSky('dusk', reveal, { value: 0 }, new Texture()).material as ShaderMaterial;
  const [, first, second] = /float cloudNoise\(vec2 uv\) \{ return [^;]*\.r \* ([\d.]+) \+ [^;]*\.g \* ([\d.]+); \}/.exec(fragmentShader)!;
  expect((one * Number(first) + two * Number(second)) / 255).toBeLessThan(NOISE_BELOW);
  expect(fragmentShader).toContain(`#define NOISE_BELOW ${NOISE_BELOW}\n`);
});

describe('the programs of what can be cut away', () => {
  const build = () => {
    const width = { value: 0 };
    const reveal = createReveal(1, { value: -1 }, width, { value: new Color() });
    const far = paintMaterial({ reveal });
    const near = paintMaterial({ reveal, nearClear: true });
    const plain = new ShaderMaterial();
    const root = new Group().add(
      new Mesh(new PlaneGeometry(), far), new InstancedMesh(new PlaneGeometry(), near, 2), new Mesh(new PlaneGeometry(), plain),
    );
    return { cut: createCuts(root), far, near, plain };
  };
  const cuts = ({ far, near }: ReturnType<typeof build>) => [far.defines['CUT'], near.defines['CUT']];

  it('have the cuts while the circle is on its way, and near the camera while it stands outside', () => {
    const it = build();
    it.cut(false, 5);
    expect(cuts(it)).toEqual([0, 0]);
    it.cut(true, 5);
    expect(cuts(it)).toEqual([1, 1]);
    it.cut(false, 14);
    expect(cuts(it)).toEqual([0, 1]);
    expect(it.plain.defines['CUT']).toBeUndefined();
  });

  it('are changed only when something changes, and not to and fro by a camera on the line', () => {
    const it = build();
    it.cut(false, 5);
    const { version } = it.near;
    for (const out of [6, 13.4, 9]) it.cut(false, out);
    expect(it.near.version).toBe(version);
    it.cut(false, 13.6);
    for (const out of [13.4, 13.6, 13.1]) it.cut(false, out);
    expect(it.near.version).toBe(version + 1);
    it.cut(false, 12.9);
    expect(cuts(it)).toEqual([0, 0]);
  });
});

describe('the arena', () => {
  const build = () => {
    const pictures = Object.fromEntries(['stone', 'bumps', 'marble', 'brass'].map((name) => [name, new Texture()]));
    const scene = new Scene();
    const stage = { scene, renderer: { initTexture: () => {} }, captureSurroundings: () => {}, setSurroundings: () => {} };
    const arena = createArena(stage as unknown as Stage, { ...pictures, means: {} } as unknown as Surfaces);
    const all = new Set<ShaderMaterial>();
    arena.root.traverse((o) => {
      if (o instanceof Mesh && o.material instanceof ShaderMaterial) all.add(o.material);
    });
    /** As three.js does before it draws the scene. */
    const drawnFrom = (x: number, z: number): void => {
      const camera = new PerspectiveCamera();
      camera.position.set(x, 2, z);
      camera.updateMatrixWorld();
      scene.onBeforeRender({} as WebGLRenderer, scene, camera, null!, null!, null!);
    };
    return { arena, all: [...all], drawnFrom };
  };

  /** What the driver is given once `CUT` is settled, without comments. Every other condition keeps all its branches. */
  const settled = (text: string, cut: 0 | 1): string => {
    const open: { cut: boolean; on: boolean }[] = [];
    return text.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '').split('\n').map((line) => line.trim()).filter((line) => {
      if (/^#if/.test(line)) open.push({ cut: line === '#if CUT', on: line !== '#if CUT' || cut === 1 });
      else if (line === '#else' && open.at(-1)!.cut) open.at(-1)!.on = cut === 0;
      else if (line === '#endif') open.pop();
      return open.every(({ on }) => on);
    }).join('\n');
  };

  it('has two programs of everything that cuts: one with a discard, and one without', () => {
    const { all } = build();
    const discards = (text: string): string[] => text.split('\n').filter((line) => /\bdiscard\b/.test(line));
    const cutting = all.filter((m) => m.defines['CUT'] !== undefined);
    expect(cutting.length).toBeGreaterThan(10);
    const left: string[] = [];
    for (const { fragmentShader } of cutting) {
      // The only form `settled` knows.
      expect(fragmentShader.match(/#.*\bCUT\b.*/g)!.filter((line) => line !== '#if CUT')).toEqual([]);
      const without = discards(settled(fragmentShader, 0));
      expect(discards(settled(fragmentShader, 1)).length).toBeGreaterThan(without.length);
      left.push(...without);
    }
    // The banners' forked hem and the thinnest of the boiler's steam: their own shapes, whatever is cut.
    expect(left.sort()).toEqual(['if (alpha < 0.01) discard;', 'if (alpha < 0.02) discard;']);
    // Whatever else cuts would do so for ever, but for the stand-ins of the crease pass, which are meant to.
    const others = all.filter((m) => !cutting.includes(m) && m.name !== 'Occluder');
    for (const { fragmentShader } of others) expect(discards(settled(fragmentShader, 1))).toEqual([]);
  });

  it('picks them before each picture, by the circle and by where it is taken from', () => {
    const { arena, all, drawnFrom } = build();
    const cutting = all.filter((m) => m.defines['CUT'] !== undefined);
    const near = cutting.filter((m) => m.defines['CUT_NEAR'] !== undefined);
    const cuts = () => cutting.filter((m) => m.defines['CUT'] === 1);
    drawnFrom(0, 5);
    expect(cuts()).toEqual([]);
    arena.setMood('midnight', 0.5);
    drawnFrom(0, 5);
    expect(cuts()).toEqual(cutting);
    arena.setMood('midnight', 1);
    drawnFrom(0, 5);
    expect(cuts()).toEqual([]);
    drawnFrom(12, 12);
    expect(near.length).toBeGreaterThan(0);
    expect(cuts()).toEqual(near);
  });
});
