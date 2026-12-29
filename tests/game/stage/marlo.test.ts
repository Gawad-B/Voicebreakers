import { Bone, Object3D, Quaternion, Vector3, type Mesh } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { SFX, sfxFile } from '../../../src/audio/sfxTable';
import { B, RIG_BONES } from '../../../src/characters/bones';
import { BECK as MARLO } from '../../../src/characters/beck';
import { JOINT, LAMP } from '../../../src/characters/marlo/lamp';
import { LAMP_DOWN } from '../../../src/characters/marlo/standing';
import { MeshBuilder } from '../../../src/characters/meshBuilder';
import type { MotionLibrary } from '../../../src/characters/motion';
import { buildRig } from '../../../src/characters/rig';
import type { FighterModel, SfxId } from '../../../src/core/contracts';
import type { MatchState } from '../../../src/core/types';
import { beamYaw, DAZZLE, LAMPLIGHT, litAt, PASSES, STOP } from '../../../src/game/director/marlo';
import { lampBones, lightMaterial, marloProps } from '../../../src/game/props/marlo';
import { ROSTER } from '../../../src/game/roster';
import { marloScenery } from '../../../src/game/scenery/marlo';
import { copyMatch, createMatch } from '../../../src/sim/match';
import type { SimFighter } from '../../../src/sim/state';
import { newMatch } from '../../sim/helpers';

vi.mock('../../../src/characters/model', async (actual) => ({
  ...(await actual<object>()),
  rigOf: (model: { rig: unknown }) => ({ rig: model.rig }),
}));

const stage = ROSTER.marlo;
/** Only their names are wanted: nothing is read. */
const sounds = Object.keys(import.meta.glob('../../../public/sounds/*.flac'));

const standing = (root: Object3D): Object3D[] => {
  const out: Object3D[] = [];
  root.traverse((o) => {
    if ((o as Bone).isBone && o.scale.x > 1e-3 && o.position.y > -30) out.push(o);
  });
  return out;
};

/** The corners a mesh of light has drawn, in the world. */
const corners = (mesh: Object3D): Vector3[] => {
  const { geometry } = mesh as Mesh;
  if (!mesh.visible) return [];
  const at = geometry.getAttribute('position');
  return Array.from({ length: geometry.drawRange.count }, (_, i) => new Vector3().fromBufferAttribute(at, i));
};

/** A stand-in for him: only the bones the lamp is moved by. */
function body() {
  const root = new Object3D();
  const bone = (parent: Object3D, x: number, y: number, z: number): Bone => {
    const b = new Bone();
    b.position.set(x, y, z);
    parent.add(b);
    return b;
  };
  const spine3 = bone(root, 0, 1.3, 0);
  const head = bone(root, 0, 1.6, 0);
  const handR = bone(root, -0.16, 1.02, 0.47);
  const handL = bone(root, 0.13, 0.97, 0.41);
  const arm = bone(spine3, JOINT.x, JOINT.y - 1.3, JOINT.z);
  const lamp = bone(arm, LAMP.x - JOINT.x, LAMP.y - JOINT.y, LAMP.z - JOINT.z);
  const skinBones: Bone[] = [];
  skinBones[RIG_BONES] = arm;
  skinBones[RIG_BONES + 1] = lamp;
  // His bones stand upright here, so at rest nothing is turned.
  const restQuat = Array.from({ length: RIG_BONES }, () => new Quaternion());
  return { root, bones: { spine3, head, handR, handL }, rig: { skinBones, restQuat }, arm, lamp };
}

/** He at (-2, 0, 0) facing the foe at (2, 0, 0). */
function setUp() {
  const model = body();
  model.root.position.set(-2, 0, 0);
  model.root.rotation.y = Math.PI / 2;
  const props = marloProps(model as unknown as FighterModel);
  const s: MatchState = newMatch({ fighters: ['marlo', 'juno'] });
  Object.assign(s.fighters[0], { x: -2, y: 0, z: 0, facing: Math.PI / 2, own: 60, action: 'idle' });
  Object.assign(s.fighters[1], { x: 2, z: 0 });
  s.phase = 'fight';
  const prev = createMatch(s.config);
  const update = (ticks = 1): void => {
    for (let i = 0; i < ticks; i++) {
      copyMatch(s, prev);
      s.tick++;
      model.root.updateMatrixWorld(true);
      props.update(prev, s, 0, 1, 1 / 60);
    }
    model.root.updateMatrixWorld(true);
  };
  const lampAt = (): Vector3 => model.root.worldToLocal(model.lamp.getWorldPosition(new Vector3()));
  const [, light] = props.objects[0]!.children as [Object3D, Object3D, Object3D];
  return { s, model, props, update, lampAt, light };
}

const beam = (s: MatchState, more: object = {}): void => {
  s.projectiles.push({
    id: 1, kind: 'beam', owner: 0, x: -2, y: 1.1, z: 0, dirX: 1, dirY: 0, dirZ: 0, radius: 0.35, reach: 11, tick: 8, returning: false,
    ...more,
  } as unknown as MatchState['projectiles'][number]);
};

