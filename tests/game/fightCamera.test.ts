import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { CameraRig, CameraShot } from '../../src/core/contracts';
import type { FighterAction, FighterId, InputFrame, MatchState } from '../../src/core/types';
import { createFightCamera, viewOf, type View } from '../../src/game/fightCamera';
import { createCameraRig } from '../../src/render/cameraRig';
import { ARENA_RADIUS, TAG_HEIGHT } from '../../src/sim/constants';
import { copyMatch } from '../../src/sim/match';
import { DROP_TICKS } from '../../src/sim/tag';
import { fight, input, step } from '../sim/helpers';

/** The end of a round that Tamsin has won, on time or by a knockout. */
function ended(action: FighterAction, foeHp: number) {
  const s = fight();
  s.phase = 'ko';
  s.winner = 0;
  s.fighters[0].action = action;
  s.fighters[1].hp = foeHp;
  return s;
}

describe('the view at the end of a round', () => {
  it('on time follows both for as long as the winner flies, lies or gets up, and only then shows the winner', () => {
    const s = fight();
    const [winner, loser] = s.fighters;
    loser.hp = winner.hp / 2;
    // The round that decides the match: only that one has an end to look at.
    s.wins[0] = 1;
    Object.assign(winner, { action: 'launched', actionTick: 0, y: 1.6, vy: 5, vz: -4 });
    s.timer = 1;
    const seen: [View, FighterAction][] = [];
    for (let k = 0; k < 400 && s.phase !== 'matchEnd'; k++) {
      step(s, input(), input());
      const view = viewOf(s, 0);
      if (s.phase === 'ko' && view !== seen.at(-1)?.[0]) seen.push([view, winner.action]);
      if (view === 'winner') expect(['idle', 'win']).toContain(winner.action);
    }
    expect(seen[0]).toEqual(['follow', 'launched']);
    expect(seen.length).toBeLessThanOrEqual(2);
    expect(winner.action).not.toBe('launched');
  });

  it('on time shows a winner who stands at once', () => {
    expect(viewOf(ended('idle', 40), 0)).toBe('winner');
  });

  it('after a knockout shows both from the side, then the winner', () => {
    const s = ended('attack', 0);
    expect(viewOf(s, 0.5)).toBe('koSide');
    expect(viewOf(s, 0)).toBe('winner');
  });

  it.each<FighterAction>(['hit', 'launched', 'splat', 'down', 'getup'])('after a knockout stays at the side of a winner in %s', (action) => {
    expect(viewOf(ended(action, 0), 0)).toBe('koSide');
  });

  it('goes on following after a round that is lost while the fight goes on', () => {
    const s = fight();
    Object.assign(s.fighters[1], { action: 'down', fallen: 60 });
    expect(viewOf(s, 0)).toBe('follow');
  });
});

describe('the view of a partner dropping in', () => {
  /** What they do `n` ticks after the switch. */
  type Press = (n: number) => Partial<InputFrame>;

  /** Through the real rules and the real rig: how far the view tilts and widens from each tick to the next, from the switch on. */
  function drop(partner: FighterId, gap: number, press: Press) {
    const s = fight({ fighters: ['juno', 'tamsin'], partners: [partner, 'ibo'], roundSeconds: 0 }, gap);
    const prev = fight({ fighters: ['juno', 'tamsin'], partners: [partner, 'ibo'], roundSeconds: 0 }, gap);
    const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 200);
    const rig = createCameraRig(camera);
    const view = createFightCamera();
    const ahead = new Vector3();
    const pitch = (): number => (Math.asin(camera.getWorldDirection(ahead).y) * 180) / Math.PI;
    const look = (buttons: InputFrame): void => {
      copyMatch(s, prev);
      step(s, buttons);
      const { y } = s.fighters[0];
      view.update(rig, prev, s, 1, 1 / 60, 0, () => {});
      expect(s.fighters[0].y).toBe(y);
    };
    for (let k = 0; k < 120; k++) look(input());
    const ticks: { n: number; y: number; tilt: number; wider: number }[] = [];
    for (let n = 0; n < 140; n++) {
      const before = { pitch: pitch(), fov: camera.fov };
      look(input(n === 0 ? { tag: true } : press(n)));
      ticks.push({ n, y: s.fighters[0].y, tilt: Math.abs(pitch() - before.pitch), wider: Math.abs(camera.fov - before.fov) });
    }
    expect(s.fighters[0].id).toBe(partner);
    return ticks;
  }

  const STAYS: readonly [string, FighterId, Press][] = [
    ['Marlo hovering', 'marlo', (n) => ({ jump: n > 4 })],
    ['Quill with an early second jump', 'quill', (n) => ({ jump: n >= 10 })],
    ['Quill with a late second jump', 'quill', (n) => ({ jump: n >= 18 })],
  ];
  it.each(STAYS.flatMap(([name, ...how]) => [[name, 2, ...how], [name, 5, ...how]] as const))('never jerks: %s, from %i m', (_name, gap, partner, press) => {
    const ticks = drop(partner, gap, press);
    // They are still up there long after a plain drop is over.
    expect(ticks[DROP_TICKS + 5]!.y).toBeGreaterThan(1.5);
    expect(Math.max(...ticks.map((t) => t.tilt))).toBeLessThan(2.5);
    expect(Math.max(...ticks.map((t) => t.wider))).toBeLessThan(2);
  });

  it('follows whoever has been down as anybody else, from their first jump on', () => {
    const heights: [number, number][] = [];
    const s = fight({ partners: ['marlo', 'ibo'] }, 3);
    const rig = { follow: (_prev: typeof s, now: typeof s) => { heights.push([now.fighters[0].y, s.fighters[0].y]); }, release: () => {}, setShot: () => {} };
    const view = createFightCamera();
    let landed = -1;
    for (let n = 0; n < 60; n++) {
      step(s, input({ tag: n === 0, jump: landed >= 0 && n === landed + 1 }));
      view.update(rig as never, s, s, 1, 1 / 60, 0, () => {});
      if (landed < 0 && n > 0 && s.fighters[0].y === 0) landed = n;
    }
    expect(landed).toBeGreaterThan(0);
    expect(heights[0]![1]).toBeGreaterThan(TAG_HEIGHT - 0.1);
    for (const [seen, real] of heights.slice(0, landed)) expect(seen).toBeLessThan(real * 0.61);
    const after = heights.slice(landed);
    expect(Math.max(...after.map(([, real]) => real))).toBeGreaterThan(0.5);
    for (const [seen, real] of after) expect(seen).toBe(real);
  });
});

