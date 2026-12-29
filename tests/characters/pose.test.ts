import { AnimationClip, Group, Object3D, Quaternion, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import gltf from '../../public/vendor/motion/AnimationLibrary_Godot_Standard.gltf?raw';
import { AirReaction } from '../../src/characters/airReaction';
import { createStyledAnimator } from '../../src/characters/animator';
import { B, fingerBone, SOURCE_NAMES } from '../../src/characters/bones';
import { MARROW as IBO } from '../../src/characters/marrow';
import { IBO_STYLE } from '../../src/characters/ibo/style';
import { KETTLE as JUNO } from '../../src/characters/kettle';
import { JUNO_STYLE } from '../../src/characters/junoStyle';
import type { MotionLibrary } from '../../src/characters/motion';
import { LAYOUT, mixPose, PARAMS, sampleKeys, sampleSwing } from '../../src/characters/poseParams';
import { buildRig } from '../../src/characters/rig';
import type { Rig } from '../../src/characters/rig';
import { Solver, createPose } from '../../src/characters/solver';
import { ADARO as QUILL } from '../../src/characters/adaro';
import { QUILL_STYLE } from '../../src/characters/quill/style';
import { SABLE, SABLE_STYLE } from '../../src/characters/sable';
import { releaseTick, snapTicks } from '../../src/characters/style';
import type { FighterStyle } from '../../src/characters/style';
import { VOSS } from '../../src/characters/voss';
import { TAMSIN_STYLE } from '../../src/characters/tamsinStyle';
import { TAVI } from '../../src/characters/tavi';
import { TAVI_STYLE } from '../../src/characters/tavi/style';
import { BECK as MARLO } from '../../src/characters/beck';
import { MARLO_STYLE } from '../../src/characters/marlo/style';
import { THIMBLE as NELL } from '../../src/characters/thimble';
import { NELL_STYLE } from '../../src/characters/nell/style';
import { ODALYS } from '../../src/characters/odalys';
import { ODALYS_STYLE } from '../../src/characters/odalys/style';
import type { FighterModel } from '../../src/core/contracts';
import type { FighterId, MoveDef, MoveSlot } from '../../src/core/types';
import { BOUNCE_SPEED, DT, GRAVITY } from '../../src/sim/constants';
import { FIGHTERS } from '../../src/sim/fighters';
import type { SimFighter } from '../../src/sim/state';
import { fight, input, step } from '../sim/helpers';

/** Stands in for the drawn model, which needs a page: the animator only wants its skeleton. */
const drawn = vi.hoisted(() => ({ rig: null as unknown }));
vi.mock('../../src/characters/model', () => ({ rigOf: () => ({ rig: drawn.rig, setPoseHidesWeapon: () => {}, setStanding: () => {} }) }));

interface Node { name: string; translation?: number[]; rotation?: number[]; scale?: number[]; children?: number[] }

/** The skeleton's rest pose, read from the library's JSON: the loader needs a browser. */
function library(): MotionLibrary {
  const { nodes } = JSON.parse(gltf) as { nodes: Node[] };
  const objects = nodes.map((n) => {
    const o = new Object3D();
    o.name = n.name.replace(/[[\].:/]/g, '');
    if (n.translation) o.position.fromArray(n.translation);
    if (n.rotation) o.quaternion.fromArray(n.rotation);
    if (n.scale) o.scale.fromArray(n.scale);
    return o;
  });
  nodes.forEach((n, i) => n.children?.forEach((c) => objects[i]!.add(objects[c]!)));
  const scene = new Group();
  for (const o of objects) if (!o.parent) scene.add(o);
  scene.updateMatrixWorld(true);
  const bones = SOURCE_NAMES.map((name) => scene.getObjectByName(name)!);
  return {
    restQuat: bones.map((o) => o.getWorldQuaternion(new Quaternion())),
    restPos: bones.map((o) => o.getWorldPosition(new Vector3())),
    rootQuat: new Quaternion(),
    clips: new Map(),
  };
}

const LIB = library();
const FIGHTING: readonly (readonly [FighterId, FighterStyle, typeof VOSS | typeof JUNO])[] = [
  ['tamsin', TAMSIN_STYLE, VOSS], ['juno', JUNO_STYLE, JUNO], ['ibo', IBO_STYLE, IBO],
  ['quill', QUILL_STYLE, QUILL],
  ['marlo', MARLO_STYLE, MARLO],
  ['nell', NELL_STYLE, NELL],
  ['sable', SABLE_STYLE, SABLE],
  ['odalys', ODALYS_STYLE, ODALYS],
  ['tavi', TAVI_STYLE, TAVI],
];

/** A fighter's whole body with the weapon in the hand, and what moves it. */
function armed(id: FighterId, style: FighterStyle, design: typeof VOSS | typeof JUNO) {
  // None of the library's clips play here, but they have to be there.
  const clips = new Map([...Object.values(style.clips).map(([name]) => name), 'Roll'].map((name) => [name, new AnimationClip(name, 1, [])]));
  const root = new Group();
  const rig: Rig = buildRig(design.proportions, LIB, root);
  drawn.rig = rig;
  const holder = new Object3D();
  holder.quaternion.copy(rig.restQuat[B.handR]).invert();
  const weaponTip = new Object3D();
  weaponTip.position.set(0, 0, design.trail[1]);
  rig.bones[B.handR]!.add(holder.add(weaponTip));
  const animator = createStyledAnimator({ id, root, weaponTip, setExpression: () => {}, setWeaponOpen: () => {} } as unknown as FighterModel, { ...LIB, clips }, style);
  return { root, rig, weaponTip, animator };
}

function poser(design: typeof VOSS | typeof JUNO) {
  const solver = new Solver(buildRig(design.proportions, LIB, new Group()));
  const pose = createPose();
  const solve = (params: Float32Array) => {
    solver.solve(params, pose);
    solver.fk(pose);
    return solver.pos;
  };
  return solve;
}

const HANDS = [B.handL, B.handR] as const;

describe('the fingers of a hand', () => {
  const solve = poser(JUNO);
  /** How far each finger's end is from its own root, thumb first. */
  const reach = (side: 'L' | 'R', middle: number, little = 0, last = 1): number[] => {
    const params = JUNO_STYLE.stance.slice();
    params.set([last, 0, 1], LAYOUT[side === 'L' ? 'curlL' : 'curlR'][0]);
    params[LAYOUT.middle[0] + (side === 'L' ? 0 : 1)] = middle;
    params[LAYOUT.little[0] + (side === 'L' ? 0 : 1)] = little;
    const at = solve(params);
    return [0, 1, 2, 3, 4].map((f) => at[fingerBone(side, f, 0)]!.distanceTo(at[fingerBone(side, f, 2)]!));
  };
  it.each(['L', 'R'] as const)('%s: the middle one closes with the last two, or stands up beside the first', (side) => {
    const one = reach(side, 0);
    const two = reach(side, 1);
    expect(two[2]! - one[2]!).toBeGreaterThan(0.008);
    for (const f of [0, 1, 3, 4]) expect(two[f]).toBeCloseTo(one[f]!, 6);
  });
  it.each(['L', 'R'] as const)('%s: the little one goes with the ring finger, or opens or closes alone', (side) => {
    for (const [last, little] of [[1, -1], [0, 1]] as const) {
      const together = reach(side, 0, 0, last);
      const alone = reach(side, 0, little, last);
      expect((alone[4]! - together[4]!) * -little).toBeGreaterThan(0.005);
      for (const f of [0, 1, 2, 3]) expect(alone[f]).toBeCloseTo(together[f]!, 6);
    }
    // Never past open or closed.
    expect(reach(side, 0, 1, 1)[4]).toBeCloseTo(reach(side, 0, 0, 1)[4]!, 6);
    expect(reach(side, 0, -1, 0)[4]).toBeCloseTo(reach(side, 0, 0, 0)[4]!, 6);
  });
  it('has a place of its own in every pose', () => {
    const [last, length] = LAYOUT.little;
    expect(PARAMS).toBe(last + length);
    expect(JUNO_STYLE.stance).toHaveLength(PARAMS);
  });
});

describe.each(FIGHTING)('%s', (id, style, design) => {
  const moves = Object.entries(FIGHTERS[id].moves) as [MoveSlot, MoveDef][];
  const solve = poser(design);
  const params = new Float32Array(PARAMS);
  const swing = (slot: MoveSlot, tick: number): Vector3[] => {
    const def = FIGHTERS[id].moves[slot]!;
    sampleSwing(style.moves[slot]!(def), tick, def.startup, Math.max(1, snapTicks(def) * 0.6), params);
    return solve(params);
  };
  /** The hand a move strikes with. Tamsin's is her weapon hand; so is the right when both of Juno's go together. */
  const leading = (slot: MoveSlot): number => {
    const at = swing(slot, FIGHTERS[id].moves[slot]!.startup);
    return id !== 'tamsin' && at[B.handL]!.z > at[B.handR]!.z + 0.2 ? B.handL : B.handR;
  };

  it('has poses for every move', () => {
    for (const [slot] of moves) expect(style.moves[slot], slot).toBeDefined();
  });

  it('reaches forward when it strikes', () => {
    // The blast bursts out around her rather than at one point.
    for (const [slot, def] of moves.filter(([name]) => name !== 'blast')) {
      const at = swing(slot, def.startup);
      // Quill's third light blow is a sweep of the leg: the foot does the reaching.
      const sweep = id === 'quill' && slot === 'light3';
      const reach = Math.max(...(sweep ? [B.footL, B.footR] : HANDS).map((h) => at[h]!.z)) - at[B.hips]!.z;
      // Her new arms rest a centimetre or two farther back; where a blow lands is measured in moves.test.ts.
      expect(reach, slot).toBeGreaterThan(sweep ? 0.5 : id === 'quill' ? 0.18 : 0.2);
    }
  });

  it('has its hands at their fastest in the snap to the contact', () => {
    for (const [slot, def] of moves) {
      const before = [new Vector3(), new Vector3()];
      let gather = 0;
      let snap = 0;
      for (let tick = 0; tick <= def.startup; tick++) {
        const at = swing(slot, tick);
        const speed = tick ? Math.max(...HANDS.map((h, i) => before[i]!.distanceTo(at[h]!))) : 0;
        HANDS.forEach((h, i) => before[i]!.copy(at[h]!));
        if (tick > releaseTick(def)) snap = Math.max(snap, speed);
        else gather = Math.max(gather, speed);
      }
      expect(snap, `${slot}: gather ${gather.toFixed(2)} snap ${snap.toFixed(2)}`).toBeGreaterThan(gather);
    }
  });

  it('leaves each move where the next one gathers, on most routes', () => {
    const { routes, hotRoutes = {} } = FIGHTERS[id];
    const links: string[] = [];
    let near = 0;
    for (const table of [routes, hotRoutes]) {
      for (const [from, buttons] of Object.entries(table)) {
        const def = FIGHTERS[id].moves[from as MoveSlot];
        if (!def) continue;
        for (const to of Object.values(buttons as Record<string, MoveSlot>)) {
          const next = FIGHTERS[id].moves[to]!;
          const hand = leading(to);
          const left = swing(from as MoveSlot, def.cancelFrom ?? def.startup + def.active)[hand]!.clone();
          const gathered = swing(to, Math.round(releaseTick(next) * 0.7))[hand]!;
          const gap = left.distanceTo(gathered);
          if (gap <= 0.45) near++;
          const f = (v: Vector3) => v.toArray().map((n) => n.toFixed(2)).join(' ');
          links.push(`\n${from}>${to} ${gap.toFixed(2)} ${hand === B.handL ? 'L' : 'R'} left[${f(left)}] wind[${f(gathered)}]`);
        }
      }
    }
    expect(near / links.length, links.join(', ')).toBeGreaterThanOrEqual(0.8);
  });

  it('is finite in every tick of every move and state', () => {
    const finite = (label: string) => {
      const at = solve(params);
      expect(at.every((v) => Number.isFinite(v.x + v.y + v.z)), label).toBe(true);
    };
    for (const [slot, def] of moves) {
      const keys = style.moves[slot]!(def);
      for (let tick = 0; tick <= def.startup + def.active + def.recovery; tick++) {
        sampleSwing(keys, tick, def.startup, 1, params);
        finite(`${slot} ${tick}`);
      }
    }
    for (const [name, keys] of Object.entries(style.states)) {
      for (let tick = 0; tick <= 60; tick++) {
        sampleKeys(keys, tick, params);
        finite(`${name} ${tick}`);
      }
    }
    const air = new AirReaction(style.loose, 1);
    for (const behind of [-1, 1]) {
      air.blow(0, behind, 0);
      air.bounce(20);
      for (let tick = 0; tick <= 60; tick++) {
        air.write(tick, 8 - tick / 3, params);
        finite(`air ${behind} ${tick}`);
      }
      air.drop();
      air.write(10, -3, params);
      finite(`dropped ${behind}`);
    }
  });
});

describe('the blade on its way back to the guard', () => {
  const [, tip] = VOSS.trail;
  const solver = new Solver(buildRig(VOSS.proportions, LIB, new Group()));
  const pose = createPose();
  const params = new Float32Array(PARAMS);
  const wrist = LIB.restQuat[B.handR]!.clone().invert();
  const turned = new Quaternion();
  /** Where the blade ends `tick` ticks into a move. Its length runs along the thumb. */
  const point = (slot: MoveSlot, tick: number): Vector3 => {
    const def = FIGHTERS.tamsin.moves[slot]!;
    sampleSwing(TAMSIN_STYLE.moves[slot]!(def), tick, def.startup, Math.max(1, snapTicks(def) * 0.6), params);
    solver.solve(params, pose);
    solver.fk(pose);
    return new Vector3(0, 0, tip).applyQuaternion(turned.copy(solver.world[B.handR]).multiply(wrist)).add(solver.pos[B.handR]);
  };

  // The blade has left her hand after the special.
  const cuts = (Object.keys(FIGHTERS.tamsin.moves) as MoveSlot[]).filter((slot) => slot !== 'special');
  it.each(cuts)('comes home in one even turn after %s', (slot) => {
    const { startup, active, recovery } = FIGHTERS.tamsin.moves[slot]!;
    const end = startup + active;
    const step = (tick: number): number => point(slot, tick).distanceTo(point(slot, tick - 1)) * 100;
    const steps = Array.from({ length: recovery }, (_, i) => step(end + 1 + i));
    const all = steps.map((n) => n.toFixed(0)).join(' ');
    // First the end of the swing, slower than the swing; the cuts in the air have half the time to come home in.
    const swing = Math.max(...Array.from({ length: startup }, (_, i) => step(i + 1)));
    const home = Math.ceil(recovery * 0.2);
    expect(Math.max(...steps.slice(0, home)), all).toBeLessThan(swing * 0.75);
    expect(Math.max(...steps.slice(home)), all).toBeLessThanOrEqual(slot.startsWith('air') ? 32 : 22);
  });
});

describe('a body in the air', () => {
  const air = new AirReaction(TAMSIN_STYLE.loose, 1);
  const read = (tick: number, vy: number) => {
    const out = new Float32Array(PARAMS);
    air.write(tick, vy, out);
    return out;
  };
  const differ = (a: Float32Array, b: Float32Array) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]!), 0);

  it('takes a second blow another way', () => {
    air.clear();
    air.blow(0, -3, 0);
    const first = read(2, 3);
    air.blow(0, -3, 0);
    expect(differ(first, read(2, 3))).toBeGreaterThan(1);
  });

  it('rises and falls differently, and flies face down when struck from behind', () => {
    air.clear();
    air.blow(0, -3, 0);
    expect(differ(read(30, 6), read(30, -6))).toBeGreaterThan(1);
    air.blow(0, 3, 0);
    expect(read(30, 0)[LAYOUT.hipRot[0]]).toBeGreaterThan(0.5);
  });
});