describe('the lamp', () => {
  it('is found on his rig among the other bones added to it', () => {
    // Only the shape of the rig matters, so the library stands still.
    const lib = {
      restQuat: Array.from({ length: RIG_BONES }, () => new Quaternion()),
      restPos: Array.from({ length: RIG_BONES }, (_, i) => new Vector3(0, i === B.footL ? 0 : 1, 0)),
    } as unknown as MotionLibrary;
    const root = new Object3D();
    const rig = buildRig(MARLO.proportions, lib, root);
    MARLO.body(new MeshBuilder(), rig);
    root.updateMatrixWorld(true);
    const [arm, lamp] = lampBones(rig.skinBones, rig.bones[B.spine3]!);
    expect(arm.getWorldPosition(new Vector3()).distanceTo(JOINT)).toBeLessThan(1e-4);
    expect(lamp.getWorldPosition(new Vector3()).distanceTo(LAMP)).toBeLessThan(1e-4);
  });

  it('hangs low while he stands, is up at his shoulder on the move, and is put back as built by a reset', () => {
    const t = setUp();
    const built = t.model.lamp.getWorldPosition(new Vector3());
    const hanging = LAMP.clone().sub(JOINT).applyQuaternion(LAMP_DOWN).add(JOINT);
    t.update(60);
    expect(t.lampAt().distanceTo(hanging)).toBeLessThan(0.1);
    t.s.fighters[0].action = 'run';
    t.update(60);
    expect(t.lampAt().distanceTo(LAMP)).toBeLessThan(0.1);
    Object.assign(t.s.fighters[0], { action: 'attack', move: 'special', actionTick: 16 });
    t.update(4);
    expect(t.lampAt().distanceTo(LAMP)).toBeGreaterThan(0.5);
    t.props.reset();
    t.model.root.updateMatrixWorld(true);
    expect(t.model.lamp.getWorldPosition(new Vector3()).distanceTo(built)).toBeLessThan(1e-4);
    expect(t.props.objects[0]!.visible).toBe(false);
  });

  it('forgets with a reset that he stood: the next entrance finds it where the first did', () => {
    const [stood, fresh] = [setUp(), setUp()];
    stood.update(60);
    stood.props.reset();
    Object.assign(fresh.s, { tick: stood.s.tick });
    for (const t of [stood, fresh]) Object.assign(t.s.fighters[0], { action: 'intro', actionTick: 0 });
    for (let tick = 0; tick < 20; tick++) {
      for (const t of [stood, fresh]) {
        t.s.fighters[0].actionTick = tick;
        t.update();
      }
      expect(stood.lampAt().distanceTo(fresh.lampAt()), `${tick}`).toBeLessThan(0.001);
    }
  });

  it('comes to his hands for the special without ever going through his head', () => {
    const t = setUp();
    t.update(4);
    const head = new Vector3(0, 1.69, 0);
    for (let tick = 0; tick <= 58; tick++) {
      Object.assign(t.s.fighters[0], { action: 'attack', move: 'special', actionTick: tick });
      t.update();
      expect(t.lampAt().distanceTo(head)).toBeGreaterThan(0.36);
      if (tick >= 14 && tick <= 42) expect(t.lampAt().distanceTo(t.model.bones.handR.position)).toBeLessThan(0.4);
    }
    expect(t.lampAt().distanceTo(LAMP)).toBeLessThan(0.15);
  });
});

