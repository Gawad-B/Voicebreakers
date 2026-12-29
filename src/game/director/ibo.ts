/** Minori: an orchard grows, a root carries the foe from trunk to trunk, and one clap shuts it. */
import { clamp01, easeInOutCubic, easeOutCubic, lerp, smoothstep } from '../../core/math';
import { place, pose, VICTIM_AT as D } from './build';
import type { Beat, Local, PlaceKey, PoseSpan, ShotSpan, Timeline } from './types';

const LAND = 360;
const SWING_FROM = 140;
const SWING = 40;
/** Of each swing: the foe comes free, hangs at the top and strikes the trunk. */
const PEEL = 12;
const TOP = 26;
const STRIKE = 34;
export const IBO_LEAF = 0x8cbb45;
const DUSTY = 0xd8b98c;

export interface Tree { f: number; r: number; scale: number; turn: number }

/** The four that are struck, in the order of the swings: left, right, far left and the biggest. */
export const STRUCK: readonly Tree[] = [
  { f: 3.8, r: -4.6, scale: 1, turn: 0.4 },
  { f: 5.2, r: 4.8, scale: 1.07, turn: 2.9 },
  { f: 10.2, r: -5.2, scale: 0.94, turn: 4.4 },
  { f: 11.2, r: 1.9, scale: 1.34, turn: 1.6 },
];
/**
 * How high the feet are at each blow, how high the arc climbs, and how far before the middle of the trunk it ends, and
 * where the camera that sees it stands: each to the side of the flight, far enough from every crown, and low enough
 * under the struck one's that the body stands against sky or grass.
 */
const BLOWS: readonly { u: number; apex: number; short: number; eye: Local; eyeEnd: Local; fov: number }[] = [
  // Over his shoulder, with a long glass.
  { u: 0.35, apex: 2.1, short: 1.55, eye: [-4.9, 0.45, 1.5], eyeEnd: [-4.3, 0.3, 1.5], fov: 27 },
  // Close beside it.
  { u: 0.35, apex: 2.3, short: 1.1, eye: [-1.5, 5.4, 0.9], eyeEnd: [-0.9, 5.1, 0.9], fov: 34 },
  // From high above.
  { u: 0.35, apex: 2.6, short: 1.35, eye: [15.4, -3, 3], eyeEnd: [14.8, -2.8, 2.7], fov: 34 },
  // From below, looking up, and back toward him.
  { u: 0.8, apex: 3, short: 1.6, eye: [15.6, -2.3, 0.5], eyeEnd: [15.1, -2, 0.5], fov: 36 },
];
/** From the feet to the middle of one who stands upright. */
const MIDDLE = 0.9;
/** The trunk's own radius at the height of a blow, at size 1. */
const BARK = 0.34;

/** Where the foe is, up and turned, at a tick. */
interface At { at: number; f: number; r: number; u: number; yaw: number }

/** The nearest turn to `from` that faces as `to` does, so that nothing spins the long way round. */
const near = (from: number, to: number): number => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));
/** A yaw that faces along (f, r). */
const facing = (f: number, r: number): number => Math.atan2(-r, f);

const flight: At[] = [{ at: 0, f: D, r: 0, u: 0, yaw: Math.PI }];
const struckAt: { f: number; r: number; u: number }[] = [];
/** Behind the struck one's back, on the far side from the camera. */
const bark: Local[] = [];

