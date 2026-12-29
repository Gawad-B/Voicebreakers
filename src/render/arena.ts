import { Color, Group, InstancedMesh, Mesh, type Material } from 'three';
import type { ArenaMood, ArenaView, PlaceId, Stage } from '../core/contracts';
import { clamp01 } from '../core/math';
import { BACKCLOTHS, createBackcloth, type BackclothMood } from './arena/backcloth';
import { createBoiler } from './arena/boiler';
import { createCausticTexture, driftCaustics } from './arena/caustics';
import type { Ground } from './arena/floor';
import { createMidnight } from './arena/midnight';
import { createMoods } from './arena/moods';
import { createNoise } from './arena/noise';
import { placeOf } from './arena/places';
import { createCuts, createReveal } from './arena/reveal';
import { REVEAL_MAX } from './arena/sky';
import type { Surfaces } from './arena/surfaces';
import { createWater } from './arena/water';
import type { World } from './arena/world';
import { STAND_INS } from './occluders';
import { CAUSTICS, PLACE_LIGHT } from './shared';

const EDGE_COLOR = { midnight: 0xbfe4ff, boiler: 0xffd27a } as const;

const isPainted = (mood: ArenaMood): mood is BackclothMood => mood in BACKCLOTHS;

/** Frees what one place alone holds: its geometries, its materials and its pictures, and its stand-ins from the list. */
function release({ group, textures }: World): void {
  group.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    o.geometry.dispose();
    (o.material as Material).dispose();
    if (o instanceof InstancedMesh) o.dispose();
    const standIn = STAND_INS.indexOf(o);
    if (standIn >= 0) STAND_INS.splice(standIn, 1);
  });
  for (const texture of textures ?? []) texture.dispose();
  group.removeFromParent();
}

export function createArena(stage: Stage, surfaces: Surfaces): ArenaView {
  const time = { value: 0 };
  const radius = { value: -1 };
  const edgeWidth = { value: 0 };
  const edge = { value: new Color() };
  const oldSide = createReveal(1, radius, edgeWidth, edge);
  const newSide = createReveal(-1, radius, edgeWidth, edge);
  const noise = createNoise();
  const water = createWater();
  const ground: Ground = { surfaces, water, time };
  const caustic = createCausticTexture();
  CAUSTICS.uCaustic.value = caustic;
  CAUSTICS.uCausticWater.value = water.uniforms.uPuddle.value;

  const parts = { reveal: oldSide, ground, time, noise };
  let place = placeOf('tower');
  let court = place.build(parts);
  /** Where the place that stands hangs: shown and hidden by the moods, whichever it is. */
  const slot = new Group().add(court.group);
  Object.assign(PLACE_LIGHT, place.light);
  const midnight = createMidnight(newSide, ground, noise);
  const boiler = createBoiler(newSide, ground, noise);
  const backcloth = createBackcloth(newSide, ground, noise);

  const root = new Group();
  root.name = 'arena';
  root.add(slot, midnight.group, boiler.group, backcloth.group);
  let shown: World | null = null;

  function show(mood: ArenaMood, blend: number): void {
    const b = mood === 'dusk' ? 0 : clamp01(blend);
    shown = mood === 'dusk' || b <= 0 ? null : mood === 'midnight' ? midnight : mood === 'boiler' ? boiler : backcloth;
    if (isPainted(mood)) backcloth.set(mood);
    midnight.group.visible = shown === midnight;
    boiler.group.visible = shown === boiler;
    backcloth.group.visible = shown === backcloth;
    slot.visible = b < 1;
    // The water that throws light is the tower's: it goes as the circle takes the court, and no other place has it.
    CAUSTICS.uCausticStrength.value = court.water ? 0 : 1 - b;
    // Cubed, so the circle is slow across the floor and fast out to the sky.
    radius.value = b > 0 ? REVEAL_MAX * b * b * b : -1;
    edgeWidth.value = b > 0 && b < 1 ? Math.max(0.25, radius.value * 0.014) : 0;
    if (mood !== 'dusk') edge.value.set(isPainted(mood) ? BACKCLOTHS[mood].edge : EDGE_COLOR[mood]);
  }

  stage.scene.add(root);
  let cut = createCuts(root);
  // Here, because only now is it certain where the picture is taken from.
  stage.scene.onBeforeRender = (_renderer, _scene, camera) => {
    const at = camera.matrixWorld.elements;
    cut(edgeWidth.value > 0, Math.hypot(at[12]!, at[14]!));
  };
  // Every picture is on the chip before the first frame.
  const { stone, bumps, marble, brass } = surfaces;
  for (const texture of [stone, bumps, marble, brass, water.uniforms.uPuddle.value, caustic, noise]) {
    stage.renderer.initTexture(texture);
  }
  const moods = createMoods(stage, show);
  moods.set('dusk', 0);

  function setPlace(id: PlaceId): void {
    if (id === place.id) return;
    const next = placeOf(id);
    release(court);
    place = next;
    court = next.build(parts);
    slot.add(court.group);
    for (const texture of court.textures ?? []) stage.renderer.initTexture(texture);
    cut = createCuts(root);
    Object.assign(PLACE_LIGHT, next.light);
    moods.again();
  }

  return {
    root,
    get place() {
      return place.id;
    },
    setPlace,
    setMood: moods.set,
    photograph: moods.photograph,
    wetness: (x, z) => (shown ? 0 : (court.water ?? water).wetness(x, z)),
    ripple: (x, z, strength) => (court.water ?? water).ripple(x, z, strength),
    update(dt, now) {
      time.value = now;
      (court.water ?? water).update(dt);
      driftCaustics(CAUSTICS.uCausticDrift.value, now);
      court.update?.(now);
      shown?.update?.(now);
    },
  };
}
