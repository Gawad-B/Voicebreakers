import { AnimationClip, Group, Object3D, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three';
import { describe, expect, it, vi } from 'vitest';
import bin from '../../public/vendor/motion/AnimationLibrary_Godot_Standard.bin?url&inline';
import gltf from '../../public/vendor/motion/AnimationLibrary_Godot_Standard.gltf?raw';
import { createStyledAnimator } from '../../src/characters/animator';
import { BodyPoser } from '../../src/characters/bodyPose';
import { B, BONE_NAMES, SOURCE_NAMES } from '../../src/characters/bones';
import { MARROW as IBO } from '../../src/characters/marrow';
import { IBO_STYLE } from '../../src/characters/ibo/style';
import { KETTLE as JUNO } from '../../src/characters/kettle';
import { JUNO_STYLE } from '../../src/characters/junoStyle';
import { MeshBuilder } from '../../src/characters/meshBuilder';
import type { MotionLibrary } from '../../src/characters/motion';
import { buildRig } from '../../src/characters/rig';
import { createPose, Solver } from '../../src/characters/solver';
import { stepped } from '../../src/characters/stepPoses';
import { PLAIN_THROW } from '../../src/characters/throwPoses';
import type { FighterStyle } from '../../src/characters/style';
import { BECK as MARLO } from '../../src/characters/beck';
import { MARLO_STYLE } from '../../src/characters/marlo/style';
import { THIMBLE as NELL } from '../../src/characters/thimble';
import { NELL_STYLE } from '../../src/characters/nell/style';
import { ODALYS } from '../../src/characters/odalys';
import { ODALYS_STYLE } from '../../src/characters/odalys/style';
import { SABLE, SABLE_STYLE } from '../../src/characters/sable';
import { TAVI } from '../../src/characters/tavi';
import { ADARO as QUILL } from '../../src/characters/adaro';
import { QUILL_STYLE } from '../../src/characters/quill/style';
import { BAG_CENTRE } from '../../src/characters/tavi/gear';
import { SATCHEL_BONE } from '../../src/characters/tavi/satchel';
import { TAVI_STYLE } from '../../src/characters/tavi/style';
import { VOSS } from '../../src/characters/voss';
import { TAMSIN_STYLE } from '../../src/characters/tamsinStyle';
import type { FighterModel } from '../../src/core/contracts';
import type { FighterAction, FighterId, InputFrame, MoveSlot } from '../../src/core/types';
import { HOLD_DRAW_TICKS, ROLL_COST, ROLL_TICKS, SIDESTEP_LENGTH } from '../../src/sim/constants';
import type { SimFighter, SimMatch } from '../../src/sim/state';
import { fight, input, step } from '../sim/helpers';
import { FIGHTERS } from '../../src/sim/fighters';
import { made } from '../sim/made';

vi.mock('../../src/characters/model', () => ({ rigOf: (model: { rig: unknown }) => ({ rig: model.rig, setPoseHidesWeapon: () => {}, setStanding: () => {} }) }));

interface Node { name: string; translation?: number[]; rotation?: number[]; scale?: number[]; children?: number[] }
interface Gltf {
  nodes: Node[];
  accessors: { bufferView: number; byteOffset?: number; count: number; type: 'SCALAR' | 'VEC3' | 'VEC4' }[];
  bufferViews: { byteOffset?: number; byteStride?: number }[];
  animations: { name: string; channels: { sampler: number; target: { node: number; path: string } }[]; samplers: { input: number; output: number }[] }[];
}

const clean = (name: string): string => name.replace(/[[\].:/]/g, '');

/** The skeleton and the one clip a roll needs, read from the library's files: the loader needs a browser. */
function library(): MotionLibrary {
  const file = JSON.parse(gltf) as Gltf;
  const data = new DataView(Uint8Array.from(atob(bin.slice(bin.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer);
  const read = (i: number): number[] => {
    const a = file.accessors[i]!;
    const view = file.bufferViews[a.bufferView]!;
    const size = a.type === 'SCALAR' ? 1 : a.type === 'VEC3' ? 3 : 4;
    const from = (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return Array.from({ length: a.count * size }, (_, k) =>
      data.getFloat32(from + Math.floor(k / size) * (view.byteStride ?? size * 4) + (k % size) * 4, true));
  };
  const objects = file.nodes.map((n) => {
    const o = new Object3D();
    o.name = clean(n.name);
    if (n.translation) o.position.fromArray(n.translation);
    if (n.rotation) o.quaternion.fromArray(n.rotation);
    if (n.scale) o.scale.fromArray(n.scale);
    return o;
  });
  file.nodes.forEach((n, i) => n.children?.forEach((c) => objects[i]!.add(objects[c]!)));
  const scene = new Group();
  for (const o of objects) if (!o.parent) scene.add(o);
  scene.updateMatrixWorld(true);
  const bones = SOURCE_NAMES.map((name) => scene.getObjectByName(name)!);
  const roll = file.animations.find((a) => a.name === 'Roll')!;
  const tracks = roll.channels.filter((c) => c.target.path !== 'scale').map((c) => {
    const { input: times, output } = roll.samplers[c.sampler]!;
    const name = objects[c.target.node]!.name;
    return c.target.path === 'rotation'
      ? new QuaternionKeyframeTrack(`${name}.quaternion`, read(times), read(output))
      : new VectorKeyframeTrack(`${name}.position`, read(times), read(output));
  });
  return {
    restQuat: bones.map((o) => o.getWorldQuaternion(new Quaternion())),
    restPos: bones.map((o) => o.getWorldPosition(new Vector3())),
    rootQuat: bones[0]!.parent!.getWorldQuaternion(new Quaternion()),
    clips: new Map([['Roll', new AnimationClip('Roll', -1, tracks)]]),
  };
}

const LIB = library();
const LOOKS: Record<FighterId, readonly [FighterStyle, typeof VOSS | typeof JUNO]> = {
  tamsin: [TAMSIN_STYLE, VOSS], juno: [JUNO_STYLE, JUNO],
  // Posed by Juno's style until they have their own.
  ibo: [IBO_STYLE, IBO], quill: [QUILL_STYLE, QUILL], marlo: [MARLO_STYLE, MARLO], nell: [NELL_STYLE, NELL],
  sable: [SABLE_STYLE, SABLE], odalys: [ODALYS_STYLE, ODALYS], tavi: [TAVI_STYLE, TAVI],
};
const PAIRS: readonly (readonly [FighterId, FighterId])[] = [['tamsin', 'juno'], ['juno', 'tamsin'], ['ibo', 'tamsin'], ['juno', 'ibo'], ['quill', 'tamsin'], ['juno', 'quill'], ['marlo', 'tamsin'], ['juno', 'marlo'], ['nell', 'tamsin'], ['juno', 'nell'], ['sable', 'tamsin'], ['juno', 'sable'], ['odalys', 'tamsin'], ['juno', 'odalys'], ['tavi', 'tamsin'], ['juno', 'tavi']];

function body(id: FighterId) {
  const [style, design] = LOOKS[id];
  const clips = new Map(Object.values(style.clips).map(([name]) => [name, new AnimationClip(name, 1, [])]));
  clips.set('Roll', LIB.clips.get('Roll')!);
  const root = new Group();
  const rig = buildRig(design.proportions, LIB, root);
  // Tavi's bag and wheels are moved by their own bones, which come with the parts.
  if (id === 'tavi') design.body(new MeshBuilder(), rig);
  const holder = new Object3D();
  holder.quaternion.copy(rig.restQuat[B.handR]!).invert();
  const weaponTip = new Object3D();
  weaponTip.position.set(0, 0, design.trail[1]);
  rig.bones[B.handR]!.add(holder.add(weaponTip));
  const bones = Object.fromEntries(BONE_NAMES.map((name, i) => [name, rig.bones[i]!]));
  const lib: MotionLibrary = { ...LIB, clips };
  const model = { id, rig, root, weaponTip, bones, setExpression: () => {}, setWeaponOpen: () => {} } as unknown as FighterModel;
  return { style, root, rig, lib, weaponTip, model, animator: createStyledAnimator(model, lib, style) };
}

type Body = ReturnType<typeof body>;
type Press = Partial<InputFrame>;
/** What each holds on a tick. `toward` is along +Z for the first and -Z for the second. */
type Script = (tick: number) => readonly [Press, Press];

interface Frame {
  fighters: readonly [SimFighter, SimFighter];
  joints: [Vector3[], Vector3[]];
  tips: [Vector3, Vector3];
  stopped: boolean;
}

/** Plays a script through the real rules and animators, one picture a tick. */
function play(ids: readonly [FighterId, FighterId], ticks: number, script: Script, gap = 1.1): { frames: Frame[]; bodies: [Body, Body]; s: SimMatch } {
  const s = fight({ fighters: ids }, gap);
  const bodies: [Body, Body] = [body(ids[0]), body(ids[1])];
  let prev = s.fighters.map((f) => ({ ...f }));
  bodies.forEach((b, i) => b.animator.update(prev[i]!, s.fighters[i]!, 1, 1 / 60));
  const frames: Frame[] = [];
  for (let tick = 1; tick <= ticks; tick++) {
    const stopped = s.hitStop > 0;
    const [a, b] = script(tick);
    step(s, input(a), input(b));
    const first = s.fighters[1].action === 'held' ? 1 : 0;
    for (let k = 0; k < 2; k++) {
      const i = k ^ first;
      bodies[i]!.animator.hold(bodies[1 - i]!);
      bodies[i]!.animator.update(prev[i]!, s.fighters[i]!, 1, 1 / 60);
    }
    prev = s.fighters.map((f) => ({ ...f }));
    for (const one of bodies) one.root.updateMatrixWorld(true);
    frames.push({
      fighters: [prev[0]! as SimFighter, prev[1]! as SimFighter],
      joints: bodies.map((one) => one.rig.bones.slice(0, B.toeR + 1).map((bone) => bone.getWorldPosition(new Vector3()))) as Frame['joints'],
      tips: bodies.map((one) => one.weaponTip.getWorldPosition(new Vector3())) as Frame['tips'],
      stopped,
    });
  }
  return { frames, bodies, s };
}

const span = (tick: number, from: number, to: number): boolean => tick >= from && tick <= to;
const throwIt: Script = (tick) => [{ guard: tick <= 12, attack: span(tick, 4, 6) }, {}];
const breakIt: Script = (tick) => [{ guard: tick <= 12, attack: span(tick, 4, 6) }, { guard: span(tick, 14, 17), attack: span(tick, 16, 17) }];
const step_ = (press: Press): Script => (tick) => [{ guard: tick <= 40, ...(span(tick, 6, 9) ? press : {}) }, {}];
const WAYS: readonly (readonly [string, number, Script, number])[] = [
  ['a sidestep left', 45, step_({ moveX: 1 }), 2], ['a sidestep right', 45, step_({ moveX: -1 }), 2],
  ['a roll toward', 55, step_({ moveZ: 1 }), 1.6], ['a roll away', 55, step_({ moveZ: -1 }), 1.6],
  ['a reach at nothing', 50, (tick) => [{ guard: tick <= 3, attack: span(tick, 2, 3) }, {}], 3],
  ['a throw', 90, throwIt, 1.1], ['a broken throw', 50, breakIt, 1.1],
  ['a short hop', 45, (tick) => [{ jump: span(tick, 2, 3) }, {}], 2],
];

/** How close a point comes to the line from `a` to `b`. */
function near(p: Vector3, a: Vector3, b: Vector3): number {
  const along = b.clone().sub(a);
  const t = Math.min(1, Math.max(0, p.clone().sub(a).dot(along) / along.lengthSq()));
  return along.multiplyScalar(t).add(a).distanceTo(p);
}

const hands = [B.handL, B.handR] as const;
const feet = [B.footL, B.footR] as const;

describe.each(PAIRS)('%s throwing %s', (thrower, victim) => {
  const { frames, bodies } = play([thrower, victim], 90, throwIt);
  const look = bodies[0].style.throwing ?? PLAIN_THROW;
  const holding = frames.filter((f) => f.fighters[0].action === 'throwing' && f.fighters[1].action === 'held' && f.fighters[0].actionTick >= 2);

  it('gets hold and lets go', () => {
    expect(holding.length).toBeGreaterThanOrEqual(20);
    expect(frames.some((f) => f.fighters[1].action === 'launched')).toBe(true);
  });

  /** How far a hand of the thrower is from what it holds. */
  const missing = (f: Frame, g: (typeof look.grips)[number]): number => {
    const yaw = f.fighters[0].facing;
    const at = f.joints[1][BONE_NAMES.indexOf(g.bone)]!.clone();
    at.x += Math.cos(yaw) * g.off[0] - Math.sin(yaw) * (g.off[2] + 0.05);
    at.z += -Math.sin(yaw) * g.off[0] - Math.cos(yaw) * (g.off[2] + 0.05);
    at.y += g.off[1];
    return f.joints[0][hands[g.side === 'L' ? 0 : 1]]!.distanceTo(at);
  };

  it('keeps the thrower\'s hands on what they hold once it is drawn in', () => {
    const far: string[] = [];
    for (const f of holding) {
      const tick = f.fighters[0].actionTick;
      for (const g of look.grips) {
        if (tick < HOLD_DRAW_TICKS || tick > Math.min(g.until, 21)) continue;
        const off = missing(f, g);
        // 2 mm of slack while it is held; at the last tick before the throw the hand is already opening.
        if (off > (tick >= 21 ? 0.14 : 0.113)) far.push(`tick ${tick} ${g.side} ${off.toFixed(2)}`);
      }
    }
    expect(far).toEqual([]);
  });

  it('draws them in without a leap, from as far as a reach goes', () => {
    const { frames: all } = play([thrower, victim], 40, throwIt, 1.3);
    // Nothing stands still before the hands are on the body, and then it does for six pictures.
    const frozen = all.filter((f) => f.stopped && f.fighters[1].action === 'held');
    expect(frozen).toHaveLength(6);
    for (const f of frozen) for (const g of look.grips) expect(missing(f, g), g.side).toBeLessThan(0.11);
    const at = all.findIndex((f) => f.fighters[1].action === 'held' && f.fighters[1].actionTick === 1);
    for (let i = at; i < at + HOLD_DRAW_TICKS; i++) {
      const moved = all[i]!.joints[1][B.hips]!.distanceTo(all[i - 1]!.joints[1][B.hips]!);
      expect(moved, `tick ${i - at + 1}`).toBeGreaterThan(0.05);
      expect(moved, `tick ${i - at + 1}`).toBeLessThan(0.13);
      // A hand that has arrived is off by rounding only.
      for (const g of look.grips) expect(missing(all[i]!, g), `tick ${i - at + 1} ${g.side}`).toBeLessThanOrEqual(missing(all[i - 1]!, g) + 1e-6);
    }
  });

  it('keeps the held one\'s hands at the thrower\'s wrists while they struggle', () => {
    const far: string[] = [];
    for (const f of holding) {
      const tick = f.fighters[0].actionTick;
      if (tick > 14) continue;
      for (const g of look.clutch) {
        const off = f.joints[1][hands[g.side === 'L' ? 0 : 1]]!.distanceTo(f.joints[0][BONE_NAMES.indexOf(g.bone)]!);
        // The held one is drawn first, so it reaches for where the wrists were a picture ago.
        if (off > 0.2) far.push(`${thrower} tick ${tick} ${g.side} ${off.toFixed(2)}`);
      }
    }
    expect(far).toEqual([]);
  });

  it('keeps one body out of the other', () => {
    for (const f of holding) {
      for (const joint of [B.hips, B.spine3, B.head]) {
        for (const other of [B.hips, B.spine3, B.head]) {
          expect(f.joints[0][joint]!.distanceTo(f.joints[1][other]!), `tick ${f.fighters[0].actionTick} ${joint} ${other}`).toBeGreaterThan(0.25);
        }
      }
    }
  });

  if (thrower === 'tamsin') {
    it('has the shaft against them while she turns them', () => {
      for (const f of holding) {
        if (!span(f.fighters[0].actionTick, 10, 20)) continue;
        const hand = f.joints[0][B.handR]!;
        const reached = Math.min(...[B.hips, B.spine1, B.thighL, B.thighR, B.shinL, B.shinR].map((j) => near(f.joints[1][j]!, hand, f.tips[0])));
        expect(reached, `tick ${f.fighters[0].actionTick}`).toBeLessThan(0.3);
      }
    });
  }

  it('sends them off from where the picture had them', () => {
    const at = frames.findIndex((f) => f.fighters[1].action === 'launched');
    for (let i = at; i < at + 14; i++) {
      const moved = frames[i]!.joints[1][B.hips]!.distanceTo(frames[i - 1]!.joints[1][B.hips]!);
      expect(moved, `picture ${i - at} after the release`).toBeLessThan(0.3);
    }
  });
});

describe.each(PAIRS)('%s against %s', (id, other) => {
  it.each(WAYS)('through %s nothing goes under the floor or jumps', (_name, ticks, script, gap) => {
    const { frames } = play([id, other], ticks, script, gap);
    const bad: string[] = [];
    frames.forEach((f, i) => {
      for (let k = 0; k < 2; k++) {
        const low = Math.min(...f.joints[k]!.map((v) => v.y));
        // The tip of a toe may dip as a foot turns flat.
        if (low < -0.035) bad.push(`tick ${i} fighter ${k} ${f.fighters[k]!.action} ${f.fighters[k]!.actionTick} joint ${f.joints[k]!.findIndex((v) => v.y === low)} under by ${low.toFixed(2)}`);
        if (f.tips[k]!.y < -0.02) bad.push(`tick ${i} fighter ${k} weapon under by ${f.tips[k]!.y.toFixed(2)}`);
        const before = frames[i - 1];
        if (!before) continue;
        const flung = f.fighters[k]!.action === 'launched' || f.fighters[k]!.action === 'held' || f.fighters[k]!.action === 'throwing';
        for (const j of [...hands, ...feet]) {
          const moved = f.joints[k]![j]!.distanceTo(before.joints[k]![j]!);
          if (moved > (flung ? 0.6 : 0.5)) bad.push(`tick ${i} ${f.fighters[k]!.action} ${f.fighters[k]!.actionTick} fighter ${k} joint ${j} by ${moved.toFixed(2)}`);
        }
        // A weapon that goes round with its owner goes farther than a hand.
        const swung = f.tips[k]!.distanceTo(before.tips[k]!);
        if (swung > 0.8) bad.push(`tick ${i} ${f.fighters[k]!.action} fighter ${k} weapon by ${swung.toFixed(2)}`);
      }
    });
    expect(bad).toEqual([]);
  });

  it.each([1, -1])('keeps a foot that is down where it is in a sidestep (%i)', (side) => {
    const { frames } = play([id, other], 40, step_({ moveX: side }), 2.5);
    const stepping = frames.filter((f) => f.fighters[0].action === 'sidestep' && span(f.fighters[0].actionTick, 3, 16));
    expect(stepping.length).toBeGreaterThan(10);
    const down = [B.footL, B.footR].map((j) => Math.min(...stepping.map((f) => f.joints[0][j]!.y)));
    const slid: string[] = [];
    for (let i = 1; i < stepping.length; i++) {
      feet.forEach((j, k) => {
        const [a, b] = [stepping[i - 1]!.joints[0][j]!, stepping[i]!.joints[0][j]!];
        if (a.y > down[k]! + 0.004 || b.y > down[k]! + 0.004) return;
        const moved = Math.hypot(b.x - a.x, b.z - a.z);
        if (moved > 0.09) slid.push(`tick ${stepping[i]!.fighters[0].actionTick} foot ${k} ${moved.toFixed(2)}`);
      });
    }
    expect(slid).toEqual([]);
  });

  const ACTIONS: readonly FighterAction[] = ['intro', 'idle', 'run', 'dash', 'jump', 'fall', 'land', 'attack', 'guard', 'guardHit',
    'stagger', 'perfectGuard', 'glide', 'hover', 'sidestep', 'roll', 'grab', 'throwing', 'held', 'hit', 'launched', 'splat', 'down', 'getup', 'slip',
    'ultPose', 'ultCast', 'ultVictim', 'win', 'lose'];
  it(`has a pose for every action, whether or not anyone is there`, () => {
    const one = body(id);
    const s = fight({ fighters: [id, other] });
    const f = s.fighters[0];
    for (const action of ACTIONS) {
      const now = { ...f, action, actionTick: 5, move: action === 'attack' ? 'light1' as const : null };
      one.animator.update(f, now, 1, 1 / 60);
      for (const bone of one.rig.bones) expect(Number.isFinite(bone.quaternion.x + bone.position.y), action).toBe(true);
    }
  });
});

describe('a roll that takes another time', () => {
  it('is the same roll from its first tick to its last, slower or quicker', () => {
    const { rig, lib, style } = body('juno');
    const poser = new BodyPoser('juno', rig, lib, new Solver(rig), style);
    for (const side of [1, -1] as const) {
      poser.side = side;
      const usual = Array.from({ length: ROLL_TICKS + 1 }, (_, t) => {
        const pose = createPose();
        poser.state('roll', null, t, pose);
        return pose;
      });
      for (const ticks of [21, 42]) {
        made({ roll: { ticks, cost: ROLL_COST, attackFrom: Infinity } });
        const pose = createPose();
        usual.forEach((one, t) => {
          poser.state('roll', null, (t * ticks) / ROLL_TICKS, pose);
          expect(pose.hips.distanceTo(one.hips), `${ticks} ${side} ${t}`).toBeLessThan(1e-5);
          pose.q.forEach((q, k) => expect(q, `${ticks} ${side} ${t} ${k}`).toBeCloseTo(one.q[k]!, 4));
        });
        made({});
      }
    }
  });
});

describe('the distance a sidestep is drawn against', () => {
  it('is what the rules carry the fighter', () => {
    const { frames } = play(['juno', 'tamsin'], 30, step_({ moveX: 1 }), 4);
    const from = frames.find((f) => f.fighters[0].action === 'sidestep')!;
    expect(from.fighters[0].actionTick).toBe(0);
    expect(stepped(17)).toBeCloseTo(SIDESTEP_LENGTH, 9);
    expect(stepped(-1)).toBe(0);
  });
});

describe("Sable's tip", () => {
  // Their rule pays a blow at the last fifth of its reach, so at full range the tip has to be on the other. A body is
  // about 0.35 m thick in front of its middle. Downward and the wave are not strokes at anyone ahead.
  const NOT_AHEAD: readonly string[] = ['slam', 'special'];

  it('is within a body of the reach on the first tick every blow forward can hit', () => {
    const short: string[] = [];
    for (const [slot, def] of Object.entries(FIGHTERS.sable.moves)) {
      if (NOT_AHEAD.includes(slot)) continue;
      const one = body('sable');
      const at = fight({ fighters: ['sable', 'juno'] }, 4).fighters[0];
      const posed = (tick: number): SimFighter => ({ ...at, x: 0, z: 0, facing: 0, action: 'attack', move: slot as MoveSlot, actionTick: tick });
      for (let tick = 0; tick <= def.startup; tick++) one.animator.update(posed(Math.max(0, tick - 1)), posed(tick), 1, 1 / 60);
      one.root.updateMatrixWorld(true);
      const gap = def.reach - one.weaponTip.getWorldPosition(new Vector3()).z;
      if (gap > 0.45) short.push(`${slot} ${gap.toFixed(2)}`);
    }
    expect(short).toEqual([]);
  });
});

describe("Odalys's elbows, knees, hips and organ", () => {
  // A body is about 0.35 m thick in front of its middle. Each blow is measured at the joint that lands it, with the flesh
  // or wood round it. Downward, all round, and the hands laid on shoulders at touching distance are not aimed at the reach.
  const STRIKES: Partial<Record<MoveSlot, readonly [number, number]>> = {
    light1: [B.foreArmL, 0.06], light2: [B.foreArmR, 0.06], light3: [B.shinR, 0.07], light4: [B.spine3, 0], heavy1: [B.foreArmL, 0.06],
    heavy2: [B.hips, 0.17], heavy3: [B.handL, 0.08], smash: [B.upperArmL, 0.1], hammer: [B.foreArmL, 0.06], air1: [B.shinR, 0.07],
    air2: [B.foreArmL, 0.06], air3: [B.spine3, 0], dash: [B.thighL, 0.11], dashHeavy: [B.upperArmL, 0.1],
  };
  /** Where the middle pipes stand out from the back, halfway up. */
  const ORGAN = new Vector3(0, 1.55, -0.34);

  it('is within a body of the reach on the first tick every blow forward can hit', () => {
    const short: string[] = [];
    for (const [slot, def] of Object.entries(FIGHTERS.odalys.moves)) {
      const strikes = STRIKES[slot as MoveSlot];
      if (!strikes) continue;
      const one = body('odalys');
      const at = fight({ fighters: ['odalys', 'juno'] }, 4).fighters[0];
      const posed = (tick: number): SimFighter => ({ ...at, x: 0, z: 0, facing: 0, action: 'attack', move: slot as MoveSlot, actionTick: tick });
      for (let tick = 0; tick <= def.startup; tick++) one.animator.update(posed(Math.max(0, tick - 1)), posed(tick), 1, 1 / 60);
      one.root.updateMatrixWorld(true);
      const [joint, flesh] = strikes;
      const point = one.rig.bones[joint]!.getWorldPosition(new Vector3());
      if (slot === 'light4' || slot === 'air3') {
        const turned = one.rig.bones[joint]!.getWorldQuaternion(new Quaternion()).multiply(one.rig.restQuat[joint]!.clone().invert());
        point.add(ORGAN.clone().sub(one.rig.restPos[joint]!).applyQuaternion(turned));
      }
      const gap = def.reach - point.z - flesh;
      short.push(`${slot} ${point.x.toFixed(2)} ${point.y.toFixed(2)} ${point.z.toFixed(2)} short ${gap.toFixed(2)}`);
    }
    console.log(short.join('\n'));
    expect(short.filter((line) => Number(line.split(' ').pop()) > 0.45)).toEqual([]);
  });
});

const bagBone = (one: ReturnType<typeof body>) => one.rig.skinBones.find((b) => b.name === SATCHEL_BONE)!;
const bagAt = (one: ReturnType<typeof body>): Vector3 => bagBone(one).localToWorld(BAG_CENTRE.clone());

describe("Tavi's feet, knees and satchel", () => {
  // A body is about 0.35 m thick in front of its middle. Each blow is measured at the joint that lands it, with what of
  // the shoe or the leg is past it; a satchel blow at the middle of the satchel itself, with half its width past that.
  // Straight down and the run that ends behind the other are not aimed at the reach.
  const SHOE = 0.07;
  const SATCHEL = 0.122;
  const BAG_JOINT = -1;
  const STRIKES: Partial<Record<MoveSlot, readonly [number, number]>> = {
    light1: [B.toeR, SHOE], light2: [B.toeL, SHOE], light3: [BAG_JOINT, SATCHEL], light4: [B.toeR, SHOE], heavy1: [B.toeL, SHOE],
    heavy2: [BAG_JOINT, SATCHEL], heavy3: [B.handR, SHOE], special: [BAG_JOINT, SATCHEL], smash: [B.toeR, SHOE], hammer: [BAG_JOINT, SATCHEL], air1: [B.toeR, SHOE],
    air2: [B.toeL, SHOE], air3: [BAG_JOINT, SATCHEL], dash: [B.toeR, SHOE], dashHeavy: [B.shinR, 0.09],
  };

  it('is within a body of the reach on the first tick every blow forward can hit', () => {
    const short: string[] = [];
    for (const [slot, [joint, past]] of Object.entries(STRIKES) as [MoveSlot, readonly [number, number]][]) {
      const def = FIGHTERS.tavi.moves[slot]!;
      const one = body('tavi');
      const at = fight({ fighters: ['tavi', 'juno'] }, 4).fighters[0];
      const posed = (tick: number): SimFighter => ({ ...at, x: 0, z: 0, facing: 0, action: 'attack', move: slot, actionTick: tick });
      for (let tick = 0; tick <= def.startup; tick++) one.animator.update(posed(Math.max(0, tick - 1)), posed(tick), 1, 1 / 60);
      one.root.updateMatrixWorld(true);
      const point = joint === BAG_JOINT ? bagAt(one) : one.rig.bones[joint]!.getWorldPosition(new Vector3());
      const gap = def.reach - point.z - past;
      if (gap > 0.45) short.push(`${slot} x ${point.x.toFixed(2)} y ${point.y.toFixed(2)} z ${point.z.toFixed(2)} short ${gap.toFixed(2)}`);
    }
    expect(short).toEqual([]);
  });

  it('takes the satchel home after every move made with it, however the move ends, without a leap', () => {
    const uses: readonly (readonly [FighterAction, MoveSlot | null, number])[] = [['guard', null, 20], ['perfectGuard', null, 8],
      ...(['light3', 'heavy2', 'hammer', 'air3', 'special'] as const).flatMap((slot) => {
        const def = FIGHTERS.tavi.moves[slot]!;
        const last = def.startup + def.active + def.recovery;
        return [['attack', slot, last], ['attack', slot, def.startup]] as const;
      })];
    const at = fight({ fighters: ['tavi', 'juno'] }, 4).fighters[0];
    for (const [action, move, ticks] of uses) {
      const one = body('tavi');
      const rest = bagBone(one).position.clone();
      let was: SimFighter = { ...at, x: 0, z: 0, facing: 0 };
      const run = (now: SimFighter): Vector3 => {
        one.animator.update(was, now, 1, 1 / 60);
        was = now;
        one.root.updateMatrixWorld(true);
        return bagAt(one);
      };
      let bag = run(was);
      const then: readonly (readonly [FighterAction, MoveSlot | null, number])[] = [[action, move, ticks], ['hit', null, 12], ['idle', null, 30]];
      for (const [next, slot, count] of then) {
        for (let tick = 0; tick <= count; tick++) {
          const to = run({ ...at, x: 0, z: 0, facing: 0, action: next, move: slot, actionTick: tick });
          // The blow itself is a swing, as fast as the arm that throws it; the bag is held to this everywhere else.
          const snap = next === 'attack' && slot !== null && tick > 1 && tick <= FIGHTERS.tavi.moves[slot]!.startup + 2;
          if (!snap) expect(to.distanceTo(bag), `${action} ${move ?? ''} then ${next} ${tick}`).toBeLessThan(0.6);
          bag = to;
        }
      }
      expect(bagBone(one).position.distanceTo(rest), `${action} ${move ?? ''} ${ticks}`).toBeLessThan(1e-6);
    }
  });

  it('turns a wheel with the ground it covers, stands it at rest, and spins the back one in the charge', () => {
    const one = body('tavi');
    const wheels = ['taviWheelL', 'taviWheelR'].map((name) => one.rig.skinBones.find((b) => b.name === name)!);
    const at = fight({ fighters: ['tavi', 'juno'] }, 4).fighters[0];
    let was: SimFighter = { ...at, x: 0, z: 0, facing: 0, actionTick: 0 };
    const turned = (changes: Partial<SimFighter>, ticks: number, step: number): number[] => {
      const sum = [0, 0];
      for (let tick = 0; tick < ticks; tick++) {
        const now: SimFighter = { ...was, ...changes, z: was.z + step, actionTick: tick };
        const before = wheels.map((w) => w.quaternion.clone());
        one.animator.update(was, now, 1, 1 / 60);
        was = now;
        one.root.updateMatrixWorld(true);
        wheels.forEach((w, i) => (sum[i]! += w.quaternion.angleTo(before[i]!)));
      }
      return sum;
    };
    turned({ action: 'idle', move: null }, 40, 0);
    expect(Math.max(...turned({ action: 'idle', move: null }, 40, 0))).toBeLessThan(0.05);
    expect(Math.max(...turned({ action: 'dash', move: null }, 12, 0.15))).toBeGreaterThan(5);
    turned({ action: 'idle', move: null }, 40, 0);
    one.animator.setCinematicPose('charge', 1);
    const [front, back] = turned({ action: 'ultCast', move: null }, 40, 0);
    expect(back! - front!).toBeGreaterThan(5);
  });
});
