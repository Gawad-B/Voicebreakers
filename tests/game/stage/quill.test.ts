import { Object3D, Vector3, type Bone } from 'three';
import { describe, expect, it } from 'vitest';
import { SFX, sfxFile } from '../../../src/audio/sfxTable';
import type { FighterModel, SfxId } from '../../../src/core/contracts';
import type { MatchState, ProjectileState } from '../../../src/core/types';
import { BURSTS, HANABI, KITE_DIVE } from '../../../src/game/director/quill';
import { shotAt, type ShotSample } from '../../../src/game/director/sample';
import { quillProps } from '../../../src/game/props/quill';
import { ROSTER } from '../../../src/game/roster';
import { KITE_COUNT, quillScenery } from '../../../src/game/scenery/quill';
import { copyMatch, createMatch } from '../../../src/sim/match';
import type { SimFighter } from '../../../src/sim/state';
import { KITE_BACK_TICKS } from '../../../src/sim/traits/quill';
import { newMatch } from '../../sim/helpers';

const stage = ROSTER.quill;
/** Only their names are wanted: nothing is read. */
const sounds = Object.keys(import.meta.glob('../../../public/sounds/*.flac'));

/** The bones of the parts that are there to be seen: hidden ones are next to nothing and far under the floor. */
const standing = (root: Object3D): Bone[] => {
  const out: Bone[] = [];
  root.traverse((o) => {
    if ((o as Bone).isBone && Math.max(o.scale.x, o.scale.y) > 1e-3 && o.position.y > -30) out.push(o as Bone);
  });
  return out;
};

/** Quill at (-2, 0, 0) facing the foe at (2, 0, 0), and the things they bring. */
function setUp() {
  const bones = { handR: new Object3D(), head: new Object3D() };
  const model = { root: new Object3D(), bones };
  model.root.position.set(-2, 0, 0);
  model.root.rotation.y = Math.PI / 2;
  bones.handR.position.set(-1.7, 1, 0.3);
  bones.head.position.set(-2, 1.45, 0);
  const props = quillProps(model as unknown as FighterModel);
  const s: MatchState = newMatch({ fighters: ['quill', 'juno'] });
  Object.assign(s.fighters[0], { x: -2, y: 0, z: 0, facing: Math.PI / 2, action: 'idle', actionTick: 40 });
  Object.assign(s.fighters[1], { x: 2, z: 0 });
  const me = s.fighters[0] as SimFighter;
  me.memA = me.memB = me.memC = 0;
  const prev = createMatch(s.config);
  const root = props.objects[0]!;
  /** The kites that are there, teal then coral. */
  const update = (ticks = 1): (Bone | null)[] => {
    for (let i = 0; i < ticks; i++) {
      copyMatch(s, prev);
      s.tick++;
      props.update(prev, s, 0, 1, 1 / 60);
    }
    const there = root.visible ? standing(root) : [];
    const all = (root.children.find((o) => (o as { isSkinnedMesh?: boolean }).isSkinnedMesh) as unknown as { skeleton: { bones: Bone[] } }).skeleton.bones;
    return [all[0]!, all[1]!].map((b) => (there.includes(b) ? b : null));
  };
  const fly = (id: number, tick: number, x: number): void => {
    s.projectiles.push({
      id, kind: 'kite', owner: 0, x, y: 1.4, z: 0, dirX: 1, dirY: 0, dirZ: 0, reach: x + 2, tick, returning: false,
    } as ProjectileState);
  };
  return { s, me, model, props, update, fly };
}