let from = flight[0]!;
let awayF = 0;
let awayR = 0;
STRUCK.forEach((tree, k) => {
  const blow = BLOWS[k]!;
  const t0 = SWING_FROM + k * SWING;
  const d = Math.hypot(from.f - tree.f, from.r - tree.r);
  const nf = (from.f - tree.f) / d;
  const nr = (from.r - tree.r) / d;
  const end = { f: tree.f + nf * blow.short * tree.scale, r: tree.r + nr * blow.short * tree.scale, u: blow.u };
  // The back meets the trunk, so the face looks where it came from.
  // Turned half to the camera from there, so that head, arms and legs show.
  const sight = Math.hypot(blow.eyeEnd[0] - end.f, blow.eyeEnd[1] - end.r);
  const cf = (blow.eyeEnd[0] - end.f) / sight;
  const cr = (blow.eyeEnd[1] - end.r) / sight;
  const yaw = near(from.yaw, facing(nf + cf * 0.9, nr + cr * 0.9));
  flight.push({ ...from, at: t0 + 6 });
  const loose = { f: from.f + awayF * 0.35, r: from.r + awayR * 0.35, u: from.u + 0.15 };
  flight.push({ ...loose, at: t0 + PEEL, yaw: from.yaw });
  const midU = 2 * blow.apex - (loose.u + end.u) / 2;
  for (const tau of [14, 17, 20, 23, TOP, 28, 30, 32, STRIKE]) {
    // Slower and slower up to the top, then thrown down.
    const s = tau <= TOP ? 0.5 * easeOutCubic((tau - PEEL) / (TOP - PEEL)) : 0.5 + 0.5 * ((tau - TOP) / (STRIKE - TOP)) ** 2;
    const a = (1 - s) ** 2;
    const m = 2 * s * (1 - s);
    const b = s * s;
    flight.push({
      at: t0 + tau,
      f: a * loose.f + m * ((loose.f + end.f) / 2) + b * end.f,
      r: a * loose.r + m * ((loose.r + end.r) / 2) + b * end.r,
      u: a * loose.u + m * midU + b * end.u,
      yaw: lerp(from.yaw, yaw, smoothstep(clamp01((tau - PEEL) / 18))),
    });
  }
  struckAt.push({ ...end });
  bark.push([tree.f + nf * BARK * tree.scale - cf * 0.5, tree.r + nr * BARK * tree.scale - cr * 0.5, blow.u + 1]);
  from = flight[flight.length - 1]!;
  awayF = nf;
  awayR = nr;
});
// Set down in the middle, on the spot it stood on.
const high = from;
const home = near(high.yaw, Math.PI);
for (let tau = 300; tau <= 330; tau += 5) {
  const s = easeInOutCubic((tau - 300) / 30);
  flight.push({ at: tau, f: lerp(high.f, D, s), r: lerp(high.r, 0, s), u: lerp(high.u, 0, s) + Math.sin(Math.PI * s) * 0.45, yaw: lerp(high.yaw, home, s) });
}

const victimPath: PlaceKey[] = [
  ...flight.map((k) => place(k.at, k.f, k.r, k.u, k.yaw)),
  // Out of the shut trunks and down.
  place(362, D, 0, 0, home), place(366, D, 0, 0.8, home), place(374, D, 0, 1.15, home), place(386, D, 0, 0, home),
];

/** He stands where he stood and turns after the load. */
const attackerPath: PlaceKey[] = [
  place(0, 0, 0, 0, 0),
  ...flight.slice(1).map((k) => place(k.at, 0, 0, 0, facing(k.f, k.r))),
  place(336, 0, 0, 0, 0),
];

const lead: PoseSpan[] = [
  // The open hands of the strike: a palm, a forearm, a heave, and the crown for the highest.
  pose(140, 166, 'strike', 0), pose(166, 175, 'strike', 0, 0.2), pose(175, 180, 'strike', 0.2, 0.3),
  pose(180, 206, 'strike', 0.3, 0.38), pose(206, 215, 'strike', 0.38, 0.55), pose(215, 220, 'strike', 0.55, 0.66),
  pose(220, 246, 'strike', 0.66, 0.76), pose(246, 255, 'strike', 0.76, 0.9), pose(255, 260, 'strike', 0.9, 1),
  pose(260, 284, 'release', 0.36, 0.48), pose(284, 295, 'release', 0.48, 0.9), pose(295, 300, 'release', 0.9, 1),
];

