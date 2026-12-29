/** What bounds the orchard: the hedge of roots over its stone rim, grass, hills in flat steps, a fence, and the first flakes. */
import { BufferGeometry, LatheGeometry, Vector2, Vector3 } from 'three';
import { seeded } from '../geometry';
import { WALL_HEIGHT } from '../layout';
import { bearing } from './harbourAir';
import { FALL, GLOW, MATTE, piece } from './land';
import { bar, loft, tube } from './pieces';

const STONE = 0x8f8a7e;
const ROOTS = [0x3c3026, 0x57473a, 0x2e251f];
const STRAW = 0xb3a272;

/** Old stones, and roots grown over and through them to the height that stops a fighter. */
export function rim(): BufferGeometry[] {
  const profile = [[17.25, -0.05], [17.27, 0.4], [17.36, 0.5], [17.68, 0.5], [17.76, 0.34], [17.8, -0.05]];
  const pieces = [piece(new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)).reverse(), 96), STONE, MATTE)];
  const random = seeded(61);
  const arcs = 22;
  for (let strand = 0; strand < 4; strand++) {
    const [turns, rises, shift] = [13 + strand * 4, 19 + strand * 5, random() * 6];
    const path = (angle: number, into: Vector3): Vector3 => {
      const r = 17.46 + 0.22 * Math.sin(angle * turns + shift);
      const y = WALL_HEIGHT - 0.29 + 0.21 * Math.sin(angle * rises + shift * 2) - strand * 0.035;
      return into.set(Math.sin(angle) * r, y, Math.cos(angle) * r);
    };
    for (let i = 0; i < arcs; i++) {
      const part = tube((v, into) => path(((i + v) / arcs) * Math.PI * 2, into), 0.13 - strand * 0.014, 0.13 - strand * 0.014, 4, 5);
      pieces.push(piece(part, ROOTS[strand % 3]!, MATTE));
    }
  }
  // Where a root goes down into the ground, and where a shoot stands up.
  for (let i = 0; i < 90; i++) {
    const angle = ((i + random() * 0.7) / 90) * Math.PI * 2;
    const from = new Vector3(...bearing(angle, 17.5, 0.6));
    const down = random() < 0.6;
    const to = new Vector3(...bearing(angle + (random() - 0.5) * 0.05, down ? 16.95 + random() * 0.2 : 17.5 + random() * 0.3, down ? 0 : 0.95));
    pieces.push(piece(bar(from, to, 0.07, 0.015, 3), ROOTS[i % 3]!, MATTE));
  }
  return pieces;
}

/** Tufts of dry grass outside the rim, their tips moving. */
export function tufts(): BufferGeometry[] {
  const pieces: BufferGeometry[] = [];
  const random = seeded(67);
  for (let i = 0; i < 230; i++) {
    const [x, , z] = bearing(random() * Math.PI * 2, 17.9 + random() ** 2 * 7);
    for (let k = 0; k < 3; k++) {
      const [lx, lz] = [(random() - 0.5) * 0.5, (random() - 0.5) * 0.5];
      const tall = 0.3 + random() * 0.55;
      const wide = 0.05;
      const turn = random() * Math.PI;
      pieces.push(piece(loft(1, 1, (u, v, into) => into.set(
        x + lx * v + Math.cos(turn) * wide * (u - 0.5) * (1 - v), v * tall, z + lz * v + Math.sin(turn) * wide * (u - 0.5) * (1 - v),
      ), (u, v) => [u, v]), STRAW, MATTE, (_, v) => v * 0.07));
    }
  }
  return pieces;
}

/** Three ranges, each paler than the one before it, their tops cut in flat steps. */
export function hills(): BufferGeometry[] {
  const random = seeded(73);
  const ranges = [[118, 9, 0x3f4545], [170, 18, 0x656c6e], [250, 34, 0x8b9294]] as const;
  return ranges.map(([radius, high, color]) => {
    const phase = [random() * 6, random() * 6, random() * 6] as const;
    const height = (a: number): number => {
      const rolling = 0.55 + 0.25 * Math.sin(a * 3 + phase[0]) + 0.14 * Math.sin(a * 7 + phase[1]) + 0.08 * Math.sin(a * 13 + phase[2]);
      return Math.max(1, Math.round(rolling * 7) / 7 * high);
    };
    return piece(loft(128, 1, (u, v, into) => {
      const a = -u * Math.PI * 2;
      return into.set(Math.sin(a) * radius, v * height(a) - 1, Math.cos(a) * radius);
    }, (u, v) => [u, v]), color, GLOW, 1);
  });
}

export function fence(): BufferGeometry[] {
  const pieces: BufferGeometry[] = [];
  const random = seeded(79);
  const posts = 90;
  const post = (i: number, y: number): Vector3 => new Vector3(...bearing((i / posts) * Math.PI * 2, 60, y));
  for (let i = 0; i < posts; i++) {
    pieces.push(piece(bar(post(i, -0.1), post(i + random() * 0.3 - 0.15, 1.5 + random() * 0.4), 0.13, 0.1, 4), 0x4a443c, MATTE));
    // A rail here and there has come down.
    for (const y of [0.6, 1.15]) {
      if (random() < 0.85) pieces.push(piece(bar(post(i, y), post(i + 1, y - (random() < 0.1 ? 0.6 : 0)), 0.05, 0.05, 3), 0x4a443c, MATTE));
    }
  }
  return pieces;
}

/** Single flakes, slow, and none near the middle. */
export function flakes(): BufferGeometry[] {
  const pieces: BufferGeometry[] = [];
  const random = seeded(89);
  for (let i = 0; i < 170; i++) {
    const angle = random() * Math.PI * 2;
    const [x, , z] = bearing(angle, 11 + random() * 24);
    const y = random() * 7;
    const size = 0.022 + random() * 0.016;
    const speed = 0.3 + random() * 0.25;
    for (const side of [1, -1]) {
      pieces.push(piece(loft(1, 1, (u, v, into) => into.set(
        x + Math.cos(angle) * size * (u * 2 - 1) * side, y + size * (v * 2 - 1), z - Math.sin(angle) * size * (u * 2 - 1) * side,
      ), (u, v) => [u, v]), 0xe8ecee, FALL, speed, [x, y]));
    }
  }
  return pieces;
}
