import { Object3D, Vector3, type Bone, type SkinnedMesh } from 'three';
import { describe, expect, it } from 'vitest';
import { SFX, sfxFile } from '../../../src/audio/sfxTable';
import type { ArenaView, FighterModel, Fx, FxKind, SfxId } from '../../../src/core/contracts';
import type { MatchState } from '../../../src/core/types';
import { HARVEST } from '../../../src/game/director/ibo';
import { placeAt, shotAt, type ShotSample } from '../../../src/game/director/sample';
import { createEffects } from '../../../src/game/effects';
import { iboProps } from '../../../src/game/props/ibo';
import { ROSTER } from '../../../src/game/roster';
import { iboScenery } from '../../../src/game/scenery/ibo';
import type { Sound } from '../../../src/game/sound';
import { copyMatch, createMatch } from '../../../src/sim/match';
import { newMatch } from '../../sim/helpers';
import { fakeCast } from '../fakeCast';

const stage = ROSTER.ibo;
/** Only their names are wanted: nothing is read. */
const sounds = Object.keys(import.meta.glob('../../../public/sounds/*.flac'));

/** The bones of the parts that are there to be seen: hidden ones are next to nothing and far under the floor. */
const standing = (root: Object3D): Bone[] => {
  const out: Bone[] = [];
  root.traverse((o) => {
    if ((o as Bone).isBone && o.scale.x > 1e-3 && o.position.y > -30) out.push(o as Bone);
  });
  return out;
};

const meshes = (root: Object3D): SkinnedMesh[] => {
  const out: SkinnedMesh[] = [];
  root.traverse((o) => {
    if ((o as SkinnedMesh).isSkinnedMesh) out.push(o as SkinnedMesh);
  });
  return out;
};

/** He at (-2, 0, 0) facing the foe at (2, 0, 0), and the things he brings. */
function setUp() {
  const model = { root: new Object3D(), weaponBase: new Object3D() };
  model.weaponBase.position.set(-1.8, 1.2, 0);
  const props = iboProps(model as unknown as FighterModel);
  const s: MatchState = newMatch({ fighters: ['ibo', 'juno'] });
  Object.assign(s.fighters[0], { x: -2, z: 0, facing: Math.PI / 2 });
  Object.assign(s.fighters[1], { x: 2, z: 0 });
  const prev = createMatch(s.config);
  const update = (): Bone[] => {
    copyMatch(s, prev);
    props.update(prev, s, 0, 1, 1 / 60);
    return props.objects[0]!.visible ? standing(props.objects[0]!) : [];
  };
  return { s, model, props, update };
}

const root = (s: MatchState, reach: number): void => {
  s.projectiles.push({
    id: 1, kind: 'root', owner: 0, x: -2 + reach, y: 0.2, z: 0, dirX: 1, dirY: 0, dirZ: 0, reach,
  } as MatchState['projectiles'][number]);
};