describe('a body thrown down', () => {
  /** Juno thrown up from standing, driven into the floor once, coming down to lie there. One entry a tick. */
  function thrown() {
    const { root, rig, animator } = armed('juno', JUNO_STYLE, JUNO);
    let now = { ...fight({ fighters: ['juno', 'tamsin'] }).fighters[0] as SimFighter, action: 'launched', actionTick: 0, y: 0.05, vy: 10, vx: 0, vz: -2, facing: 0 } as SimFighter;
    animator.update(now, now, 1, DT);
    const ticks: { y: number; action: string; hips: number; joints: Vector3[]; bounced: boolean }[] = [];
    let bounces = 1;
    for (let tick = 0; tick < 150; tick++) {
      const prev = now;
      now = { ...prev, actionTick: prev.actionTick + 1 };
      let bounced = false;
      if (now.action === 'launched') {
        now.vy -= GRAVITY * DT;
        now.y += now.vy * DT;
        if (now.y <= 0) {
          now.y = 0;
          if (bounces-- > 0) {
            now.vy = BOUNCE_SPEED;
            bounced = true;
          } else Object.assign(now, { action: 'down', actionTick: 0, vy: 0 });
        }
      }
      animator.update(prev, now, 1, DT);
      root.updateMatrixWorld(true);
      const joints = rig.bones.slice(0, B.toeR + 1).map((bone) => bone.getWorldPosition(new Vector3()));
      ticks.push({ y: now.y, action: now.action, hips: joints[B.hips]!.y, joints, bounced });
    }
    return ticks;
  }
  const ticks = thrown();
  const landed = ticks.findIndex((t) => t.action === 'down');
  const bounce = ticks.findIndex((t) => t.bounced);

  it('meets the floor both times and has left it in between', () => {
    expect(bounce).toBeGreaterThan(20);
    expect(landed).toBeGreaterThan(bounce + 20);
    // On her back there is a boiler between her and the floor.
    for (const at of [bounce, landed]) expect(ticks[at]!.hips).toBeLessThan(0.5);
    expect(Math.max(...ticks.slice(bounce, landed).map((t) => t.hips))).toBeGreaterThan(1.4);
  });

  it('moves no joint more than 25 cm in a tick beyond its own fall, down, up again and down', () => {
    const far: string[] = [];
    for (let i = 3; i < ticks.length; i++) {
      const [a, b] = [ticks[i - 1]!, ticks[i]!];
      b.joints.forEach((v, k) => {
        const step = v.clone().sub(new Vector3(0, b.y - a.y, 0)).sub(a.joints[k]!);
        if (step.length() > 0.25) far.push(`tick ${i} ${b.action} joint ${k} by ${step.toArray().map((n) => n.toFixed(2)).join(' ')}`);
      });
    }
    expect(far, `bounce ${bounce}, down ${landed}`).toEqual([]);
  });
});

