/** The orchard's trees: the great one hung with names that leans over the ring, the dead rows, and the one with fruit. */
import { BoxGeometry, BufferGeometry, OctahedronGeometry, Vector3 } from 'three';
import { seeded } from '../geometry';
import { bearing } from './harbourAir';
import { CARD, GLOW, MATTE, piece } from './land';
import { bar, loft, tube } from './pieces';

const BARK = 0x2b2420;
const DEAD = 0x4a423a;
const THREAD = 0x2a241e;
const PAPER = [0xf2ead2, 0xe8dcb4, 0xfbf7ea];

const degrees = (d: number): number => (d * Math.PI) / 180;
const at = (angle: number, radius: number, y = 0): Vector3 => new Vector3(...bearing(degrees(angle), radius, y));

/** Where the great tree stands, and the red one, by bearing in degrees and distance. */
export const GREAT = { angle: 40, radius: 24 } as const;
export const RED = { angle: 113, radius: 22 } as const;

type Path = (v: number, into: Vector3) => Vector3;

/** A limb from `a` to `b` that bows through `by`. */
const curve = (a: Vector3, by: Vector3, b: Vector3): Path => (v, into) =>
  into.set(0, 0, 0).addScaledVector(a, (1 - v) ** 2).addScaledVector(by, 2 * v * (1 - v)).addScaledVector(b, v * v);

/** Makes a limb crooked: it wanders off its bow and comes back to both of its ends. */
const crooked = (path: Path, far: number, turns: number, shift: number): Path => (v, into) => {
  path(v, into);
  const k = Math.sin(v * Math.PI) * far;
  into.x += Math.sin(v * turns + shift) * k;
  into.y += Math.sin(v * turns * 1.3 + shift * 2.1) * k * 0.7;
  into.z += Math.cos(v * turns * 0.8 + shift * 1.4) * k;
  return into;
};

/** A branch from `from` toward a random place round about, kinked once. Gives its end. */
function branch(
  pieces: BufferGeometry[], random: () => number, from: Vector3, reach: number, rise: number, thick: number,
  sides: number, steps: number, color: number,
): Path {
  const turn = random() * Math.PI * 2;
  const end = new Vector3(from.x + Math.sin(turn) * reach, from.y + rise, from.z + Math.cos(turn) * reach);
  const mid = from.clone().lerp(end, 0.5).add(new Vector3((random() - 0.5) * reach * 0.6, 0.5 + random() * 0.5, (random() - 0.5) * reach * 0.6));
  const path = curve(from.clone(), mid, end);
  pieces.push(piece(tube(path, thick, thick * 0.35, sides, steps), color, MATTE));
  return path;
}

/** A name on a thread: a slip of paper, written or blank, that turns about its thread. */
function tag(random: () => number, from: Vector3): BufferGeometry[] {
  // Never down at a fighter's head.
  const y = Math.max(2.15 + random() * 0.6, from.y - 0.35 - random() ** 2 * 2.6);
  const written = random() < 0.7;
  const amount = written ? 1.15 + random() * 0.45 : 0.7 + random() * 0.28;
  const pivot = [from.x, from.z] as const;
  const wide = 0.11 + random() * 0.04;
  const turn = random() * Math.PI;
  const [dx, dz] = [Math.cos(turn) * wide, Math.sin(turn) * wide];
  const tall = wide * 3.4;
  const color = PAPER[Math.floor(random() * PAPER.length)]!;
  const sheet = (side: number): BufferGeometry => piece(loft(1, 1, (u, v, into) => {
    const k = (u * 2 - 1) * side;
    return into.set(from.x + dx * k, y - tall + v * tall, from.z + dz * k);
  }, (u, v) => [u, v]), color, CARD, amount, pivot);
  return [sheet(1), sheet(-1), piece(bar(from, new Vector3(from.x, y, from.z), 0.008, 0.008, 3), THREAD, CARD, amount, pivot)];
}