describe("Quill's kites in a fight", () => {
  it('keeps one beside each shoulder, at arm\'s length and up', () => {
    const t = setUp();
    const [teal, coral] = t.update(30);
    for (const kite of [teal!, coral!]) {
      expect(kite.position.y).toBeGreaterThan(1.4);
      expect(Math.hypot(kite.position.x + 2, kite.position.z)).toBeGreaterThan(0.6);
      expect(Math.hypot(kite.position.x + 2, kite.position.z)).toBeLessThan(1.2);
    }
    expect(teal!.position.z * coral!.position.z).toBeLessThan(0);
  });

  it('is the shot while it flies, sails off and away, and comes back before it is ready', () => {
    const t = setUp();
    t.update(30);
    t.me.memA = KITE_BACK_TICKS - 6;
    t.fly(1, 6, 1.5);
    const [teal, coral] = t.update();
    expect(teal!.position.x).toBeCloseTo(1.5, 1);
    expect(teal!.position.y).toBeCloseTo(1.4, 1);
    expect(coral!.position.x).toBeLessThan(0);
    t.s.projectiles.length = 0;
    t.me.memA = 180;
    expect(t.update(40)[0]).toBeNull();
    t.me.memA = 8;
    const back = t.update()[0]!;
    expect(back.position.y).toBeGreaterThan(2);
    t.me.memA = 0;
    expect(t.update(40)[0]!.position.y).toBeLessThan(2);
  });

  it('never flies the same kite for both shots, the older being the one whose clock has run longer', () => {
    const t = setUp();
    t.update(30);
    Object.assign(t.me, { memA: KITE_BACK_TICKS - 29, memB: KITE_BACK_TICKS - 9 });
    t.fly(1, 29, 3);
    t.fly(2, 9, 0);
    const [teal, coral] = t.update();
    expect(teal!.position.x).toBeCloseTo(3, 1);
    expect(coral!.position.x).toBeCloseTo(0, 1);
  });

  it('whips both home at once on a perfect guard', () => {
    const t = setUp();
    t.update(30);
    Object.assign(t.me, { memA: 100, memB: 120 });
    expect(t.update(40)).toEqual([null, null]);
    t.me.memA = t.me.memB = 0;
    for (const kite of t.update(10)) expect(Math.hypot(kite!.position.x + 2, kite!.position.z)).toBeLessThan(1.2);
  });

  it('flies them as a sail over the hands in a glide, and one under the foot at the second jump', () => {
    const t = setUp();
    t.update(30);
    t.me.action = 'glide';
    t.me.y = 1;
    for (const kite of t.update(40)) {
      expect(kite!.position.y).toBeGreaterThan(3);
      expect(Math.hypot(kite!.position.x + 2, kite!.position.z)).toBeLessThan(0.4);
    }
    Object.assign(t.me, { action: 'jump', actionTick: 2, memC: 1 });
    expect(t.update()[0]!.position.y).toBeLessThan(1);
  });

  it.each(['held', 'down', 'getup', 'lose'] as const)('folds them away when %s', (action) => {
    const t = setUp();
    t.update(30);
    t.me.action = action;
    expect(t.update(40)).toEqual([null, null]);
    expect(t.props.objects[0]!.visible).toBe(false);
  });

  it('brings them to the hand on a win', () => {
    const t = setUp();
    t.update(30);
    Object.assign(t.me, { action: 'win', actionTick: 60 });
    for (const kite of t.update(40)) expect(Math.hypot(kite!.position.x + 1.7, kite!.position.z - 0.3)).toBeLessThan(0.5);
  });

  it('has nothing of them over the one the ultimate is done to, nor after a reset', () => {
    const t = setUp();
    t.update(30);
    t.props.cinematic!('victimAir', 0.1, 1 / 60);
    expect(t.props.objects[0]!.visible).toBe(false);
    t.update(5);
    t.props.reset();
    expect(standing(t.props.objects[0]!)).toHaveLength(0);
    expect(t.props.objects[0]!.visible).toBe(false);
    t.props.dispose();
  });

  it('keeps to its limits', () => {
    const t = setUp();
    expect(t.props.triangles).toBeLessThanOrEqual(6000);
    expect(t.props.draws).toBeLessThanOrEqual(3);
    expect(t.props.bones).toBeLessThanOrEqual(48);
    t.props.dispose();
  });
});

describe('the night of the kites', () => {
  it('has nothing standing when it starts and after a reset', () => {
    const night = quillScenery();
    night.update(0, 1 / 60);
    expect(standing(night.root)).toHaveLength(0);
    night.update(100, 1 / 60);
    expect(standing(night.root).length).toBeGreaterThan(60);
    night.reset();
    expect(standing(night.root)).toHaveLength(0);
    night.dispose();
  });

  it('keeps to its limits', () => {
    const night = quillScenery();
    expect(night.triangles).toBeLessThanOrEqual(30_000);
    expect(night.draws).toBeLessThanOrEqual(4);
    expect(night.bones).toBeLessThanOrEqual(48);
    night.dispose();
  });

  it.each([[0, 0, 0], [0, -14, 0], [12, 3, Math.PI / 2], [-9, -9, 2.4]])(
    'from (%f, %f) puts no kite within 3 m of the camera at any tick', (x, z, yaw) => {
      const night = quillScenery();
      night.root.position.set(x, 0, z);
      night.root.rotation.y = yaw;
      const kites: Bone[] = [];
      night.root.traverse((o) => {
        const bones = (o as unknown as { skeleton?: { bones: Bone[] } }).skeleton?.bones;
        if (bones && kites.length < KITE_COUNT) kites.push(...bones.filter((_, i) => i % 3 === 0));
      });
      const shot: ShotSample = { eye: [0, 0, 0], look: [0, 0, 0], fov: 0, roll: 0 };
      const eye = new Vector3();
      const near: string[] = [];
      for (let tick = 0; tick < HANABI.duration; tick++) {
        night.update(tick, 1 / 60);
        shotAt(HANABI.shots, tick, shot);
        eye.set(-shot.eye[1], shot.eye[2], shot.eye[0]);
        for (const [k, kite] of kites.entries()) {
          if (kite.position.y > -30 && kite.scale.x > 0.02 && kite.position.distanceTo(eye) < 3) near.push(`tick ${tick}, kite ${k}`);
        }
      }
      expect(near).toEqual([]);
      night.dispose();
    });
});

describe('the two ultimates', () => {
  it('bursts thirty kites less the stair, one firework each', () => {
    expect(BURSTS.length).toBeLessThanOrEqual(KITE_COUNT - 11);
    const fired = HANABI.beats.filter((b) => b.fx === 'firework' && b.at >= 360 && b.at < 396);
    expect(fired).toHaveLength(BURSTS.length);
  });

  it('lands the blow on the foe at 360 and at 90', () => {
    expect(HANABI.beats.find((b) => b.sfx === 'ultBoom' && b.rate === undefined)!.at).toBe(360);
    expect(KITE_DIVE.beats.find((b) => b.sfx === 'ultBoom' && b.rate === undefined)!.at).toBe(90);
  });

  it('asks only for sounds that are there', () => {
    const asked = new Set<SfxId>();
    for (const sfx of [stage.specialSfx, stage.perfect.sfx, stage.dash.sfx]) if (sfx) asked.add(sfx);
    for (const cue of Object.values(stage.cues ?? {})) if (cue.sfx) asked.add(cue.sfx);
    for (const beat of [...HANABI.beats, ...KITE_DIVE.beats]) if (beat.sfx) asked.add(beat.sfx);
    for (const id of asked) {
      for (let take = 0; take < SFX[id].takes; take++) expect(sounds).toContain(`../../../public${sfxFile(id, take)}`);
    }
  });
});
