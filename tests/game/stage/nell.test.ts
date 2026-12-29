import { Bone, Object3D, Vector3, type Mesh } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { SFX, sfxFile } from '../../../src/audio/sfxTable';
import { RIG_BONES } from '../../../src/characters/bones';
import { THIMBLE as NELL } from '../../../src/characters/thimble';
import type { FighterModel, SfxId } from '../../../src/core/contracts';
import type { MatchState } from '../../../src/core/types';
import { curtainAt, PHANTOM } from '../../../src/game/director/nell';
import { nellProps, puppetBones } from '../../../src/game/props/nell';
import { ROSTER } from '../../../src/game/roster';
import { nellScenery } from '../../../src/game/scenery/nell';
import { copyMatch, createMatch } from '../../../src/sim/match';
import type { SimFighter } from '../../../src/sim/state';
import { DOUBLE_TICKS } from '../../../src/sim/traits/nell';
import { newMatch } from '../../sim/helpers';

vi.mock('../../../src/characters/model', async (actual) => ({
  ...(await actual<object>()),
  rigOf: (model: { rig: unknown }) => ({ rig: model.rig }),
}));

const stage = ROSTER.nell;
/** Only their names are wanted: nothing is read. */
const sounds = Object.keys(import.meta.glob('../../../public/sounds/*.flac'));

/** The parts that are there: a part not yet come has no size. */
const standing = (root: Object3D): Object3D[] => {
  const out: Object3D[] = [];
  root.traverse((o) => {
    if ((o as Bone).isBone && o.scale.x > 1e-3 && o.scale.y > 1e-3) out.push(o);
  });
  return out;
};

/** A stand-in for her: only the bones the props read and turn. */
function body() {
  const root = new Object3D();
  const bone = (parent: Object3D, x: number, y: number, z: number): Bone => {
    const b = new Bone();
    b.position.set(x, y, z);
    parent.add(b);
    return b;
  };
  const hips = bone(root, 0, 0.8, 0);
  const head = bone(root, 0, 1.3, 0);
  const handL = bone(root, 0.25, 1.0, 0.2);
  const handR = bone(root, -0.25, 1.0, 0.2);
  const heron = bone(handL, 0, 0, 0);
  const dog = bone(handR, 0, 0, 0);
  const skinBones: Bone[] = [];
  skinBones[RIG_BONES] = heron;
  skinBones[RIG_BONES + 1] = dog;
  return { root, bones: { hips, head, handL, handR }, rig: { skinBones }, heron, dog };
}

/** She at (-2, 0, 0) facing the foe at (2, 0, 0). */
function setUp() {
  const model = body();
  model.root.position.set(-2, 0, 0);
  model.root.rotation.y = Math.PI / 2;
  const props = nellProps(model as unknown as FighterModel);
  const s: MatchState = newMatch({ fighters: ['nell', 'juno'] });
  Object.assign(s.fighters[0], { x: -2, y: 0, z: 0, facing: Math.PI / 2, action: 'idle' });
  Object.assign(s.fighters[1], { x: 2, z: 0 });
  s.phase = 'fight';
  const prev = createMatch(s.config);
  const update = (ticks = 1): void => {
    for (let i = 0; i < ticks; i++) {
      copyMatch(s, prev);
      s.tick++;
      const me = s.fighters[0];
      if (me.doubleTicks > 0) me.doubleTicks--;
      model.root.updateMatrixWorld(true);
      props.update(prev, s, 0, 1, 1 / 60);
    }
    model.root.updateMatrixWorld(true);
  };
  const root = props.objects[0]!;
  const kit = root.children[0]!;
  /** The parts in the order they are built: her legs, her body, the wooden foot, two turning cards, the dog, the heron. */
  const part = (): Bone[] => {
    const out: Bone[] = [];
    kit.traverse((o) => {
      if ((o as Bone).isBone) out.push(o as Bone);
    });
    return out;
  };
  const up = (i: number): boolean => root.visible && part()[i]!.scale.x > 1e-3;
  const put = (x: number, ticks = DOUBLE_TICKS): void => {
    Object.assign(s.fighters[0], { doubleX: x, doubleZ: 0, doubleFacing: Math.PI / 2, doubleTicks: ticks + 1 });
  };
  return { s, model, props, update, part, up, put, root };
}

describe('the puppets', () => {
  it('are found on her hands, the heron on the left and the dog on the right', () => {
    const model = body();
    const [heron, dog] = puppetBones(model.rig.skinBones, model.bones.handL, model.bones.handR);
    expect(heron).toBe(model.heron);
    expect(dog).toBe(model.dog);
    expect(NELL.proportions).toBeDefined();
  });
});

