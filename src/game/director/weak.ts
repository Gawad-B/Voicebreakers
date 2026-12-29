/** The 150-tick versions: no banner, no other world, the same finisher in small. */
import type { FxKind, SfxId } from '../../core/contracts';
import { around, jump, place, pose, VICTIM_AT as D } from './build';
import type { Beat, PlaceKey, PoseSpan, Timeline } from './types';

const BLOWS_FROM = 24;
const WIND = 84;
const LAND = 90;

export interface WeakUlt {
  /** Height of the attacker's eyes. */
  eye: number;
  /** Ticks from one blow to the next. */
  ticks: number;
  /** Blows from all round the victim, ending on the far side. Otherwise from a step in front. */
  circles: boolean;
  opening: SfxId;
  /** How far through the finishing pose the victim is struck. */
  swung: number;
  /** What bursts out of the victim at the end. */
  finish: FxKind;
}

export function weak({ eye, ticks, circles, opening, swung, finish }: WeakUlt): Timeline {
  const blows: PoseSpan[] = [];
  const places: PlaceKey[] = circles ? [] : [jump(BLOWS_FROM, D - 1, 0, 0, 0)];
  const beats: Beat[] = [{ at: 2, sfx: opening }];
  for (let at = BLOWS_FROM, k = 0; at < WIND; at += ticks, k++) {
    const height = 0.9 + (k % 3) * 0.25;
    if (circles) {
      const angle = 0.8 + k * 2.5;
      places.push(around(at, angle, 1.5));
      blows.push(pose(at, at + ticks, 'strike', 0.18 + (k % 3) * 0.33));
      beats.push({ at, sfx: 'clash', rate: 0.9 + k * 0.08, fx: 'slash', pos: [D, 0, height], dir: [Math.cos(angle * 1.7), Math.sin(angle * 1.7), 0.3], scale: 1.4, color: 0x9ff4ee });
    } else {
      beats.push({ at, sfx: 'clash', fx: 'impactLight', pos: [D - 0.35, ((k % 2) - 0.5) * 0.3, height], dir: [1, 0, 0.1], shake: 0.25 });
    }
  }
  if (!circles) for (let at = BLOWS_FROM; at < WIND; at += 20) blows.push(pose(at, at + 20, 'strike', 0, 1));
  places.push(circles ? jump(WIND, D + 2.5, 0, 0, Math.PI) : place(WIND, D - 1, 0, 0, 0));

  beats.push({ at: LAND - 70, sfx: 'ultRise' });
  beats.sort((a, b) => a.at - b.at);

  return {
    duration: 150,
    cutIn: false,
    mood: 'dusk',
    blend: [{ at: 0, value: 0 }],
    glow: [{ at: 0, value: 0 }, { at: 24, value: 0.6 }, { at: 120, value: 0 }],
    shots: [
      { from: 0, to: BLOWS_FROM, eye: [1.9, 0.4, eye], eyeEnd: [1.5, 0.3, eye], look: [0, 0, eye - 0.1], fov: 36 },
      { from: BLOWS_FROM, to: 54, eye: [5.6, 4.2, 1.4], look: [5.6, 0, 1.05], fov: 42 },
      { from: 54, to: WIND, eye: [2.6, 2.4, 1.1], look: [D - 0.3, 0, 1.05], fov: 42 },
      { from: WIND, to: 114, eye: [6.8, 4.6, 1], look: [6.8, 0, 1.3], fov: 48 },
      { from: 114, to: 150, eye: [-2.8, 1.1, 0.65], eyeEnd: [-2.5, 1, 0.65], look: [0.8, -0.1, 1.15], fov: 45 },
    ],
    attacker: [
      pose(0, BLOWS_FROM, 'charge', 0, 1),
      ...blows,
      pose(WIND, LAND, 'finish', 0, swung),
      pose(LAND, 100, 'finish', swung, 1),
      pose(100, 114, 'finish', 1),
      pose(114, 150, 'aftermath', 0.3, 1),
    ],
    victim: [
      pose(0, BLOWS_FROM, 'victim', 0),
      pose(BLOWS_FROM, WIND, 'victim', 0.08, 0.95),
      pose(WIND, LAND, 'victim', 0.3),
      pose(LAND, 108, 'victimAir', 0, 1),
      pose(108, 122, 'fall'),
      pose(122, 150, 'down'),
    ],
    attackerPath: [place(0, 0, 0, 0, 0), ...places, jump(114, 0, 0, 0, Math.PI), place(132, 0, 0, 0, Math.PI), place(146, 0, 0, 0, 0)],
    victimPath: [place(0, D, 0, 0, Math.PI), place(LAND, D, 0, 0, Math.PI), place(106, D, 0, 2.5, Math.PI), place(122, D, 0, 0, Math.PI)],
    beats: [
      ...beats,
      { at: LAND, sfx: 'ultBoom' },
      { at: LAND, sfx: 'hitLaunch', fx: 'impactHeavy', pos: [D - 0.3, 0, 1.2], dir: [1, 0, 0.6], scale: 1.6, shake: 1 },
      { at: LAND, fx: finish, pos: [D, 0, 1], scale: 1.3 },
      { at: 122, fx: 'dust', pos: [D, 0, 0.1], scale: 1.3, sfx: 'fall' },
    ],
  };
}