const thrown: PoseSpan[] = [pose(0, 134, 'victim', 0), pose(134, 146, 'victim', 0.06, 0.35)];
for (let k = 0; k < STRUCK.length; k++) {
  const t0 = SWING_FROM + k * SWING;
  // Flung out in flight, and against the trunk upright with arms and legs apart.
  thrown.push(pose(t0 + 6, t0 + STRIKE, 'victimAir', 0.36, 0.1), pose(t0 + STRIKE, t0 + SWING + 6, 'victimAir', 0.02, 0.08));
}

const blows: Beat[] = STRUCK.flatMap((_, k): Beat[] => {
  const t0 = SWING_FROM + k * SWING;
  const at = bark[k]!;
  const last = k === STRUCK.length - 1;
  return [
    { at: t0 + 7, sfx: 'root', rate: 0.95 - k * 0.07, fx: 'scraps', pos: [struckAt[k]!.f, struckAt[k]!.r, 0.2], scale: 0.7 },
    { at: t0 + STRIKE, sfx: 'splat', rate: 1.05 - k * 0.08, fx: 'impactHeavy', pos: at, scale: 0.7 + k * 0.1, shake: 0.55 + k * 0.15 },
    { at: t0 + STRIKE, sfx: last ? 'hitLaunch' : 'hitHeavy', rate: 1 - k * 0.06, fx: 'scraps', pos: at, color: IBO_LEAF, scale: 1 + k * 0.2 },
    { at: t0 + STRIKE, fx: 'scraps', pos: [at[0], at[1], at[2] + 0.9], scale: 0.9 + k * 0.2 },
  ];
});

/** The dust where each tree breaks the grass, as it does so. */
const sprouting: Beat[] = [3, 0, 1, 2].map((k, i): Beat => (
  { at: 62 + i * 9, sfx: 'sprout', rate: 1.15 - i * 0.12, fx: 'dust', pos: [STRUCK[k]!.f, STRUCK[k]!.r, 0.1], color: DUSTY, scale: 1.3, shake: 0.2 }
));

const shutDust: Beat[] = Array.from({ length: 6 }, (_, i): Beat => {
  const a = (i / 6) * Math.PI * 2 + 0.3;
  return { at: LAND, fx: 'dust', pos: [D + Math.cos(a) * 1.5, Math.sin(a) * 1.5, 0.15], color: DUSTY, scale: 1.1 };
});

/** Leaves that come down while everything waits. */
const drifting: Beat[] = [302, 316, 330, 342].map((at, i): Beat => (
  { at, fx: 'scraps', pos: [D - 2.4 + (i % 2) * 0.8, (i - 1.5) * 1.5, 3.1], color: i % 2 ? IBO_LEAF : undefined, scale: 0.8 }
));