describe('a weapon on its way out of one action into another', () => {
  type Press = Partial<ReturnType<typeof input>>;
  const back: Press = { moveZ: -1 };
  /** What is pressed on which tick. */
  const ways: [string, Record<number, Press>][] = [
    ['idle, a dash backwards', { 0: { ...back, dash: true } }],
    ['a run, turned round, into a guard', { 0: back, 12: { moveZ: 1 }, 24: { guard: true } }],
    ['a light blow, a dash away', { 0: { attack: true }, 14: { ...back, dash: true } }],
    ['a run away, a blow at the other', { 0: back, 14: { attack: true } }],
    ['a heavy blow, a jump', { 0: { heavy: true }, 30: { jump: true }, 40: { jump: true } }],
  ];

  it.each(FIGHTING.flatMap((who) => ways.map((way) => [who[0], way[0], who, way[1]] as const)))('%s: %s', (_id, _name, [id, style, design], presses) => {
    const { root, weaponTip, animator } = armed(id, style, design);
    const s = fight({ fighters: [id, id === 'juno' ? 'tamsin' : 'juno'] }, 3);
    const [f] = s.fighters;
    let prev = { ...f };
    animator.update(prev, f, 1, DT);
    const tip = (): Vector3 => { root.updateMatrixWorld(true); return weaponTip.getWorldPosition(new Vector3()); };
    let last = tip().sub(root.position);
    let held: Press = {};
    for (let k = 0; k < 60; k++) {
      held = presses[k] ?? { moveX: held.moveX, moveZ: held.moveZ, guard: held.guard };
      step(s, input(held));
      animator.update(prev, f, 1, DT);
      const now = tip();
      const at = `tick ${k}, ${f.action} ${f.actionTick}`;
      const from = now.clone().sub(root.position);
      if (f.action !== 'attack') {
        expect(from.distanceTo(last), at).toBeLessThan(0.6);
        expect(now.y, at).toBeGreaterThan(0);
      }
      last = from;
      prev = { ...f };
    }
  });
});

