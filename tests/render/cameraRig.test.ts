import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { FighterId, FighterState, MatchState } from '../../src/core/types';
import { createCameraRig } from '../../src/render/cameraRig';

const HEIGHT: Record<FighterId, number> = { tamsin: 1.78, juno: 1.62, ibo: 2.05, quill: 1.62, marlo: 1.85, nell: 1.55, sable: 1.78, odalys: 1.7, tavi: 1.68 };
const DISTANCES = [1.2, 2, 3, 5, 8, 14];
const PAIRS: [FighterId, FighterId][] = [['tamsin', 'juno'], ['juno', 'tamsin'], ['ibo', 'quill'], ['quill', 'ibo'], ['marlo', 'quill'], ['nell', 'ibo'], ['sable', 'nell'], ['odalys', 'ibo'], ['tavi', 'marlo']];
const DT = 1 / 60;

function fighter(id: FighterId, x: number, z: number, y = 0): FighterState {
  return {
    id, controller: 'cpu', x, y, z, vx: 0, vy: 0, vz: 0, facing: 0, hp: 1000, maxHp: 1000, meter: 0,
    guardStamina: 100, heat: 0, overheat: 0, slips: 2, action: 'idle', actionTick: 0, move: null, comboHits: 0,
    specialCooldown: 0, dashCooldown: 0, invulnerable: 0, stepSide: 1, own: 0, seeds: 0, rooted: 0, fallen: 0, partner: null, tagWait: 0, doubleX: 0, doubleZ: 0, doubleFacing: 0, doubleTicks: 0,
  };
}

function match(a: FighterState, b: FighterState): MatchState {
  return {
    config: { fighters: [a.id, b.id], controllers: ['cpu', 'cpu'], roundsToWin: 2, roundSeconds: 90, seed: 1 },
    tick: 0, phase: 'fight', phaseTick: 0, round: 1, wins: [0, 0], timer: 5400, fighters: [a, b],
    projectiles: [], ult: null, hitStop: 0, winner: null, rng: 1,
  };
}

function setUp(): { camera: PerspectiveCamera; rig: ReturnType<typeof createCameraRig> } {
  const camera = new PerspectiveCamera(50, 16 / 9, 0.2, 900);
  return { camera, rig: createCameraRig(camera) };
}

/** Screen positions in -1..1 and the depth of the body's middle. */
function onScreen(camera: PerspectiveCamera, f: FighterState) {
  camera.updateMatrixWorld();
  const height = HEIGHT[f.id];
  const feet = new Vector3(f.x, f.y, f.z).project(camera);
  const head = new Vector3(f.x, f.y + height, f.z).project(camera);
  const middle = new Vector3(f.x, f.y + height / 2, f.z);
  const x = middle.clone().project(camera).x;
  const depth = -middle.applyMatrix4(camera.matrixWorldInverse).z;
  return { x, depth, feet, head, size: (head.y - feet.y) / 2 };
}

function settle(a: FighterState, b: FighterState) {
  const { camera, rig } = setUp();
  const state = match(a, b);
  rig.follow(state, state, 1, DT, 0);
  return { camera, rig, a: onScreen(camera, a), b: onScreen(camera, b) };
}