const beats: Beat[] = [
  { at: 1, sfx: 'sprout', rate: 0.8 },
  { at: 40, sfx: 'root', rate: 1.15, fx: 'dust', pos: [1.5, 0, 0.05], scale: 0.4, color: DUSTY },
  { at: 50, sfx: 'ultBoom', rate: 0.6, fx: 'ring', pos: [0, 0, 0.05], color: IBO_LEAF, scale: 1.7, shake: 0.6 },
  { at: 52, fx: 'scraps', pos: [0, 0, 0.5], scale: 1.5 },
  ...sprouting,
  { at: 110, sfx: 'root', fx: 'dust', pos: [0.9, 0, 0.1], color: DUSTY, scale: 0.8 },
  { at: 134, sfx: 'root', rate: 0.82, fx: 'dust', pos: [D, 0, 0.1], color: DUSTY, shake: 0.35 },
  { at: 136, fx: 'scraps', pos: [D, 0, 0.6] },
  ...blows,
  ...drifting,
  { at: LAND - 70, sfx: 'ultRise' },
  // The only sound of the wait.
  { at: 322, sfx: 'root', rate: 0.62 },
  { at: LAND, sfx: 'ultBoom' },
  { at: LAND, sfx: 'sprout', rate: 0.7, fx: 'ring', pos: [D, 0, 0.06], color: DUSTY, scale: 1.8, shake: 1 },
  { at: LAND, sfx: 'hitLaunch', rate: 0.8, fx: 'impactHeavy', pos: [D - 0.6, 0.5, 1.4], scale: 2.2 },
  { at: LAND, fx: 'scraps', pos: [D, 0, 1.5], color: IBO_LEAF, scale: 2.4 },
  { at: LAND, fx: 'scraps', pos: [D, 0, 2.4], scale: 2.4 },
  ...shutDust,
  { at: LAND + 3, fx: 'scraps', pos: [D - 1.2, 1.2, 2], color: IBO_LEAF, scale: 1.8 },
  { at: LAND + 3, fx: 'scraps', pos: [D + 0.6, -1.4, 1.8], scale: 1.8 },
  { at: 372, sfx: 'root', rate: 0.72, fx: 'scraps', pos: [D, 0, 2.2], scale: 1.4 },
  { at: 386, sfx: 'fall', fx: 'dust', pos: [D + 0.4, 0, 0.1], color: DUSTY, scale: 0.6, shake: 0.35 },
  { at: 402, sfx: 'fall', rate: 0.85 },
];
beats.sort((a, b) => a.at - b.at);

/** Where the middle of the flying one is at `tick`. */
function middleAt(tick: number): Local {
  // Read here and not by the director's own reader, which cannot be reached from a fighter's timeline.
  const next = Math.max(1, flight.findIndex((k) => k.at >= tick));
  const a = flight[next - 1]!;
  const b = flight[next]!;
  const s = clamp01((tick - a.at) / (b.at - a.at));
  return [lerp(a.f, b.f, s), lerp(a.r, b.r, s), lerp(a.u, b.u, s) + MIDDLE];
}

/**
 * For each blow one camera that drifts nearer while its eye follows the load: up to the top of the arc, down to the
 * trunk, and then still on the struck one.
 */
function blowShots(): ShotSpan[] {
  return BLOWS.flatMap((blow, k) => {
    const t0 = SWING_FROM + k * SWING;
    const from = k === 0 ? t0 : t0 + 8;
    const to = k === BLOWS.length - 1 ? t0 + SWING : t0 + SWING + 8;
    const marks = [from, t0 + PEEL + 6, t0 + TOP, t0 + TOP + 4, t0 + STRIKE];
    const cuts = [...marks, to];
    const eyeAt = (tick: number): Local => {
      const s = (tick - from) / (to - from);
      return [lerp(blow.eye[0], blow.eyeEnd[0], s), lerp(blow.eye[1], blow.eyeEnd[1], s), lerp(blow.eye[2], blow.eyeEnd[2], s)];
    };
    const looks = [...marks.map(middleAt), middleAt(t0 + STRIKE)];
    return marks.map((_, i) => i).map((i): ShotSpan => ({
      from: cuts[i]!, to: cuts[i + 1]!, eye: eyeAt(cuts[i]!), eyeEnd: eyeAt(cuts[i + 1]!), look: looks[i]!, lookEnd: looks[i + 1]!, fov: blow.fov,
    }));
  });
}