/** Wider than a house: a trunk of three stems grown into one, and limbs that reach out over the ring. */
export function greatTree(): BufferGeometry[] {
  const pieces: BufferGeometry[] = [];
  const random = seeded(71);
  const foot = at(GREAT.angle, GREAT.radius);
  const fork = at(GREAT.angle - 1, GREAT.radius - 2.6, 4.4);
  for (let i = 0; i < 4; i++) {
    const turn = (i / 4) * Math.PI * 2 + 0.4;
    const from = foot.clone().add(new Vector3(Math.sin(turn) * 2, -0.2, Math.cos(turn) * 2));
    const by = foot.clone().add(new Vector3(Math.sin(turn + 1.6) * 0.9, 2.2, Math.cos(turn + 1.6) * 0.9));
    const to = fork.clone().add(new Vector3(Math.sin(turn + 2.4) * 0.45, random() * 0.6, Math.cos(turn + 2.4) * 0.45));
    pieces.push(piece(tube(curve(from, by, to), 1.4, 0.62, 8, 7), BARK, MATTE));
    // Roots that run out over the ground.
    const out = foot.clone().add(new Vector3(Math.sin(turn) * 5, -0.15, Math.cos(turn) * 5));
    pieces.push(piece(tube(curve(foot.clone().setY(0.9), foot.clone().lerp(out, 0.4).setY(0.5), out), 0.55, 0.06, 5, 4), BARK, MATTE));
  }
  // Where each limb ends: bearing, distance, height.
  const ends = [
    [352, 14, 4.6], [20, 8.5, 5.1], [52, 10, 4.5], [82, 15, 4.3], [6, 20, 7.6], [62, 19, 8.2], [342, 23, 5.4], [88, 27, 6.4], [38, 14, 7],
  ] as const;
  const hooks: Vector3[] = [];
  const spot = new Vector3();
  for (const [angle, radius, height] of ends) {
    const end = at(angle, radius, height);
    const mid = fork.clone().lerp(end, 0.45);
    mid.y = Math.max(fork.y, height) + 2 + random() * 1.4;
    const limb = crooked(curve(fork.clone(), mid, end), 0.75, 9 + random() * 4, random() * 6);
    pieces.push(piece(tube(limb, 0.7, 0.09, 6, 12), BARK, MATTE, (_, v) => v * v * 0.05));
    // The crown above, which carries nothing.
    for (const t of [0.3, 0.52, 0.74]) {
      const bough = branch(pieces, random, limb(t, new Vector3()), 1 + random() * 1.6, 1.3 + random() * 1.8, 0.16, 3, 3, BARK);
      for (const s of [0.6, 1]) branch(pieces, random, bough(s, new Vector3()), 0.5 + random() * 0.8, 0.3 + random(), 0.04, 3, 2, BARK);
    }
    for (const t of [0.42, 0.6, 0.76, 0.9, 1]) {
      const from = limb(t, new Vector3());
      const bough = branch(pieces, random, from, 1.4 + random() * 2, -0.6 + random() * 1.2, 0.13 * (1.3 - t), 4, 3, BARK);
      for (const s of [0.55, 1]) {
        const twig = branch(pieces, random, bough(s, new Vector3()), 0.6 + random() * 0.9, -0.5 + random(), 0.035, 3, 2, BARK);
        for (let k = 0; k < 4; k++) hooks.push(twig(0.25 + random() * 0.75, spot).clone());
      }
      hooks.push(bough(random(), spot).clone(), limb(t - 0.08 * random(), spot).clone());
    }
  }
  // Names hang where the fight can see them: low over the ring and before the trunk.
  const low = hooks.filter((h) => h.y < 7.2);
  const step = low.length / Math.min(345, low.length);
  for (let i = 0; i < low.length; i += step) pieces.push(...tag(random, low[Math.floor(i)]!));
  return pieces;
}

/** Lines strung between two poles outside the ring, where the tree's names did not all fit. */
export function lines(): BufferGeometry[] {
  const pieces: BufferGeometry[] = [];
  const random = seeded(103);
  for (const [from, to] of [[186, 208], [262, 281]] as const) {
    const ends = [at(from, 21.5, 3.7), at(to, 20.5, 3.4)] as const;
    for (const end of ends) pieces.push(piece(bar(end.clone().setY(-0.1), end, 0.13, 0.08, 4), DEAD, MATTE));
    const line = (v: number, into: Vector3): Vector3 => {
      into.lerpVectors(ends[0], ends[1], v);
      into.y -= 2 * v * (1 - v);
      return into;
    };
    pieces.push(piece(tube(line, 0.02, 0.02, 3, 8), THREAD, MATTE));
    for (let i = 1; i < 18; i++) pieces.push(...tag(random, line((i + random() * 0.6) / 18, new Vector3())));
  }
  return pieces;
}

/** One dead tree of the rows: short trunk, a few crooked arms. */
function deadTree(random: () => number, x: number, z: number): BufferGeometry[] {
  const pieces: BufferGeometry[] = [];
  const tall = 1.5 + random() * 1.1;
  const color = random() < 0.5 ? DEAD : BARK;
  const top = new Vector3(x + (random() - 0.5) * 0.8, tall, z + (random() - 0.5) * 0.8);
  pieces.push(piece(tube(curve(new Vector3(x, -0.1, z), new Vector3(x + (random() - 0.5) * 0.7, tall * 0.55, z), top), 0.3, 0.17, 5, 2), color, MATTE));
  for (let i = 0; i < 3; i++) {
    const arm = branch(pieces, random, top, 1 + random() * 1.6, 0.4 + random() * 1.8, 0.13, 3, 2, color);
    const from = arm(0.55, new Vector3());
    const end = new Vector3(from.x + (random() - 0.5) * 1.6, from.y + 0.2 + random() * 1.1, from.z + (random() - 0.5) * 1.6);
    pieces.push(piece(bar(from, end, 0.05, 0.015, 3), color, MATTE));
  }
  return pieces;
}