describe.each(PAIRS)('fight camera, %s against %s', (player, opponent) => {
  it.each(DISTANCES)('frames both fighters %f m apart', (distance) => {
    const { camera, a, b } = settle(fighter(player, 0, -distance / 2), fighter(opponent, 0, distance / 2));
    for (const point of [a.feet, a.head, b.feet, b.head]) {
      expect(Math.abs(point.x)).toBeLessThan(1);
      expect(Math.abs(point.y)).toBeLessThan(1);
    }
    expect(a.x).toBeLessThan(0);
    expect(b.x).toBeGreaterThan(0);
    if (distance <= 8) {
      const tanHalfWidth = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
      expect(((b.x - a.x) / 2) * 2 * Math.min(a.depth, b.depth) * tanHalfWidth).toBeGreaterThanOrEqual(0.9);
    }
  });

  it('shows them large, from a low camera, at 3 m', () => {
    const { camera, a, b } = settle(fighter(player, 0, -1.5), fighter(opponent, 0, 1.5));
    // Someone smaller than Juno fills less of it, someone taller than Tamsin more.
    expect(a.size).toBeGreaterThanOrEqual(0.42 * Math.min(1, HEIGHT[player] / HEIGHT.juno));
    expect(a.size).toBeLessThanOrEqual(0.48 * Math.max(1, HEIGHT[player] / HEIGHT.tamsin));
    expect(b.size).toBeGreaterThanOrEqual(0.3 * Math.min(1, HEIGHT[opponent] / HEIGHT.juno));
    expect(camera.position.y).toBeGreaterThanOrEqual(1.7);
    expect(camera.position.y).toBeLessThanOrEqual(2.1);
  });

  it.each(DISTANCES)('keeps a full jump in frame %f m apart', (distance) => {
    for (const [ay, by] of [[1.5, 0], [0, 1.5], [1.5, 1.5]] as const) {
      const { a, b } = settle(fighter(player, 0, -distance / 2, ay), fighter(opponent, 0, distance / 2, by));
      for (const point of [a.feet, a.head, b.feet, b.head]) {
        expect(Math.abs(point.x)).toBeLessThan(1);
        expect(Math.abs(point.y)).toBeLessThan(1);
      }
    }
  });
});

describe('fight camera movement', () => {
  it('reports the line to the opponent as its yaw', () => {
    const { rig } = settle(fighter('tamsin', 1, 2), fighter('juno', 4, 2));
    expect(rig.yaw).toBeCloseTo(Math.PI / 2, 5);
  });

  it('does not jump when the fighters swap sides over 20 frames', () => {
    const { camera, rig } = setUp();
    const at = (z: number): MatchState => match(fighter('tamsin', 0, 0), fighter('juno', 0.3, z));
    let prev = at(1.5);
    rig.follow(prev, prev, 1, DT, 0);
    const position = camera.position.clone();
    const direction = camera.getWorldDirection(new Vector3());
    let yaw = rig.yaw;
    for (let frame = 1; frame <= 80; frame++) {
      const next = at(1.5 - 3 * Math.min(1, frame / 20));
      rig.follow(prev, next, 1, DT, 0);
      prev = next;
      const facing = camera.getWorldDirection(new Vector3());
      expect(camera.position.distanceTo(position)).toBeLessThan(0.8);
      expect(facing.angleTo(direction)).toBeLessThan(0.2);
      expect(Math.abs(Math.atan2(Math.sin(rig.yaw - yaw), Math.cos(rig.yaw - yaw)))).toBeLessThan(0.06);
      position.copy(camera.position);
      direction.copy(facing);
      yaw = rig.yaw;
    }
  });
});

/** Head and feet inside the picture, and no piece of the ring wall between them and the eye. */
function expectSeen(camera: PerspectiveCamera, f: FighterState): void {
  const seen = onScreen(camera, f);
  for (const point of [seen.feet, seen.head]) {
    expect(Math.abs(point.x)).toBeLessThan(1);
    expect(Math.abs(point.y)).toBeLessThan(1);
  }
  const eye = camera.position;
  const sample = new Vector3();
  for (const y of [f.y + 0.05, f.y + HEIGHT[f.id]]) {
    for (let k = 1; k < 200; k++) {
      sample.set(f.x, y, f.z).lerp(eye, k / 200);
      const r = Math.hypot(sample.x, sample.z);
      if (r < 16.96 || r > 17.74 || sample.y > 0.9) continue;
      // The arena cuts away what of the wall is this close to an eye outside the court.
      expect(Math.hypot(eye.x, eye.z)).toBeGreaterThan(16.8);
      expect(Math.hypot(sample.x - eye.x, sample.z - eye.z)).toBeLessThan(9);
    }
  }
}

const HIGH = [0, 1, 2, 2.75, 3.5];
const APART = [1, 1.2, 2, 3, 5, 8, 12];
/** The middle of the line between them: the middle of the court, and as close to the wall as it goes. */
const PLACES: readonly [string, number, number][] = [
  ['in the middle', 0, 0], ['by the far wall', 0, 1], ['by the near wall', 0, -1], ['by the right wall', 1, 0], ['by the left wall', -1, 0],
];