export const HARVEST: Timeline = {
  duration: 420,
  cutIn: true,
  mood: 'orchard',
  blend: [{ at: 50, value: 0 }, { at: 100, value: 1 }, { at: 388, value: 1 }, { at: 412, value: 0 }],
  glow: [{ at: 24, value: 0 }, { at: 60, value: 0.35 }, { at: 388, value: 0.35 }, { at: 412, value: 0 }],
  shots: [
    // The hand beside the face.
    { from: 0, to: 24, eye: [2.25, 0.1, 1.48], eyeEnd: [1.95, 0.15, 1.46], look: [0, 0.24, 1.82], fov: 36 },
    // Both palms on the floor.
    { from: 24, to: 50, eye: [2.6, 1.7, 0.8], eyeEnd: [2.25, 1.45, 0.65], look: [0.6, 0, 0.62], fov: 44 },
    { from: 50, to: 72, eye: [7.4, 2.3, 0.6], eyeEnd: [7.9, 2.4, 0.65], look: [0, 0, 1.8], lookEnd: [-1, -0.1, 2.2], fov: 46, fovEnd: 50 },
    // The giant: low at his feet, the trees going up behind and over him.
    { from: 72, to: 110, eye: [5.1, 0.5, 0.5], eyeEnd: [4.6, 0.35, 0.5], look: [0, 0, 1.6], lookEnd: [0, 0, 1.8], fov: 40 },
    // Along the grass with the root.
    { from: 110, to: SWING_FROM, eye: [-0.3, 1.6, 1.3], eyeEnd: [3.2, 0.4, 0.8], look: [1.6, 0, 0.6], lookEnd: [5.8, 0, 1], fov: 48 },
    // The four blows, each from its own side.
    ...blowShots(),
    { from: 300, to: 316, eye: [3.7, 1.2, 1.15], eyeEnd: [3.3, 1.05, 1.25], look: [0, 0, 1.55], fov: 46 },
    // Small between the trunks.
    { from: 316, to: 350, eye: [0.5, 5.5, 2.1], eyeEnd: [0.85, 5.15, 2], look: [D, 0, 1.2], fov: 36 },
    { from: 350, to: LAND, eye: [2.45, 1.35, 1.55], eyeEnd: [2.15, 1.25, 1.5], look: [0.65, 0, 1.38], fov: 32, fovEnd: 29 },
    // From outside: the shut trunks, then wider as they burst apart.
    { from: LAND, to: 396, eye: [6, 8.8, 1.6], eyeEnd: [5.4, 10.2, 2.4], look: [D, 0, 1.6], lookEnd: [4.6, 0, 0.9], fov: 36, fovEnd: 40 },
    { from: 396, to: 420, eye: [8.3, 1.5, 0.65], eyeEnd: [9.8, 2.4, 1.3], look: [2, 0.1, 0.8], fov: 42, fovEnd: 50 },
  ],
  attacker: [
    pose(0, 24, 'sign', 0, 1),
    pose(24, 50, 'charge', 0, 1),
    pose(50, 110, 'release', 0, 1),
    pose(110, 140, 'release', 1),
    ...lead,
    pose(300, 350, 'finish', 0, 0.55),
    pose(350, LAND, 'finish', 0.55, 0.66),
    pose(LAND, 396, 'finish', 0.66, 1),
    pose(396, 420, 'aftermath', 0, 1),
  ],
  victim: [
    ...thrown.slice(0, -1),
    pose(294, 306, 'victimAir', 0.07, 0.3),
    pose(306, 330, 'victimAir', 0.3, 0.06),
    pose(330, LAND, 'victim', 0.06, 0.3),
    pose(LAND, 366, 'victim', 0.3),
    pose(366, 386, 'victimAir', 0.15, 0.85),
    pose(386, 402, 'fall'),
    pose(402, 420, 'down'),
  ],
  attackerPath,
  victimPath,
  beats,
};

/** The short one: the tick each thing happens. */
const RISE = 30;
const UP = 62;
const CLAP = 90;
const DROPPED = 106;
/** How far before him the palms meet, and how high the feet of what they meet are. */
const PALMS = 1.15;
const HELD = 0.35;

/** Where the one root has the foe at `tick` of the short one: metres forward of him and up. */
export function weakCarry(tick: number, out: { f: number; u: number }): void {
  const up = smoothstep(clamp01((tick - RISE - 6) / (UP - RISE - 6)));
  const over = clamp01((tick - UP - 4) / (CLAP - UP - 4));
  out.f = lerp(D, PALMS, over * over);
  out.u = lerp(1.5 * up, HELD, over * over);
}