describe("Ibo's things in a fight", () => {
  it('brings nothing until the rules have something', () => {
    expect(setUp().update()).toHaveLength(0);
  });

  it('lays the long root from his fist to where the shot is, never higher than can be jumped, and takes it back', () => {
    const t = setUp();
    root(t.s, 4);
    const out = t.update();
    const xs = out.map((b) => b.position.x);
    expect(Math.min(...xs)).toBeLessThan(-1);
    expect(Math.max(...xs)).toBeCloseTo(2, 0);
    for (const b of out) expect(b.position.y + b.scale.x).toBeLessThanOrEqual(0.45);
    t.s.projectiles.length = 0;
    expect(t.update()).toHaveLength(0);
  });

  it('turns one seed about the foe for each the rules count', () => {
    const t = setUp();
    for (const n of [1, 3, 0]) {
      t.s.fighters[1].seeds = n;
      // A new one is let go by his hand and takes a moment to get there.
      t.update();
      t.s.tick += 60;
      const out = t.update();
      expect(out).toHaveLength(n);
      for (const b of out) expect(Math.hypot(b.position.x - 2, b.position.z)).toBeCloseTo(0.6, 1);
    }
  });

  it('holds the feet while the foe is rooted and lets go after', () => {
    const t = setUp();
    t.s.fighters[1].rooted = 12;
    t.update();
    t.s.tick += 4;
    t.s.fighters[1].rooted = 8;
    const held = t.update();
    expect(held.length).toBeGreaterThan(10);
    for (const b of held) expect(Math.hypot(b.position.x - 2, b.position.z)).toBeLessThan(0.8);
    t.s.fighters[1].rooted = 0;
    t.update();
    t.s.tick += 8;
    expect(t.update()).toHaveLength(0);
  });

  it('puts an apple in his hand once he has picked it, and none when he loses', () => {
    const t = setUp();
    Object.assign(t.s.fighters[0], { action: 'win', actionTick: 4 });
    expect(t.update()).toHaveLength(0);
    t.s.fighters[0].actionTick = 30;
    expect(t.update()).toHaveLength(1);
    t.s.fighters[0].action = 'lose';
    expect(t.update()).toHaveLength(0);
  });

  it('is gone on reset, and keeps to its limits', () => {
    const t = setUp();
    root(t.s, 4);
    t.s.fighters[1].seeds = 3;
    t.update();
    t.props.reset();
    expect(standing(t.props.objects[0]!)).toHaveLength(0);
    expect(t.props.triangles).toBeLessThanOrEqual(6000);
    expect(t.props.draws).toBeLessThanOrEqual(3);
    expect(t.props.bones).toBeLessThanOrEqual(48);
    t.props.dispose();
  });
});

describe('the orchard', () => {
  it('has nothing standing when it starts and after a reset', () => {
    const orchard = iboScenery();
    orchard.update(0, 1 / 60);
    expect(standing(orchard.root)).toHaveLength(0);
    orchard.update(330, 1 / 60);
    expect(standing(orchard.root).length).toBeGreaterThan(30);
    orchard.reset();
    expect(standing(orchard.root)).toHaveLength(0);
    orchard.dispose();
  });

  it('keeps to its limits', () => {
    const orchard = iboScenery();
    expect(orchard.triangles).toBeLessThanOrEqual(30_000);
    expect(orchard.draws).toBeLessThanOrEqual(4);
    expect(orchard.bones).toBeLessThanOrEqual(48);
    orchard.dispose();
  });

  it.each([[0, 0, 0], [0, -14, 0], [12, 3, Math.PI / 2], [-9, -9, 2.4]])(
    'from (%f, %f) puts no trunk between the camera and the foe', (x, z, yaw) => {
      const orchard = iboScenery();
      orchard.root.position.set(x, 0, z);
      orchard.root.rotation.y = yaw;
      const trunks = meshes(orchard.root)[0]!.skeleton.bones.slice(0, 13);
      const who = { f: 0, r: 0, u: 0, yaw: 0 };
      const blocked: string[] = [];
      for (const shot of HARVEST.shots) {
        for (const tick of [shot.from + 1, shot.to - 1]) {
          const s = (tick - shot.from) / (shot.to - shot.from);
          const a = shot.eye;
          const b = shot.eyeEnd ?? shot.eye;
          orchard.update(tick, 1 / 60);
          placeAt(HARVEST.victimPath, tick, who);
          const eye = [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s] as const;
          const [df, dr] = [who.f - eye[0], who.r - eye[1]];
          const far = Math.hypot(df, dr);
          for (const [k, trunk] of trunks.entries()) {
            if (trunk.scale.x < 0.3 || trunk.position.y < -1) continue;
            const [f, r] = [trunk.position.z, -trunk.position.x];
            const along = ((f - eye[0]) * df + (r - eye[1]) * dr) / far;
            const aside = Math.abs((f - eye[0]) * dr - (r - eye[1]) * df) / far;
            // From 350 the camera is on his hands, and then on the shut trunks.
            if (tick < 350 && along > 0 && along < far - 0.9 && aside < 0.3) blocked.push(`tick ${tick}, trunk ${k}`);
          }
        }
      }
      expect(blocked).toEqual([]);
      orchard.dispose();
    });
});