describe('the light in a fight', () => {
  it('lays a patch under him as he rides it, and takes it away the tick he lets go', () => {
    const t = setUp();
    Object.assign(t.s.fighters[0], { action: 'hover', y: 2 });
    t.model.root.position.y = 2;
    t.update(20);
    const floor = corners(t.light).filter((p) => p.y < 0.1);
    expect(floor.length).toBeGreaterThan(50);
    for (const p of floor) expect(Math.hypot(p.x + 2, p.z)).toBeLessThan(1.4);
    t.s.fighters[0].action = 'jump';
    t.update();
    expect(corners(t.light).filter((p) => p.y < 0.1)).toHaveLength(0);
  });

  it('draws the beam as long and as wide as the rules have it, and lets it die in four ticks', () => {
    const t = setUp();
    Object.assign(t.s.fighters[0], { action: 'attack', move: 'special', actionTick: 20 });
    beam(t.s);
    t.update(6);
    const far = corners(t.light).filter((p) => p.x > 0);
    expect(Math.max(...far.map((p) => p.x))).toBeGreaterThan(8.9);
    expect(Math.max(...far.map((p) => p.x))).toBeLessThan(9.6);
    for (const p of far) expect(Math.hypot(p.y - 1.1, p.z)).toBeLessThan(0.45);
    t.s.projectiles.length = 0;
    Object.assign(t.s.fighters[0], { action: 'idle', move: null });
    t.update(5);
    expect(corners(t.light).filter((p) => p.x > 0)).toHaveLength(0);
  });

  it('puts a thin line on the floor before the beam comes', () => {
    const t = setUp();
    Object.assign(t.s.fighters[0], { action: 'attack', move: 'special', actionTick: 4 });
    t.update(2);
    expect(corners(t.light).filter((p) => p.y < 0.1)).toHaveLength(0);
    t.s.fighters[0].actionTick = 14;
    t.update(2);
    const line = corners(t.light).filter((p) => p.y < 0.1);
    expect(Math.max(...line.map((p) => p.x))).toBeCloseTo(9, 1);
    for (const p of line) expect(Math.abs(p.z)).toBeLessThan(0.1);
  });

  it('moves the knot of two beams toward whoever is behind in presses', () => {
    const knot = (mine: number, theirs: number): number => {
      const t = setUp();
      Object.assign(t.s.fighters[0], { action: 'attack', move: 'special', actionTick: 16 });
      (t.s.fighters[0] as SimFighter).memA = mine;
      (t.s.fighters[1] as SimFighter).memA = theirs;
      beam(t.s, { reach: 2, returning: true });
      t.update(40);
      return Math.max(...corners(t.light).filter((p) => p.y > 0.8 && p.y < 1.4 && Math.abs(p.z) < 0.05).map((p) => p.x));
    };
    expect(knot(5, 2)).toBeGreaterThan(knot(2, 2) + 0.5);
    expect(knot(2, 5)).toBeLessThan(knot(2, 2) - 0.5);
  });

  it('goes dull when the oil is gone', () => {
    const t = setUp();
    const shade = t.props.objects[0]!.children[2]!;
    t.s.fighters[0].own = 100;
    t.update(30);
    expect(corners(shade)).toHaveLength(0);
    t.s.fighters[0].own = 0;
    t.update(30);
    expect(corners(shade).length).toBeGreaterThan(20);
  });

  it('keeps to its limits', () => {
    const t = setUp();
    expect(t.props.triangles).toBeLessThanOrEqual(6000);
    expect(t.props.draws).toBeLessThanOrEqual(3);
    expect(t.props.bones).toBeLessThanOrEqual(48);
    t.props.dispose();
  });
});

describe('the gallery', () => {
  const shown = (gallery: ReturnType<typeof marloScenery>): boolean[] => gallery.root.children.slice(1).map((c) => c.visible);

  it('has nothing standing when it starts and after a reset', () => {
    const gallery = marloScenery();
    gallery.update(0, 1 / 60);
    expect(standing(gallery.root)).toHaveLength(0);
    expect(shown(gallery)).toEqual([false, false]);
    for (const tick of [200, 361]) {
      gallery.update(tick, 1 / 60);
      expect(standing(gallery.root).length).toBeGreaterThan(3);
      expect(shown(gallery)).toEqual([true, true]);
    }
    gallery.reset();
    expect(standing(gallery.root)).toHaveLength(0);
    expect(shown(gallery)).toEqual([false, false]);
    gallery.dispose();
  });

  it('keeps to its limits at its busiest', () => {
    const gallery = marloScenery();
    expect(gallery.triangles).toBeLessThanOrEqual(30_000);
    expect(gallery.draws).toBeLessThanOrEqual(4);
    expect(gallery.bones).toBeLessThanOrEqual(48);
    const light = gallery.root.children[2] as Mesh;
    let most = 0;
    for (let tick = 0; tick < LAMPLIGHT.duration; tick++) {
      gallery.update(tick, 1 / 60);
      most = Math.max(most, light.geometry.drawRange.count);
    }
    // Under what it can hold, so that nothing was left out.
    expect(most).toBeLessThan(2600 * 3 - 3);
    gallery.dispose();
  });

  it('brings the light over the foe at most three times in any second', () => {
    const rises: number[] = [];
    for (let tick = 1; tick < LAMPLIGHT.duration; tick++) if (litAt(tick - 1) < 0.5 && litAt(tick) >= 0.5) rises.push(tick);
    for (let i = 3; i < rises.length; i++) expect(rises[i]! - rises[i - 3]!).toBeGreaterThan(60);
    for (const at of PASSES) {
      expect(litAt(at)).toBe(1);
      expect(Math.cos(beamYaw(at))).toBeCloseTo(1, 5);
    }
    expect(beamYaw(STOP)).toBe(0);
  });
});

describe("Marlo's cues", () => {
  it('each have a sound that exists', () => {
    const used = new Set<SfxId>();
    for (const sfx of [stage.specialSfx, stage.perfect.sfx, stage.dash.sfx]) if (sfx) used.add(sfx);
    for (const cue of Object.values(stage.cues ?? {})) if (cue.sfx) used.add(cue.sfx);
    for (const beat of [...LAMPLIGHT.beats, ...DAZZLE.beats]) if (beat.sfx) used.add(beat.sfx);
    for (const id of used) {
      for (let take = 0; take < SFX[id].takes; take++) expect(sounds).toContain(`../../../public${sfxFile(id, take)}`);
    }
  });
});

it('draws light with the program that cuts nothing, since the arena switches only its own', () => {
  for (const mode of ['add', 'multiply'] as const) expect(lightMaterial(mode).defines['CUT']).toBe(0);
});
