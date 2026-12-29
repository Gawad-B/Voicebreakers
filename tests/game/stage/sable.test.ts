import { Bone, Object3D, Vector3, type Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { SFX, sfxFile } from '../../../src/audio/sfxTable';
import { BONE_NAMES, PARENT } from '../../../src/characters/bones';
import type { FighterModel, SfxId } from '../../../src/core/contracts';
import type { MatchState } from '../../../src/core/types';
import { ARASHI } from '../../../src/game/director/sable';
import { sableProps } from '../../../src/game/props/sable';
import { ROSTER } from '../../../src/game/roster';
import { rigParts, sableScenery } from '../../../src/game/scenery/sable';
import { FIGHTERS } from '../../../src/sim/fighters';
import { copyMatch, createMatch } from '../../../src/sim/match';
import { blankProjectile, type SimFighter } from '../../../src/sim/state';
import { TIP_FROM, WAVE_FAST, WAVE_SPEED } from '../../../src/sim/traits/sable';
import { newMatch } from '../../sim/helpers';

const stage = ROSTER.sable;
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

/** A stand-in: only the arm and the umbrella's point that the props read and turn. */
function body() {
  const root = new Object3D();
  const upperArmR = new Bone();
  upperArmR.position.set(-0.2, 1.3, 0);
  const holder = new Object3D();
  holder.position.set(-0.2, 1, 0.3);
  const weaponTip = new Object3D();
  weaponTip.position.set(0, 0, 0.95);
  holder.add(weaponTip);
  root.add(upperArmR, holder);
  return { root, bones: { upperArmR }, weaponTip };
}

/** Sable at (-1, 0, 0) facing a foe at (1, 0, 0). */
function setUp() {
  const model = body();
  model.root.position.set(-1, 0, 0);
  model.root.rotation.y = Math.PI / 2;
  const props = sableProps(model as unknown as FighterModel);
  const s: MatchState = newMatch({ fighters: ['sable', 'juno'] });
  Object.assign(s.fighters[0], { x: -1, y: 0, z: 0, facing: Math.PI / 2, action: 'idle', own: 0 });
  Object.assign(s.fighters[1], { x: 1, z: 0 });
  s.phase = 'fight';
  const prev = createMatch(s.config);
  const update = (ticks = 1, step: () => void = () => {}): void => {
    for (let i = 0; i < ticks; i++) {
      copyMatch(s, prev);
      s.tick++;
      step();
      model.root.updateMatrixWorld(true);
      props.update(prev, s, 0, 1, 1 / 60);
    }
    model.root.updateMatrixWorld(true);
  };
  const root = props.objects[0]!;
  const bones: Bone[] = [];
  root.traverse((o) => {
    if ((o as Bone).isBone) bones.push(o as Bone);
  });
  /** In the order they are built: the two waves, the running drops and the two that hang. */
  const [slow, fast] = bones as [Bone, Bone];
  const [hung, second] = bones.slice(7, 9) as [Bone, Bone];
  const light = root.children[1] as Mesh;
  const up = (bone: Bone): boolean => root.visible && bone.scale.x > 1e-3;
  const send = (speed: number): void => {
    const p = blankProjectile();
    Object.assign(p, { id: 1, kind: 'wave', owner: 0, x: -0.8, z: 0, dirX: 1, dirZ: 0, reach: 0.2, speed });
    s.projectiles.push(p);
  };
  const run = (): void => {
    const p = s.projectiles[0]!;
    p.x += 0.2;
    p.reach += 0.2;
  };
  return { s, props, update, send, run, up, slow, fast, hung, second, light, root };
}

describe('the gutter wave', () => {
  it('stands where the state has it, the fast one as another shape, and goes with it', () => {
    for (const speed of [WAVE_SPEED, WAVE_FAST]) {
      const { s, update, send, run, up, slow, fast } = setUp();
      send(speed);
      update(10, run);
      const [mine, other] = speed === WAVE_FAST ? [fast, slow] : [slow, fast];
      expect(up(mine)).toBe(true);
      expect(up(other)).toBe(false);
      expect(mine.position.x).toBeCloseTo(s.projectiles[0]!.x);
      s.projectiles.length = 0;
      update();
      expect(up(mine)).toBe(false);
    }
  });

  it('leaves a wet band that dries', () => {
    const { s, update, send, run, light } = setUp();
    send(WAVE_SPEED);
    update(20, run);
    expect(light.visible).toBe(true);
    s.projectiles.length = 0;
    update(45);
    expect(light.visible).toBe(false);
  });

  it('runs on when a round is lost', () => {
    const { s, update, send, run, up, slow } = setUp();
    send(WAVE_SPEED);
    update(5, run);
    s.round++;
    update(5, run);
    expect(up(slow)).toBe(true);
  });
});

describe('the water that says the wave is ready', () => {
  it('hangs as one drop, as two for the fast one, and not at all once used', () => {
    const { s, update, up, hung, second } = setUp();
    const me = s.fighters[0] as SimFighter;
    me.own = 100;
    update();
    expect(up(hung)).toBe(true);
    expect(up(second)).toBe(false);
    me.memC |= 1;
    update();
    expect(up(hung) && up(second)).toBe(true);
    me.own = 0;
    update();
    expect(up(hung) || up(second)).toBe(false);
  });
});

describe('the light off the umbrella', () => {
  const blow = (gap: number): boolean => {
    const { s, update, light } = setUp();
    Object.assign(s.fighters[1], { x: -1 + gap });
    update();
    update(1, () => {
      Object.assign(s.fighters[0], { action: 'attack', move: 'light1' });
      s.fighters[1].hp -= 20;
    });
    update(2);
    return light.visible;
  };

  it('rings at the point for a blow with the tip and not for one from near', () => {
    const reach = FIGHTERS.sable.moves.light1!.reach;
    expect(blow(reach * (TIP_FROM + 0.05))).toBe(true);
    expect(blow(reach * (TIP_FROM - 0.3))).toBe(false);
  });

  it('is thrown off the rim by a guarded blow and by a perfect guard, and ends', () => {
    for (const action of ['guardHit', 'perfectGuard'] as const) {
      const { s, update, light } = setUp();
      update();
      update(1, () => {
        s.fighters[0].action = action;
      });
      update(2);
      expect(light.visible).toBe(true);
      update(30);
      expect(light.visible).toBe(false);
    }
  });

  it('is all gone on reset', () => {
    const { s, props, update, send, run, root } = setUp();
    send(WAVE_SPEED);
    (s.fighters[0] as SimFighter).own = 100;
    update(10, run);
    props.reset();
    expect(root.visible).toBe(false);
    expect(standing(root)).toEqual([]);
  });
});

describe('the bones that the drain turns', () => {
  it('are found through their parents, whatever the model calls them', () => {
    const root = new Object3D();
    const bones = BONE_NAMES.map(() => new Bone());
    bones.forEach((bone, i) => (PARENT[i]! < 0 ? root : bones[PARENT[i]!]!).add(bone));
    const found = rigParts(root);
    const named = {
      hips: 'hips', chest: 'spine3', head: 'head',
      upperArmL: 'upperArmL', foreArmL: 'foreArmL', handL: 'handL', upperArmR: 'upperArmR', handR: 'handR',
      thighL: 'thighL', shinL: 'shinL', footL: 'footL', thighR: 'thighR', shinR: 'shinR', footR: 'footR',
    } as const;
    for (const [part, name] of Object.entries(named)) {
      expect(found[part as keyof typeof named], part).toBe(bones[BONE_NAMES.indexOf(name)]);
    }
  });
});

describe('the drain', () => {
  it('starts and ends with nothing standing, and keeps its rain while it lasts', () => {
    const scenery = sableScenery();
    scenery.reset();
    expect(standing(scenery.root)).toEqual([]);
    scenery.update(0, 1 / 60);
    expect(standing(scenery.root)).toEqual([]);
    for (let tick = 0; tick <= ARASHI.duration; tick++) {
      scenery.update(tick, 1 / 60);
      if (tick === 200) expect(standing(scenery.root).length).toBeGreaterThan(20);
    }
    expect(standing(scenery.root)).toEqual([]);
    scenery.update(200, 1 / 60);
    scenery.reset();
    expect(standing(scenery.root)).toEqual([]);
    scenery.dispose();
  });

  it('holds its standing rain where it is', () => {
    const scenery = sableScenery();
    const where = (tick: number): number[] => {
      scenery.update(tick, 1 / 60);
      const at = new Vector3();
      return standing(scenery.root).flatMap((o) => o.getWorldPosition(at).toArray().map((n) => Math.round(n * 1000)));
    };
    expect(where(230)).toEqual(where(200));
    expect(where(60)).not.toEqual(where(56));
    scenery.dispose();
  });

  it('keeps the limits', () => {
    const scenery = sableScenery();
    expect(scenery.triangles).toBeLessThanOrEqual(30000);
    expect(scenery.draws).toBeLessThanOrEqual(4);
    expect(scenery.bones).toBeLessThanOrEqual(48);
    const { props } = setUp();
    expect(props.triangles).toBeLessThanOrEqual(6000);
    expect(props.draws).toBeLessThanOrEqual(3);
    expect(props.bones).toBeLessThanOrEqual(48);
    console.log(`scenery ${scenery.triangles} ${scenery.draws} ${scenery.bones}; props ${props.triangles} ${props.draws} ${props.bones}`);
    scenery.dispose();
  });
});

describe('their sounds', () => {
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

  it('leave the standing rain all but silent', () => {
    expect(ARASHI.beats.filter((beat) => beat.sfx && beat.at >= 80 && beat.at < 300).length).toBeLessThanOrEqual(2);
  });
});