describe('the double', () => {
  it('stands where the rules have it and is not there without them', () => {
    const { s, update, up, put, part, root } = setUp();
    update();
    expect(root.visible).toBe(false);
    put(1.5);
    update(20);
    expect(up(0) && up(1) && up(2)).toBe(true);
    const at = part()[0]!.getWorldPosition(new Vector3());
    expect(Math.hypot(at.x - 1.5, at.z)).toBeLessThan(0.05);
    expect(s.fighters[0].doubleTicks).toBeGreaterThan(0);
  });

  it('falls when its time is up and is then gone', () => {
    const { update, up, put } = setUp();
    put(1.5, 3);
    update(8);
    expect(up(1)).toBe(true);
    update(40);
    expect(up(1)).toBe(false);
  });

  it('hangs in two on whoever struck it for as long as that one is caught, then is gone', () => {
    const { s, update, up, put, part } = setUp();
    put(0.5);
    update(20);
    s.fighters[0].doubleTicks = 0;
    (s.fighters[1] as SimFighter).caught = 14;
    update(10);
    const torso = part()[1]!.getWorldPosition(new Vector3());
    expect(up(1)).toBe(true);
    expect(torso.y).toBeGreaterThan(0.6);
    expect(torso.x).toBeGreaterThan(0.5);
    (s.fighters[1] as SimFighter).caught = 0;
    update(30);
    expect(up(0) || up(1)).toBe(false);
  });

  it('is taken away by the ultimate without a fall', () => {
    const { s, update, up, put } = setUp();
    put(1.5);
    update(20);
    s.phase = 'ultOpener';
    s.fighters[0].doubleTicks = 0;
    update();
    expect(up(0) || up(1)).toBe(false);
  });

  it('stays when a round is lost by the other, and only the state takes it away', () => {
    const { s, update, up, put } = setUp();
    put(1.5);
    update(20);
    s.round++;
    s.fighters[1].fallen = 30;
    update(5);
    expect(up(1)).toBe(true);
  });

  it('turns a card at both places as the two change them, and never shows two of her', () => {
    const { s, update, up, put } = setUp();
    put(1.5);
    update(20);
    Object.assign(s.fighters[0], { x: 1.5, doubleX: -2, action: 'slip', actionTick: 4 });
    update();
    expect(up(3)).toBe(true);
    expect(up(4)).toBe(true);
    update(10);
    expect(up(3) || up(4)).toBe(false);
    expect(up(1)).toBe(true);
  });

  it('forgets everything on reset', () => {
    const { props, update, put, part, root } = setUp();
    put(1.5);
    update(20);
    props.reset();
    expect(root.visible).toBe(false);
    expect(standing(root)).toEqual([]);
    expect(part().length).toBeGreaterThan(0);
  });
});

describe('the theatre', () => {
  it('starts and ends with nothing standing', () => {
    const scenery = nellScenery();
    scenery.reset();
    expect(standing(scenery.root)).toEqual([]);
    scenery.update(0, 1 / 60);
    expect(standing(scenery.root)).toEqual([]);
    scenery.update(200, 1 / 60);
    expect(standing(scenery.root).length).toBeGreaterThan(8);
    scenery.update(PHANTOM.duration, 1 / 60);
    // Only the last scrap may still be settling, and it has no size by now.
    expect(standing(scenery.root)).toEqual([]);
    scenery.update(200, 1 / 60);
    scenery.reset();
    expect(standing(scenery.root)).toEqual([]);
    scenery.dispose();
  });

  it('closes its curtain between the acts and opens it on the scissors', () => {
    expect(curtainAt(100)).toBe(0);
    for (const tick of [183, 237, 300]) expect(curtainAt(tick)).toBe(1);
    expect(curtainAt(345)).toBe(0);
  });

  it('raises her scissors from below the floor, shuts them on the blow and takes them away', () => {
    const scenery = nellScenery();
    const parts: Bone[] = [];
    scenery.root.traverse((o) => {
      if ((o as Bone).isBone) parts.push(o as Bone);
    });
    // The two halves are built after the heron, before the strips.
    const [left, right] = parts.slice(24, 26) as [Bone, Bone];
    const at = (tick: number): void => scenery.update(tick, 1 / 60);
    const apart = (): number => Math.abs(new Vector3(0, 1, 0).applyQuaternion(left.quaternion)
      .angleTo(new Vector3(0, 1, 0).applyQuaternion(right.quaternion)));
    at(326);
    expect(left.scale.x).toBeGreaterThan(0.5);
    expect(left.position.y).toBeLessThan(-3);
    expect(apart()).toBeGreaterThan(1);
    at(350);
    expect(left.position.y).toBeGreaterThan(1.5);
    at(360);
    expect(apart()).toBeLessThan(0.1);
    at(380);
    expect(left.scale.x).toBeLessThan(1e-3);
    at(PHANTOM.duration);
    expect(right.scale.x).toBeLessThan(1e-3);
    scenery.dispose();
  });

  it('keeps the limits', () => {
    const scenery = nellScenery();
    expect(scenery.triangles).toBeLessThanOrEqual(30000);
    expect(scenery.draws).toBeLessThanOrEqual(4);
    expect(scenery.bones).toBeLessThanOrEqual(48);
    scenery.dispose();
    const { props } = setUp();
    const { triangles, draws, bones } = props as ReturnType<typeof nellProps>;
    expect(triangles).toBeLessThanOrEqual(6000);
    expect(draws).toBeLessThanOrEqual(3);
    expect(bones).toBeLessThanOrEqual(48);
  });

  it('keeps its corners inside what it was given', () => {
    const scenery = nellScenery();
    // The two meshes of light are filled afresh every tick.
    for (let tick = 0; tick <= PHANTOM.duration; tick++) scenery.update(tick, 1 / 60);
    scenery.root.traverse((o) => {
      const { geometry, isMesh } = o as Mesh;
      if (isMesh) expect(geometry.drawRange.count === Infinity || geometry.drawRange.count <= geometry.getAttribute('position').count).toBe(true);
    });
    scenery.dispose();
  });
});

describe('her cues', () => {
  it('name only sounds there are', () => {
    const named: SfxId[] = [
      ...Object.values(stage.cues ?? {}).flatMap((cue) => (cue?.sfx ? [cue.sfx] : [])),
      stage.perfect.sfx, stage.dash.sfx,
      ...[stage.ult, stage.weakUlt].flatMap((t) => t.beats.flatMap((beat) => (beat.sfx ? [beat.sfx] : []))),
    ];
    for (const id of named) {
      expect(SFX[id], id).toBeDefined();
      expect(sounds.some((path) => path.endsWith(sfxFile(id, 0).split('/').pop()!)), id).toBe(true);
    }
  });
});