describe('the view for two people', () => {
  function shotOf(equals: boolean, s: MatchState): { follow: (number | null)[]; shot: CameraShot | null } {
    const out: { follow: (number | null)[]; shot: CameraShot | null } = { follow: [], shot: null };
    const rig = {
      follow: (_prev: MatchState, _now: MatchState, _alpha: number, _dt: number, player: number | null) => { out.follow.push(player); },
      release: () => {},
      setShot: (shot: CameraShot) => { out.shot = shot; },
    };
    const view = createFightCamera();
    view.reset(equals);
    view.update(rig as unknown as CameraRig, s, s, 1, 1 / 60, 0, () => {});
    return out;
  }

  it('never looks over one shoulder', () => {
    const s = fight();
    Object.assign(s, { phase: 'intro', phaseTick: 75 });
    expect(shotOf(false, s).shot).not.toBeNull();
    expect(shotOf(true, s)).toEqual({ follow: [null], shot: null });
  });

  it.each([0, 1] as const)('shows the owner of the window, fighter %i, clear of the middle', (owner) => {
    const s = fight();
    s.fighters[owner].meter = 100;
    step(s, input({ ult: owner === 0 }), input({ ult: owner === 1 }));
    const { shot } = shotOf(true, s);
    const camera = new PerspectiveCamera(shot!.fov, 16 / 9);
    camera.position.copy(shot!.position);
    camera.lookAt(shot!.target);
    camera.updateMatrixWorld();
    const f = s.fighters[owner];
    const x = new Vector3(f.x, 1, f.z).project(camera).x;
    // Their panel is on their side, so they stand in the other half.
    expect(owner === 0 ? x : -x).toBeGreaterThan(0.25);
  });

  it.each([0, 1] as const)('never has the other one stand before the owner of the window, fighter %i, from 0.9 to 3 m apart', (owner) => {
    const s = fight();
    s.phase = 'ultWindow';
    s.ult = { owner, tier: 'full', signOk: false, shoutOk: false, shoutPower: 0, holdTicks: 0, duration: 0 };
    const me = s.fighters[owner];
    const foe = s.fighters[owner === 0 ? 1 : 0];
    const at = new Vector3();
    const covered: string[] = [];
    // In the middle and near the wall on two sides, the other one in every direction. Right against the wall, at 16.4 m, every
    // shot from in front is turned inward (shots.ts), and there a few directions still cover the owner: not held here.
    for (const [x, z] of [[0, 0], [15, 0], [0, -15]] as const) for (let gap = 0.9; gap < 3.05; gap += 0.1) for (let k = 0; k < 24; k++) {
      const facing = (k * Math.PI) / 12;
      Object.assign(me, { x, z, facing });
      Object.assign(foe, { x: x + Math.sin(facing) * gap, z: z + Math.cos(facing) * gap, facing: facing + Math.PI });
      if (Math.hypot(foe.x, foe.z) > ARENA_RADIUS) continue;
      const { shot } = shotOf(true, s);
      const camera = new PerspectiveCamera(shot!.fov, 16 / 9);
      camera.position.copy(shot!.position);
      camera.lookAt(shot!.target);
      camera.updateMatrixWorld();
      /** Where the middle of a body stands across the picture, and half its width there: a body is 0.6 m wide. */
      const seen = (f: { x: number; z: number }) => {
        at.set(f.x, 1.1, f.z);
        const far = at.distanceTo(camera.position);
        const half = 0.3 / (far * Math.tan((camera.fov * Math.PI) / 360) * (16 / 9));
        return { far, half, x: at.project(camera).x };
      };
      const [mine, theirs] = [seen(me), seen(foe)];
      if (theirs.far < mine.far && Math.abs(theirs.x - mine.x) < theirs.half + mine.half) covered.push(`${gap.toFixed(1)} m at ${x}, ${z}, ${k * 15} degrees`);
    }
    expect(covered).toEqual([]);
  });
});