/** Rows as an orchard is planted, running away from where the fight starts. */
export function rows(): BufferGeometry[] {
  const pieces: BufferGeometry[] = [];
  const random = seeded(83);
  const lean = degrees(22);
  const great = at(GREAT.angle, GREAT.radius);
  const red = at(RED.angle, RED.radius);
  for (let i = -7; i <= 7; i++) {
    for (let j = -11; j <= 11; j++) {
      const across = i * 9.4 + 4.3;
      const along = j * 6.9 + (random() - 0.5);
      const x = Math.sin(lean) * along + Math.cos(lean) * across;
      const z = Math.cos(lean) * along - Math.sin(lean) * across;
      const r = Math.hypot(x, z);
      if (r < 24 || r > 56 || random() < 0.12) continue;
      if (Math.hypot(x - great.x, z - great.z) < 8 || Math.hypot(x - red.x, z - red.z) < 7) continue;
      pieces.push(...deadTree(random, x, z));
    }
  }
  return pieces;
}

/** The one tree that still bears, and what has fallen under it. */
export function redTree(): BufferGeometry[] {
  const pieces: BufferGeometry[] = [];
  const random = seeded(97);
  const foot = at(RED.angle, RED.radius);
  const fork = foot.clone().setY(1.5);
  pieces.push(piece(tube(curve(foot.clone().setY(-0.1), foot.clone().add(new Vector3(0.4, 0.8, 0.1)), fork), 0.38, 0.24, 7, 4), BARK, MATTE));
  const fruit = (x: number, y: number, z: number, size: number): BufferGeometry => piece(
    new OctahedronGeometry(size).rotateY(random() * 3).rotateX(0.6 + random()).translate(x, y, z), random() < 0.3 ? 0xd8301c : 0xab1410, GLOW, 0.75 + random() * 0.6,
  );
  const spot = new Vector3();
  for (let i = 0; i < 7; i++) {
    const limb = branch(pieces, random, fork, 0.9 + random() * 1.4, 0.7 + random() * 1.7, 0.13, 4, 3, BARK);
    for (let k = 0; k < 22; k++) {
      limb(0.35 + random() * 0.65, spot);
      pieces.push(fruit(spot.x + (random() - 0.5) * 0.8, spot.y - random() * 0.45, spot.z + (random() - 0.5) * 0.8, 0.06 + random() * 0.04));
    }
  }
  for (let i = 0; i < 90; i++) {
    const turn = random() * Math.PI * 2;
    const out = 0.4 + random() ** 1.5 * 3.4;
    pieces.push(fruit(foot.x + Math.sin(turn) * out, 0.08, foot.z + Math.cos(turn) * out, 0.1));
  }
  return pieces;
}

/** A ladder somebody left leaning, its two rails and rungs, `turn` the way it faces. */
function ladder(angle: number, radius: number, turn: number): BufferGeometry[] {
  const foot = at(angle, radius);
  const side = new Vector3(Math.cos(turn) * 0.32, 0, -Math.sin(turn) * 0.32);
  const top = foot.clone().add(new Vector3(Math.sin(turn) * 1.1, 3.1, Math.cos(turn) * 1.1));
  const pieces = [1, -1].map((s) => piece(
    bar(foot.clone().addScaledVector(side, s), top.clone().addScaledVector(side, s * 0.65), 0.06, 0.05, 4), 0x8a7a5a, MATTE,
  ));
  for (let i = 1; i < 8; i++) {
    const k = i / 8;
    const middle = foot.clone().lerp(top, k);
    pieces.push(piece(bar(
      middle.clone().addScaledVector(side, 1 - k * 0.35), middle.clone().addScaledVector(side, -(1 - k * 0.35)), 0.035, 0.035, 4,
    ), 0x8a7a5a, MATTE));
  }
  return pieces;
}

/** Ladders left against nothing much, and the crates that were never filled. */
export function leftBehind(): BufferGeometry[] {
  const pieces = [
    ...ladder(8, 25, 1.2), ...ladder(125, 22, 4), ...ladder(190, 23.5, 2.2), ...ladder(214, 27, 5.4), ...ladder(258, 24, 0.3), ...ladder(300, 30, 3),
  ];
  const random = seeded(101);
  for (const [angle, radius, count] of [[130, 20.5, 4], [196, 21, 6], [232, 25, 3], [286, 20.5, 5], [330, 24, 3]] as const) {
    const centre = at(angle, radius);
    for (let i = 0; i < count; i++) {
      const size = 0.75 + random() * 0.2;
      const up = i >= 3 ? size * 0.95 : 0;
      const box = new BoxGeometry(size, size * 0.75, size).rotateY(random() * 1.5)
        .translate(centre.x + (i % 3) * 0.95 - 0.9 + random() * 0.15, size * 0.37 + up * 0.8, centre.z + random() * 0.3);
      pieces.push(piece(box, random() < 0.5 ? 0x8d7a55 : 0x6f614a, MATTE));
    }
  }
  return pieces;
}