/** The tick of the short one by the pose he is in. */
export function weakTick(name: string, t: number): number {
  if (name === 'charge') return t * 55;
  if (name === 'release') return 56 + (t / 0.45) * 27;
  if (name === 'finish') return t <= 0.66 ? 84 + ((t - 0.35) / 0.31) * 6 : CLAP + ((t - 0.66) / 0.34) * 23;
  return 150;
}

const carried = { f: 0, u: 0 };
const lifted: PlaceKey[] = [place(0, D, 0, 0, Math.PI)];
for (let at = RISE; at <= CLAP; at += 4) {
  weakCarry(at, carried);
  lifted.push(place(at, carried.f, 0, carried.u, Math.PI));
}

export const WINDFALL: Timeline = {
  duration: 150,
  cutIn: false,
  mood: 'dusk',
  blend: [{ at: 0, value: 0 }],
  glow: [{ at: 0, value: 0 }, { at: 24, value: 0.35 }, { at: 120, value: 0 }],
  shots: [
    { from: 0, to: 26, eye: [2.7, 1.6, 0.85], eyeEnd: [2.4, 1.4, 0.75], look: [0.4, 0, 0.98], fov: 44 },
    { from: 26, to: 64, eye: [3.4, 4, 0.8], look: [5.6, 0, 1.6], fov: 48 },
    { from: 64, to: 84, eye: [2.6, 6.6, 1.3], look: [3.1, 0, 1.45], fov: 48 },
    { from: 84, to: 104, eye: [0.9, 5.2, 1.25], look: [1.7, 0, 1.3], fov: 44 },
    { from: 104, to: 150, eye: [1.8, 6.2, 1.3], eyeEnd: [2, 5.7, 1.2], look: [2.8, 0, 0.75], fov: 45 },
  ],
  attacker: [
    pose(0, 56, 'charge', 0, 1),
    pose(56, 84, 'release', 0, 0.45),
    pose(84, CLAP, 'finish', 0.35, 0.66),
    pose(CLAP, 114, 'finish', 0.66, 1),
    pose(114, 150, 'aftermath', 0.3, 1),
  ],
  victim: [
    pose(0, RISE + 6, 'victim', 0),
    pose(RISE + 6, 80, 'victimAir', 0.25, 0.6),
    pose(80, CLAP, 'victimAir', 0.6, 0.1),
    pose(CLAP, 96, 'victim', 0.08, 0.3),
    pose(96, DROPPED, 'victimAir', 0.3, 0.9),
    pose(DROPPED, 122, 'fall'),
    pose(122, 150, 'down'),
  ],
  attackerPath: [place(0, 0, 0, 0, 0)],
  victimPath: [
    ...lifted,
    // Thrown back to where it was taken from.
    place(96, PALMS, 0, HELD, Math.PI), place(102, 3.8, 0, 1.3, Math.PI), place(DROPPED, D, 0, 0, Math.PI),
  ],
  beats: [
    { at: 2, sfx: 'sprout', rate: 0.85 },
    { at: CLAP - 70, sfx: 'ultRise' },
    { at: RISE, sfx: 'root', fx: 'dust', pos: [D, 0, 0.1], color: DUSTY, scale: 1.1, shake: 0.35 },
    { at: RISE + 2, fx: 'scraps', pos: [D, 0, 0.3] },
    { at: UP + 4, sfx: 'root', rate: 0.82 },
    { at: CLAP, sfx: 'ultBoom' },
    { at: CLAP, sfx: 'hitLaunch', fx: 'impactHeavy', pos: [PALMS - 0.2, 0, 1.4], scale: 1.6, shake: 1 },
    { at: CLAP, fx: 'scraps', pos: [PALMS, 0, 1.4], color: IBO_LEAF, scale: 1.7 },
    { at: CLAP, fx: 'ring', pos: [PALMS, 0, 0.06], color: DUSTY },
    { at: DROPPED, sfx: 'fall', fx: 'dust', pos: [D, 0, 0.1], color: DUSTY, scale: 1.3 },
  ],
};