describe('the orchard before the camera', () => {
  it.each([[0, -3, 0], [0, -14, 0], [12, 3, Math.PI / 2], [-9, -9, 2.4]])(
    'from (%f, %f) puts no crown and no apple within 3 m of it at any tick', (x, z, yaw) => {
      const orchard = iboScenery();
      orchard.root.position.set(x, 0, z);
      orchard.root.rotation.y = yaw;
      const green = meshes(orchard.root).map((m) => m.skeleton).at(-1)!.bones;
      const shot: ShotSample = { eye: [0, 0, 0], look: [0, 0, 0], fov: 0, roll: 0 };
      const near: string[] = [];
      for (let tick = 0; tick < HARVEST.duration; tick += 2) {
        orchard.update(tick, 1 / 60);
        shotAt(HARVEST.shots, tick, shot);
        for (const [k, bone] of green.entries()) {
          if (bone.position.y < -30) continue;
          // The first nine are crowns, flat and round: 1.9 m out and 0.9 m up and down at size 1. The rest are apples.
          const crown = k < 9;
          const size = bone.scale.x;
          if (size < (crown ? 0.05 : 0.03)) continue;
          const [f, r, u] = shot.eye;
          // What is behind the camera is not in the picture.
          const ahead = (bone.position.z - f) * (shot.look[0] - f) + (-bone.position.x - r) * (shot.look[1] - r)
            + (bone.position.y - u) * (shot.look[2] - u);
          if (ahead <= 0) continue;
          const far = Math.hypot(
            Math.max(0, Math.hypot(bone.position.z - f, -bone.position.x - r) - (crown ? 1.9 : 1) * size),
            Math.max(0, Math.abs(bone.position.y - u) - (crown ? 0.9 : 1) * size));
          if (far < 3) near.push(`tick ${tick}, ${k}: ${far.toFixed(1)}`);
        }
      }
      expect(near.slice(0, 12)).toEqual([]);
      orchard.dispose();
    });
});

describe("Ibo's cues", () => {
  it('each have a sound that exists', () => {
    const used = new Set<SfxId>();
    for (const sfx of [stage.specialSfx, stage.perfect.sfx, stage.dash.sfx]) if (sfx) used.add(sfx);
    for (const cue of Object.values(stage.cues ?? {})) if (cue.sfx) used.add(cue.sfx);
    for (const beat of [...stage.ult.beats, ...stage.weakUlt.beats]) if (beat.sfx) used.add(beat.sfx);
    for (const id of used) {
      for (let take = 0; take < SFX[id].takes; take++) expect(sounds).toContain(`../../../public${sfxFile(id, take)}`);
    }
  });

  it('leave scraps where he slipped from, with no sound of their own', () => {
    const bursts: [FxKind, number[]][] = [];
    const sounds: SfxId[] = [];
    const effects = createEffects({
      fx: { burst: (kind: FxKind, at: Vector3) => bursts.push([kind, at.toArray()]) } as unknown as Fx,
      sound: { play: (id: SfxId) => sounds.push(id) } as unknown as Sound,
      arena: { wetness: () => 0, ripple() {} } as unknown as ArenaView,
      cast: fakeCast({ ibo: { model: { leaveAfterimage() {} } }, juno: {} }),
      tremble() {},
    });
    effects.play({ type: 'slip', who: 0, x: 1, y: 0, z: 2 }, newMatch({ fighters: ['ibo', 'juno'] }), () => {});
    expect(bursts).toEqual([['slip', [1, 1, 2]], ['scraps', [1, 1, 2]]]);
    expect(sounds).toEqual(['slip']);
  });
});