describe.each(PAIRS)('fight camera in the air, %s against %s', (player, opponent) => {
  it.each(PLACES)('holds heads and feet %s', (_name, px, pz) => {
    for (const distance of APART) {
      // Along the wall and toward it: each pair is turned both ways round the line to the middle.
      for (const turn of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        const dx = (Math.sin(turn) * distance) / 2;
        const dz = (Math.cos(turn) * distance) / 2;
        const reach = 16.55 - distance / 2;
        const cx = px * reach;
        const cz = pz * reach;
        for (const ay of HIGH) {
          for (const by of HIGH) {
            const a = fighter(player, cx - dx, cz - dz, ay);
            const b = fighter(opponent, cx + dx, cz + dz, by);
            if (Math.hypot(a.x, a.z) > 16.56 || Math.hypot(b.x, b.z) > 16.56) continue;
            const { camera } = settle(a, b);
            expectSeen(camera, a);
            expectSeen(camera, b);
          }
        }
      }
    }
  });

  it('rises with both within a quarter of a second, from rest', () => {
    const ground = match(fighter(player, 0, -1), fighter(opponent, 0, 1));
    const up = match(fighter(player, 0, -1, 2.5), fighter(opponent, 0, 1, 2.5));
    const { camera, rig } = setUp();
    rig.follow(ground, ground, 1, DT, 0);
    const from = camera.position.y;
    const size = onScreen(camera, ground.fighters[0]).size;
    rig.follow(up, up, 1, DT, 0);
    const first = camera.position.y - from;
    for (let k = 1; k < 15; k++) rig.follow(up, up, 1, DT, 0);
    expect(first).toBeLessThan(0.2);
    expect(camera.position.y - from).toBeGreaterThan(2);
    for (let k = 0; k < 60; k++) rig.follow(up, up, 1, DT, 0);
    expect(camera.position.y - from).toBeCloseTo(2.5, 2);
    expect(onScreen(camera, up.fighters[0]).size).toBeCloseTo(size, 2);
  });

  it('keeps both in the picture all the way up', () => {
    const { camera, rig } = setUp();
    let prev = match(fighter(player, 0, -0.6), fighter(opponent, 0, 0.6));
    rig.follow(prev, prev, 1, DT, 0);
    for (let k = 1; k <= 40; k++) {
      // The one thrown goes first, the chaser twelve ticks up after them.
      const by = Math.min(3, k * 0.17);
      const ay = Math.min(3, Math.max(0, k - 8) * 0.25);
      const next = match(fighter(player, 0, -0.6, ay), fighter(opponent, 0, 0.6, by));
      rig.follow(prev, next, 1, DT, 0);
      prev = next;
      expectSeen(camera, next.fighters[0]);
      expectSeen(camera, next.fighters[1]);
    }
  });
});

/** Where feet and head of a place in the world are in a picture of 1280x720. */
function pixels(camera: PerspectiveCamera, f: FighterState): Vector3[] {
  camera.updateMatrixWorld();
  return [0, HEIGHT[f.id]].map((y) => new Vector3(f.x, f.y + y, f.z).project(camera).multiply(new Vector3(640, 360, 0)));
}

/** The most that the camera shifts a fighter who stands still from one picture to the next. */
const MOST_SHIFT = 46;
/** The lowest edge of the bars at the top of the screen, in the camera's -1..1. */
const UNDER_BARS = 1 - (2 * 76) / 720;

/** One picture on: the eye and the view may only have moved a little, or it was a cut. */
function step(rig: ReturnType<typeof createCameraRig>, camera: PerspectiveCamera, prev: MatchState, now: MatchState, metres: number, turn: number, player: 0 | null = 0): void {
  const eye = camera.position.clone();
  const view = camera.getWorldDirection(new Vector3());
  rig.follow(prev, now, 1, DT, player);
  expect(camera.position.distanceTo(eye)).toBeLessThan(metres);
  expect(camera.getWorldDirection(new Vector3()).angleTo(view)).toBeLessThan(turn);
}

