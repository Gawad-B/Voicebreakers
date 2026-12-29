import {
  Color, InstancedMesh, Mesh, PerspectiveCamera, Raycaster, Scene, ShaderMaterial, Texture, Triangle, Vector3, type BufferGeometry,
  type Object3D, type WebGLRenderer,
} from 'three';
import { describe, expect, it } from 'vitest';
import type { PlaceId, Stage } from '../../src/core/contracts';
import { createArena } from '../../src/render/arena';
import { floorFragment, type FloorStyle } from '../../src/render/arena/floorShader';
import { PLACES, placeOf } from '../../src/render/arena/places';
import { createReveal } from '../../src/render/arena/reveal';
import type { Surfaces } from '../../src/render/arena/surfaces';
import { createWater, PUDDLE_SPAN, WATER_FROM } from '../../src/render/arena/water';
import type { World } from '../../src/render/arena/world';
import { STAND_INS } from '../../src/render/occluders';
import { CAUSTICS, PLACE_LIGHT } from '../../src/render/shared';
import { SUN_LIGHT } from '../../src/render/sun';

const surfaces = (): Surfaces => ({
  ...Object.fromEntries(['stone', 'bumps', 'marble', 'brass'].map((name) => [name, new Texture()])), means: {},
}) as unknown as Surfaces;

const build = (id: PlaceId): World => placeOf(id).build({
  reveal: createReveal(1, { value: -1 }, { value: 0 }, { value: new Color() }),
  ground: { surfaces: surfaces(), water: createWater(), time: { value: 0 } },
  time: { value: 0 },
  noise: new Texture(),
});

/** The meshes of the picture itself: the stand-ins of the crease pass draw the same shapes once more. */
function meshes(root: Object3D): Mesh<BufferGeometry, ShaderMaterial>[] {
  const found: Mesh<BufferGeometry, ShaderMaterial>[] = [];
  root.traverse((o) => {
    if (o instanceof Mesh && (o.material as ShaderMaterial).name !== 'Occluder') found.push(o as Mesh<BufferGeometry, ShaderMaterial>);
  });
  return found;
}

/** What one picture of a place draws at most: a call for each mesh, and every triangle of every instance. */
function cost(id: PlaceId): { draws: number; triangles: number } {
  const all = meshes(build(id).group);
  const triangles = all.reduce((sum, { geometry }, i) => {
    const mesh = all[i]!;
    return sum + ((geometry.index?.count ?? geometry.getAttribute('position').count) / 3) * (mesh instanceof InstancedMesh ? mesh.count : 1);
  }, 0);
  return { draws: all.length, triangles };
}

describe('places', () => {
  it('lists each once, under its own name', () => {
    expect(PLACES.map((p) => p.id)).toEqual(['tower', 'harbour', 'grove', 'playhouse', 'station']);
    expect(new Set(PLACES.map((p) => p.name)).size).toBe(PLACES.length);
  });

  it('keeps the tower\'s scenery as it was', () => {
    expect(cost('tower')).toMatchInlineSnapshot(`
      {
        "draws": 16,
        "triangles": 90662,
      }
    `);
  });

  it('costs no more than the tower, and stays within 30,000 triangles in 4 draws', () => {
    const tower = cost('tower');
    for (const { id } of PLACES) {
      if (id === 'tower') continue;
      const { draws, triangles } = cost(id);
      expect(draws, id).toBeLessThanOrEqual(Math.min(4, tower.draws));
      expect(triangles, id).toBeLessThanOrEqual(Math.min(30000, tower.triangles));
    }
    expect(Object.fromEntries(PLACES.map((p) => [p.id, cost(p.id).triangles]))).toMatchInlineSnapshot(`
      {
        "grove": 29460,
        "harbour": 21294,
        "playhouse": 20497,
        "station": 18410,
        "tower": 90662,
      }
    `);
  });

  it('adds no more than two programs for a place on land, one of them shared, and three for the harbour', () => {
    const tower = new Set(meshes(build('tower').group).map((m) => m.material.fragmentShader));
    const own = (id: PlaceId): string[] =>
      [...new Set(meshes(build(id).group).map((m) => m.material.fragmentShader).filter((text) => !tower.has(text)))];
    expect(own('harbour')).toHaveLength(3);
    expect(own('grove')).toHaveLength(2);
    // The station's floor and its rain are new, its scenery is the orchard's program.
    expect(own('station')).toHaveLength(3);
    expect(own('station').filter((text) => !own('grove').includes(text))).toHaveLength(2);
    // The theatre adds its floor alone: the dust in its spotlight is the rain's program.
    expect(own('playhouse').filter((text) => !own('grove').includes(text) && !own('station').includes(text))).toHaveLength(1);
  });

  it('has no corner of the harbour under its sea but the planks of the pier\'s own side', () => {
    const [, , , far] = meshes(build('harbour').group);
    const position = far!.geometry.getAttribute('position');
    let lowest = Infinity;
    for (let i = 0; i < position.count; i++) lowest = Math.min(lowest, position.getY(i));
    expect(lowest).toBeGreaterThan(-3);
  });
});