describe('a weapon in the hand of a thrown body', () => {
  /** How far above the floor the end of Tamsin's blade is in every tick, struck off the floor and coming down again. */
  function heights(blows: number, push: number): number[] {
    const { root, weaponTip, animator } = armed('tamsin', TAMSIN_STYLE, VOSS);
    let now = { ...fight({ fighters: ['tamsin', 'juno'] }).fighters[0] as SimFighter, action: 'idle', actionTick: 5, facing: 0 } as SimFighter;
    animator.update(now, now, 1, DT);
    const out: number[] = [];
    const show = (next: Partial<SimFighter>): void => {
      const prev = now;
      now = { ...prev, ...next };
      animator.update(prev, now, 1, DT);
      root.updateMatrixWorld(true);
      out.push(weaponTip.getWorldPosition(new Vector3()).y);
    };
    // Each blow takes health; only the last one is drawn out by the stop that follows it.
    for (let k = 0; k < blows; k++) show({ action: 'launched', actionTick: 0, hp: now.hp - 5, y: 0, vy: 9, vz: push });
    for (let k = 0; k < 10; k++) show({});
    while (now.vy > 0 || now.y > 0) show({ actionTick: now.actionTick + 1, vy: now.vy - GRAVITY * DT, y: Math.max(0, now.y + now.vy * DT) });
    for (let k = 0; k < 20; k++) show({ action: 'down', actionTick: k, y: 0, vy: 0 });
    return out;
  }

  it.each([[1, -3], [2, -3], [3, -3], [1, 3], [2, 3]])('never goes through the floor (blow %i, push %i)', (blows, push) => {
    const all = heights(blows, push);
    expect(Math.min(...all), all.map((n) => n.toFixed(2)).join(' ')).toBeGreaterThan(0);
  });
});

describe('a direction on its way to another', () => {
  it('turns evenly by the short way and never fades', () => {
    const [o] = LAYOUT.thumbR;
    const from = new Float32Array(PARAMS);
    const to = new Float32Array(PARAMS);
    from.set([-0.6, 0.2, -0.8], o);
    to.set([0.1, -0.2, 1], o);
    const at = (k: number): Vector3 => new Vector3().fromArray(mixPose(from, to, k), o);
    const whole = at(0).angleTo(at(1));
    for (let k = 0; k < 1; k += 0.1) {
      expect(at(k).length()).toBeGreaterThan(0.9);
      expect(at(k).angleTo(at(k + 0.1))).toBeCloseTo(whole / 10, 3);
    }
  });
});