/** `slipper` goes from in front of the other to 1.5 m behind them, as the fight does it. Runs a second of pictures. */
function slip(slipper: 0 | 1, apart: number, high: number, each: (camera: PerspectiveCamera, state: MatchState, frame: number, shift: number) => void): number {
  const { camera, rig } = setUp();
  const other = slipper === 0 ? 1 : 0;
  const before = match(fighter('tamsin', 0, -apart / 2, high), fighter('juno', 0, apart / 2, high));
  for (let k = 0; k < 60; k++) rig.follow(before, before, 1, DT, 0);
  const after = structuredClone(before);
  const gone = after.fighters[slipper];
  const stays = after.fighters[other];
  gone.z = stays.z + Math.sign(stays.z) * 1.5;
  gone.y = 0;
  gone.action = 'slip';
  let hidden = 0;
  let from = before;
  for (let frame = 0; frame < 60; frame++) {
    const was = pixels(camera, stays);
    step(rig, camera, from, after, 1.3, 0.18);
    from = after;
    const is = pixels(camera, stays);
    each(camera, after, frame, Math.max(...is.map((point, k) => point.distanceTo(was[k]!))));
    const view = camera.getWorldDirection(new Vector3());
    const aside = Math.abs((gone.z - stays.z) * view.x) / Math.hypot(view.x, view.z);
    if (aside < 0.4 && gone.y === stays.y) hidden++;
  }
  return hidden;
}

describe('after a slip', () => {
  it.each([[0, 1.2], [0, 2], [1, 1.2], [1, 2]] as const)('of fighter %i, %f m apart, the picture swings round evenly', (slipper, apart) => {
    let total = 0;
    let late = 0;
    const hidden = slip(slipper, apart, 0, (camera, state, frame, shift) => {
      expect(shift).toBeLessThan(MOST_SHIFT);
      if (frame === 0) expect(shift).toBeLessThan(8);
      total += shift;
      if (frame >= 36) late += shift;
      expectSeen(camera, state.fighters[0]);
      expectSeen(camera, state.fighters[1]);
    });
    expect(late).toBeLessThan(total * 0.05);
    expect(hidden).toBeLessThanOrEqual(8);
  });

  it.each([0, 1] as const)('of fighter %i out of the air, the one still up there does not jump and the other is found before they can act', (slipper) => {
    slip(slipper, 1.2, 2.5, (camera, state, frame, shift) => {
      expect(shift).toBeLessThan(MOST_SHIFT);
      expectSeen(camera, state.fighters[slipper === 0 ? 1 : 0]);
      if (frame >= 12) expectSeen(camera, state.fighters[slipper]);
    });
  });

  it('nobody is framed half way', () => {
    const { camera, rig } = setUp();
    const before = match(fighter('tamsin', 0, -1), fighter('juno', 0, 1));
    rig.follow(before, before, 1, DT, 0);
    const after = structuredClone(before);
    after.fighters[1].z = -2.5;
    after.fighters[1].action = 'slip';
    const again = setUp();
    again.rig.follow(before, before, 1, DT, 0);
    rig.follow(before, after, 0.1, DT, 0);
    again.rig.follow(before, after, 0.9, DT, 0);
    for (let k = 0; k < 15; k++) {
      expect(again.camera.position.distanceTo(camera.position)).toBeLessThan(1e-6);
      rig.follow(after, after, 1, DT, 0);
      again.rig.follow(after, after, 1, DT, 0);
    }
  });
});