describe('what a place is made of', () => {
  it('has a normal at every corner that is drawn, or the light of a blow is not defined there', () => {
    const corners = [new Vector3(), new Vector3(), new Vector3()] as const;
    const normal = new Vector3();
    for (const { id } of PLACES) {
      let without = 0;
      for (const { geometry } of meshes(build(id).group)) {
        const { position, normal: normals } = geometry.attributes;
        const { index } = geometry;
        const count = index?.count ?? position!.count;
        for (let i = 0; i < count; i += 3) {
          const at = [0, 1, 2].map((k) => index?.getX(i + k) ?? i + k);
          corners.forEach((corner, k) => corner.fromBufferAttribute(position!, at[k]!));
          // Two corners in one place, as at the tip of a blade of grass: nothing is drawn.
          if (new Triangle(...corners).getArea() < 1e-9) continue;
          if (at.some((k) => normal.fromBufferAttribute(normals!, k).lengthSq() < 0.5)) without++;
        }
      }
      expect(without, id).toBe(0);
    }
  });

  it('shows the theatre\'s painted sky to the stage, wherever the houses and the moon leave it free', () => {
    const [, , far] = meshes(build('playhouse').group);
    far!.updateMatrixWorld();
    const ray = new Raycaster();
    const to = new Vector3();
    let sky = 0;
    for (const from of [new Vector3(0, 2, 0), new Vector3(6, 2, 4), new Vector3(-5, 2, 7)]) {
      for (let degrees = 166; degrees <= 236; degrees += 5) {
        for (const high of [4.5, 6]) {
          const angle = (degrees * Math.PI) / 180;
          to.set(Math.sin(angle) * 27, high, Math.cos(angle) * 27);
          ray.set(from, to.sub(from).normalize());
          const { point } = ray.intersectObject(far!, false)[0]!;
          const out = Math.hypot(point.x, point.z);
          expect(out, `${degrees} degrees, ${high} m high`).toBeLessThan(27.5);
          if (out > 26.7) sky++;
        }
      }
    }
    expect(sky).toBeGreaterThan(20);
  });

  it('brings no picture that none of its materials reads', () => {
    for (const { id } of PLACES) {
      const { group, textures } = build(id);
      const read = new Set(meshes(group).flatMap((m) => Object.values(m.material.uniforms).map((u) => u.value as unknown)));
      for (const texture of textures ?? []) expect(read.has(texture), id).toBe(true);
    }
  });

  it('takes the posts of a ring away with their feet when the camera is outside', () => {
    for (const id of ['station', 'harbour'] as const) {
      const { vertexShader } = meshes(build(id).group).find((m) => m.material.vertexShader.includes('vCut'))!.material;
      const post = vertexShader.slice(vertexShader.indexOf('vCut = '));
      // The ring wall's rule spares what is lower than 2 cm, for the ledge under the tower's.
      expect(Number(/vCut(?:\.y = | = vec3\(wp\.x, )([\d.]+)/.exec(post)?.[1]), id).toBeGreaterThan(0.02);
    }
  });
});

describe('the places\' floors', () => {
  const STYLES: readonly FloorStyle[] = [4, 5, 6, 7];

  it('work out once in a pixel how dark it is under the fighters', () => {
    for (const style of STYLES) expect(floorFragment(style).match(/(?<!float )contactShade\(/g), `${style}`).toHaveLength(1);
  });

  it('let no water, and no frost at its edge, run on beyond the map it is drawn in', () => {
    // The two whose ground goes on outside the ring and shows the map there.
    for (const style of [5, 6] as const) {
      const [, level, end] = /LEVEL = mix\(LEVEL, ([\d.]+), smoothstep\([\d.]+, ([\d.]+), R\)\)/.exec(floorFragment(style)) ?? [];
      expect(Number(end), `${style}`).toBeLessThan(PUDDLE_SPAN / 2);
      // Damp out there, but no water, not even in a joint between two tiles.
      expect(Number(level) + 0.45 * 0.16, `${style}`).toBeLessThan(WATER_FROM);
    }
  });
});

describe('the arena\'s place', () => {
  const stand = () => {
    const scene = new Scene();
    const surroundings: string[] = [];
    const stage = {
      scene, renderer: { initTexture: () => {} }, captureSurroundings: () => {},
      setSurroundings: (mood: string) => surroundings.push(mood),
    };
    const arena = createArena(stage as unknown as Stage, surfaces());
    /** Geometries, materials and pictures that exist and have not been let go. */
    const live = new Set<object>();
    const seen = new WeakSet<object>();
    const note = (thing: BufferGeometry | ShaderMaterial | Texture): void => {
      if (seen.has(thing)) return;
      seen.add(thing);
      live.add(thing);
      (thing as Texture).addEventListener('dispose', () => live.delete(thing));
    };
    const look = (): void => arena.root.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const material = o.material as ShaderMaterial;
      note(o.geometry);
      note(material);
      for (const { value } of Object.values(material.uniforms)) if (value instanceof Texture) note(value);
    });
    const counts = () => [...live].reduce<number[]>((n, thing) => {
      n[thing instanceof Texture ? 2 : thing instanceof ShaderMaterial ? 1 : 0]!++;
      return n;
    }, [0, 0, 0]);
    look();
    return { arena, surroundings, look, counts, scene };
  };

  it('leaves nothing behind after fifteen changes', () => {
    const { arena, look, counts } = stand();
    const before = counts();
    const stands = STAND_INS.length;
    for (let i = 0; i < 15; i++) {
      arena.setPlace((['harbour', 'grove', 'playhouse', 'station', 'tower'] as const)[i % 5]!);
      look();
    }
    expect(arena.place).toBe('tower');
    expect(counts()).toEqual(before);
    expect(STAND_INS.length).toBe(stands);
  });

  it('gives the fighters the place\'s light and water, and the tower its own back', () => {
    const { arena, surroundings } = stand();
    arena.setPlace('harbour');
    expect(PLACE_LIGHT).toEqual(placeOf('harbour').light);
    expect(surroundings).toEqual(['dusk', 'dusk']);
    expect(CAUSTICS.uCausticStrength.value).toBe(0);
    const wet = (): number[] => Array.from({ length: 40 }, (_, i) => arena.wetness(((i * 7) % 29) - 14, ((i * 11) % 23) - 11));
    const harbour = wet();
    arena.setPlace('tower');
    expect(wet()).not.toEqual(harbour);
    expect(PLACE_LIGHT).toMatchObject(SUN_LIGHT.dusk);
    expect(CAUSTICS.uCausticStrength.value).toBe(1);
  });

  it('stays hidden under a mood that has taken the court, and picks its programs\' cuts anew', () => {
    const { arena, scene } = stand();
    arena.setMood('midnight', 1);
    arena.setPlace('harbour');
    const slot = arena.root.children[0]!;
    expect(slot.visible).toBe(false);
    arena.setMood('midnight', 0.5);
    expect(slot.visible).toBe(true);
    const camera = new PerspectiveCamera();
    camera.position.set(0, 2, 5);
    camera.updateMatrixWorld();
    scene.onBeforeRender({} as WebGLRenderer, scene, camera, null!, null!, null!);
    const cutting = meshes(slot).map((m) => m.material).filter((m) => m.defines['CUT'] !== undefined);
    expect(cutting).toHaveLength(4);
    expect(cutting.every((m) => m.defines['CUT'] === 1)).toBe(true);
  });
});