describe('a view that never jumps', () => {
  it('holds a standing fighter still while the other charges 0.6 m a tick at them', () => {
    const { camera, rig } = setUp();
    const at = (z: number): MatchState => match(fighter('tamsin', 0, 0), fighter('juno', 0.4, z));
    let prev = at(7);
    rig.follow(prev, prev, 1, DT, 0);
    for (let k = 1; k <= 40; k++) {
      const next = at(Math.max(1.2, 7 - k * 0.6));
      const was = pixels(camera, next.fighters[0]);
      step(rig, camera, prev, next, 1, 0.11);
      prev = next;
      for (const [i, point] of pixels(camera, next.fighters[0]).entries()) expect(point.distanceTo(was[i]!)).toBeLessThan(MOST_SHIFT);
    }
  });

  it('cuts to a new round at once', () => {
    const { camera, rig } = setUp();
    const end = match(fighter('tamsin', 9, 4), fighter('juno', 10, 4));
    rig.follow(end, end, 1, DT, 0);
    const start = match(fighter('tamsin', 0, -3), fighter('juno', 0, 3));
    start.phase = 'intro';
    rig.follow(start, start, 1, DT, 0);
    const first = camera.position.clone();
    for (let k = 0; k < 60; k++) rig.follow(start, start, 1, DT, 0);
    expect(camera.position.distanceTo(first)).toBeLessThan(0.01);
  });

  it('keeps heads under the health bars, however high the two are', () => {
    for (const distance of APART) {
      for (const ay of HIGH) {
        for (const by of HIGH) {
          const { a, b } = settle(fighter('tamsin', 0, -distance / 2, ay), fighter('juno', 0, distance / 2, by));
          expect(Math.max(a.head.y, b.head.y)).toBeLessThan(UNDER_BARS);
        }
      }
    }
  });
});

describe('a hard shake', () => {
  it('pushes in for a tenth of a second, a softer one does not', () => {
    const state = match(fighter('tamsin', 0, -1), fighter('juno', 0, 1));
    const { camera, rig } = setUp();
    rig.follow(state, state, 1, DT, 0);
    const wide = camera.fov;
    const half = (fov: number): number => Math.tan((fov * Math.PI) / 360);
    rig.shake(0.6);
    rig.follow(state, state, 1, DT, 0);
    expect(camera.fov).toBeCloseTo(wide, 4);
    rig.shake(0.95);
    rig.follow(state, state, 1, DT, 0);
    expect(half(camera.fov) / half(wide)).toBeCloseTo(0.96, 3);
    for (let k = 0; k < 7; k++) rig.follow(state, state, 1, DT, 0);
    expect(camera.fov).toBeCloseTo(wide, 4);
  });
});

describe('a roll that goes through the other', () => {
  /** The first rolls from 1 m in front of the other to 2.4 m behind, as the fight moves it. */
  function roll(each: (yaw: number, frame: number, camera: PerspectiveCamera, state: MatchState) => void): void {
    const { camera, rig } = setUp();
    const roller = fighter('tamsin', 0, -0.5);
    const still = fighter('juno', 0, 0.5);
    let before = match({ ...roller }, { ...still });
    rig.follow(before, before, 1, DT, 0);
    roller.action = 'roll';
    for (let frame = 1; frame <= 90; frame++) {
      const tick = Math.min(28, frame);
      roller.z = -0.5 + (3.4 * tick) / 28;
      if (frame > 28) roller.action = 'idle';
      const now = match({ ...roller }, { ...still });
      rig.follow(before, now, 1, DT, 0);
      before = now;
      each(rig.yaw, frame, camera, now);
    }
  }

  it('turns the view round without a whip and ends with forward toward them', () => {
    const last = new Vector3();
    const way = new Vector3();
    let most = 0;
    let end = 0;
    roll((yaw, frame, camera) => {
      camera.getWorldDirection(way);
      way.y = 0;
      way.normalize();
      if (frame > 1) most = Math.max(most, last.angleTo(way));
      last.copy(way);
      end = yaw;
    });
    expect(most).toBeLessThan(0.12);
    expect(Math.abs(Math.abs(end) - Math.PI)).toBeLessThan(0.05);
  });
});

describe('a throw', () => {
  it('comes in on the two by no more than 8 % and keeps both in the picture', () => {
    const { camera, rig } = setUp();
    const a = fighter('tamsin', 0, -0.45);
    const b = fighter('juno', 0, 0.45);
    const idle = match(a, b);
    rig.follow(idle, idle, 1, DT, 0);
    const wide = camera.fov;
    const held = match({ ...a, action: 'throwing' }, { ...b, action: 'held' });
    for (let frame = 0; frame < 40; frame++) rig.follow(held, held, 1, DT, 0);
    const share = 1 - Math.tan((camera.fov * Math.PI) / 360) / Math.tan((wide * Math.PI) / 360);
    expect(share).toBeGreaterThan(0.02);
    expect(share).toBeLessThanOrEqual(0.08);
    for (const f of [a, b]) {
      const { feet, head } = onScreen(camera, f);
      for (const point of [feet, head]) {
        expect(Math.abs(point.x)).toBeLessThan(1);
        expect(Math.abs(point.y)).toBeLessThan(1);
      }
    }
    for (let frame = 0; frame < 60; frame++) rig.follow(idle, idle, 1, DT, 0);
    expect(camera.fov).toBeCloseTo(wide, 1);
  });
});

describe.each(PAIRS)('the camera for two people, %s against %s', (one, other) => {
  const level = (a: FighterState, b: FighterState) => {
    const { camera, rig } = setUp();
    const state = match(a, b);
    for (let k = 0; k < 90; k++) rig.follow(state, state, 1, DT, null);
    return { camera, rig, state, a: onScreen(camera, a), b: onScreen(camera, b) };
  };

  it('shows both the same size while they stand 3 to 8 m apart, the first on the left', () => {
    for (const distance of [3, 4, 5, 6.5, 8]) {
      for (const [px, pz, turn] of [[0, 0, 0], [3, -2, 1], [-4, 5, 2.5], [0, 0, -2]] as const) {
        const dx = (Math.sin(turn) * distance) / 2;
        const dz = (Math.cos(turn) * distance) / 2;
        const { a, b } = level(fighter(one, px - dx, pz - dz), fighter(other, px + dx, pz + dz));
        expect(a.x).toBeLessThan(0);
        expect(b.x).toBeGreaterThan(0);
        // A metre of one is as large as a metre of the other.
        const share = (a.size / HEIGHT[one]) / (b.size / HEIGHT[other]);
        expect(share).toBeGreaterThan(0.9);
        expect(share).toBeLessThan(1.1);
        for (const point of [a.feet, a.head, b.feet, b.head]) {
          expect(Math.abs(point.x)).toBeLessThan(1);
          expect(Math.abs(point.y)).toBeLessThan(1);
        }
      }
    }
  });

  it.each(PLACES)('holds heads and feet %s', (_name, px, pz) => {
    for (const distance of APART) {
      for (const turn of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        const dx = (Math.sin(turn) * distance) / 2;
        const dz = (Math.cos(turn) * distance) / 2;
        const reach = 16.55 - distance / 2;
        const a = fighter(one, px * reach - dx, pz * reach - dz);
        const b = fighter(other, px * reach + dx, pz * reach + dz);
        if (Math.hypot(a.x, a.z) > 16.56 || Math.hypot(b.x, b.z) > 16.56) continue;
        const { camera } = level(a, b);
        expectSeen(camera, a);
        expectSeen(camera, b);
      }
    }
  });
});

describe('the camera for two people', () => {
  it('turns the stick by what is seen: right on screen is toward the one on the right', () => {
    const { rig } = setUp();
    const state = match(fighter('tamsin', -2, 1), fighter('juno', 2, 1));
    rig.follow(state, state, 1, DT, null);
    // Screen right is (-cos, sin) of the yaw.
    expect(-Math.cos(rig.yaw)).toBeCloseTo(1, 5);
    expect(Math.sin(rig.yaw)).toBeCloseTo(0, 5);
  });

  it('does not go round when they change sides', () => {
    const { camera, rig } = setUp();
    const at = (x: number): MatchState => match(fighter('tamsin', -x, 0), fighter('juno', x, 0.3));
    let prev = at(1.5);
    rig.follow(prev, prev, 1, DT, null);
    for (let frame = 1; frame <= 60; frame++) {
      const next = at(1.5 - 3 * Math.min(1, frame / 20));
      step(rig, camera, prev, next, 0.8, 0.1, null);
      prev = next;
    }
  });
});
