/**
 * The hall around the platform: the rail with its benches and the luggage nobody fetched, the lamps, the pillars with
 * the stopped clock and the blank board, the broken glass roof overhead and one red signal far down the line.
 */
import { BoxGeometry, BufferGeometry, CircleGeometry, CylinderGeometry, Vector3 } from 'three';
import { seeded } from '../geometry';
import { WALL_HEIGHT } from '../layout';
import { bearing } from './harbourAir';
import { GLOW, MATTE, piece, RING, RING_RADIUS } from './land';
import { bar, loft, tube } from './pieces';
import { LAMP_AT, LAMP_BEARINGS, LAMP_HEIGHT, track, TRAIN_BEARING } from './stationAir';

const GREEN = 0x23493a;
const DARK_GREEN = 0x152a22;
const IRON = 0x1a1f22;
const WOOD = 0x4e3a24;
const LEATHER = [0x6e4526, 0x44302a, 0x2f4038, 0x7a6a48];
const POSTS = 64;

const turnOf = (i: number): number => (i / POSTS) * Math.PI * 2;

/** An iron rail as high as stops a fighter: a post at every step and two bars between. */
export function rail(): BufferGeometry[] {
  const pieces: BufferGeometry[] = [];
  const point = (i: number, y: number): Vector3 => new Vector3(...bearing(turnOf(i), RING_RADIUS, y));
  for (let i = 0; i < POSTS; i++) {
    const own = [turnOf(i), turnOf(i)] as const;
    const span = [turnOf(i), turnOf(i + 1)] as const;
    pieces.push(
      piece(bar(point(i, -0.05), point(i, WALL_HEIGHT), 0.06, 0.05, 6), GREEN, RING, 0, own),
      piece(new CylinderGeometry(0.08, 0.08, 0.09, 6).translate(...bearing(turnOf(i), RING_RADIUS, WALL_HEIGHT)), IRON, RING, 0, own),
    );
    for (const y of [0.82, 0.45]) pieces.push(piece(bar(point(i, y), point(i + 1, y), 0.035, 0.035, 4), GREEN, RING, 0, span));
  }
  return pieces;
}

/** Benches with their backs to the rail's outside, and cases stacked beside them. */
export function benches(): BufferGeometry[] {
  const pieces: BufferGeometry[] = [];
  const random = seeded(127);
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2 + 0.2;
    const radius = 18.2;
    const stand = (g: BufferGeometry): BufferGeometry => g.translate(0, 0, radius).rotateY(angle);
    const part = (w: number, h: number, d: number, x: number, y: number, z: number, color: number): void => {
      pieces.push(piece(stand(new BoxGeometry(w, h, d).translate(x, y, z)), color, MATTE));
    };
    // The track bed has no benches on it.
    const [bx, , bz] = bearing(angle, radius);
    if (Math.sin(TRAIN_BEARING) * bx + Math.cos(TRAIN_BEARING) * bz > 16) continue;
    for (const z of [-0.14, 0.08]) part(2.1, 0.06, 0.2, 0, 0.48, z, WOOD);
    for (const y of [0.72, 0.94]) part(2.1, 0.15, 0.05, 0, y, 0.24, WOOD);
    for (const x of [-0.95, 0, 0.95]) {
      part(0.07, 0.48, 0.42, x, 0.24, 0, IRON);
      part(0.07, 0.56, 0.06, x, 0.74, 0.27, IRON);
    }
    let up = 0;
    const beside = 1.55 * (random() < 0.5 ? -1 : 1);
    for (let k = 0; k < 1 + Math.floor(random() * 3); k++) {
      const [w, h] = [0.85 - k * 0.14 + random() * 0.15, 0.42 - k * 0.04];
      const color = LEATHER[Math.floor(random() * LEATHER.length)]!;
      const x = beside + (random() - 0.5) * 0.15;
      part(w, h, 0.45, x, up + h / 2, 0, color);
      part(w * 0.3, 0.05, 0.06, x, up + h + 0.025, 0, IRON);
      for (const strap of [-0.28, 0.28]) part(0.05, h + 0.01, 0.46, x + strap * w, up + h / 2, 0, IRON);
      up += h;
    }
  }
  return pieces;
}

/** Three tall lamps whose heads reach in over the rail. */
export function lamps(): BufferGeometry[] {
  return LAMP_BEARINGS.flatMap((angle, i) => {
    const at = (radius: number, y: number): Vector3 => new Vector3(...bearing(angle, radius, y));
    const head = at(LAMP_AT, LAMP_HEIGHT);
    return [
      piece(bar(at(18, -0.1), at(18, LAMP_HEIGHT + 0.5), 0.13, 0.08, 8), GREEN, MATTE),
      piece(tube((v, into) => into.lerpVectors(at(18, LAMP_HEIGHT + 0.5), at(LAMP_AT, LAMP_HEIGHT + 0.42), v).setY(LAMP_HEIGHT + 0.5 + Math.sin(v * Math.PI) * 0.35 - v * 0.08), 0.06, 0.05, 5, 6), GREEN, MATTE),
      piece(new CylinderGeometry(0.12, 0.36, 0.24, 10).translate(head.x, head.y + 0.22, head.z), DARK_GREEN, MATTE),
      // The third one is failing: its glass is the dimmer.
      piece(new CylinderGeometry(0.22, 0.16, 0.2, 10).translate(head.x, head.y, head.z), 0xffd27a, GLOW, i === 2 ? 1.6 : 2.6),
    ];
  });
}

/** A face of the stopped clock or of the board, turned to the ring from the platform's side. */
const onPlatform = (geometry: BufferGeometry, along: number, toward: number, y: number): BufferGeometry => {
  const [x, , z] = track(along, toward);
  return geometry.rotateY(TRAIN_BEARING).translate(x, y, z);
};

/** Iron pillars with a beam along their tops, the clock at midnight, and the board with nothing on it. */
export function platform(): BufferGeometry[] {
  const pieces: BufferGeometry[] = [];
  for (let i = -5; i <= 5; i++) {
    const along = i * 7 + 2;
    const foot = new Vector3(...track(along, -23, -0.1));
    const top = new Vector3(...track(along, -23, 6));
    pieces.push(
      piece(bar(foot, top, 0.24, 0.17, 8), GREEN, MATTE),
      piece(onPlatform(new BoxGeometry(0.75, 0.6, 0.75), along, -23, 0.25), DARK_GREEN, MATTE),
      piece(onPlatform(new BoxGeometry(0.6, 0.22, 0.6), along, -23, 6.05), DARK_GREEN, MATTE),
    );
    for (const hand of [-1, 1]) {
      pieces.push(piece(bar(new Vector3(...track(along, -23, 4.8)), new Vector3(...track(along + hand * 1.5, -23, 6.1)), 0.06, 0.05, 4), GREEN, MATTE));
    }
  }
  pieces.push(piece(onPlatform(new BoxGeometry(78, 0.35, 0.3), 2, -23, 6.3), DARK_GREEN, MATTE));
  // The clock hangs from the beam.
  const face = (g: BufferGeometry, color: number, kind: number, glow = 0): BufferGeometry => piece(onPlatform(g, -2, -20.6, 4.3), color, kind, glow);
  pieces.push(
    piece(bar(new Vector3(...track(-2, -20.6, 6.4)), new Vector3(...track(-2, -20.6, 5.2)), 0.05, 0.05, 4), IRON, MATTE),
    piece(bar(new Vector3(...track(-2, -23, 6.3)), new Vector3(...track(-2, -20.6, 6.4)), 0.07, 0.07, 4), IRON, MATTE),
    face(new CylinderGeometry(1, 1, 0.24, 24).rotateX(Math.PI / 2), IRON, MATTE),
    face(new CircleGeometry(0.86, 24).translate(0, 0, 0.13), 0xd8cfa6, GLOW, 0.75),
    face(new BoxGeometry(0.07, 0.68, 0.02).translate(0, 0.34, 0.15), IRON, MATTE),
    face(new BoxGeometry(0.13, 0.48, 0.02).translate(0, 0.24, 0.17), IRON, MATTE),
  );
  for (let i = 0; i < 12; i++) {
    pieces.push(face(new BoxGeometry(0.05, 0.13, 0.02).translate(0, 0.72, 0.14).rotateZ((i / 12) * Math.PI * 2), IRON, MATTE));
  }
  // The board of departures: every line blank.
  pieces.push(piece(onPlatform(new BoxGeometry(5.4, 2.6, 0.2), 7.5, -22.4, 3.2), 0x0d1110, MATTE));
  for (let row = 0; row < 6; row++) {
    for (const [from, long] of [[-2.45, 0.9], [-1.35, 2.6], [1.45, 1]] as const) {
      pieces.push(piece(onPlatform(new BoxGeometry(long, 0.24, 0.02).translate(from + long / 2, 0, 0.12), 7.5, -22.4, 4.15 - row * 0.37), 0x24302b, GLOW, 1.1));
    }
  }
  for (const x of [-2.3, 2.3]) pieces.push(piece(onPlatform(new BoxGeometry(0.18, 1.9, 0.18).translate(x, 0, 0), 7.5, -22.4, 0.95), GREEN, MATTE));
  return pieces;
}

/** Behind the platform, the waiting room: tall arched windows, nearly all of them dark. */
export function waitingRoom(): BufferGeometry[] {
  const wall = (g: BufferGeometry, color: number, kind: number, glow = 0): BufferGeometry => piece(onPlatform(g, 2, -34, 0), color, kind, glow);
  const pieces = [
    wall(new BoxGeometry(72, 7.4, 0.5).translate(0, 3.6, -0.3), 0x15201d, MATTE),
    wall(new BoxGeometry(74, 0.45, 0.9).translate(0, 7.45, 0), DARK_GREEN, MATTE),
  ];
  for (let i = -8; i <= 8; i++) {
    const lit = i === -2 || i === 5;
    const color = lit ? 0xc99a45 : 0x17282a;
    const glow = lit ? 0.6 : 1;
    pieces.push(
      wall(new BoxGeometry(2, 2.7, 0.1).translate(i * 4.1, 2.45, 0), color, GLOW, glow),
      wall(new CircleGeometry(1, 12, 0, Math.PI).translate(i * 4.1, 3.8, 0.05), color, GLOW, glow),
      wall(new BoxGeometry(0.09, 3.7, 0.04).translate(i * 4.1, 2.95, 0.09), IRON, MATTE),
      wall(new BoxGeometry(2, 0.09, 0.04).translate(i * 4.1, 3.0, 0.09), IRON, MATTE),
      wall(new BoxGeometry(0.5, 7.2, 0.35).translate(i * 4.1 + 2.05, 3.6, 0), 0x1d2a26, MATTE),
    );
  }
  return pieces;
}

/** An iron footbridge over the tracks, far up the line, its stair coming down to the platform. */
export function footbridge(): BufferGeometry[] {
  const at = (along: number, toward: number, y: number): Vector3 => new Vector3(...track(along, toward, y));
  const beam = (from: Vector3, to: Vector3, thick: number): BufferGeometry => piece(bar(from, to, thick, thick, 4), GREEN, MATTE);
  const pieces: BufferGeometry[] = [];
  for (const along of [-31, -34]) {
    pieces.push(beam(at(along, -18, 4.3), at(along, 28, 4.3), 0.22), beam(at(along, -18, 5.5), at(along, 28, 5.5), 0.09));
    for (const toward of [-18, -6, 17, 28]) pieces.push(beam(at(along, toward, -0.1), at(along, toward, 4.3), 0.2));
    for (let d = -18; d < 28; d += 2.3) {
      pieces.push(beam(at(along, d, 4.3), at(along, d + 1.15, 5.5), 0.055), beam(at(along, d + 1.15, 5.5), at(along, d + 2.3, 4.3), 0.055));
    }
    pieces.push(beam(at(along, -18, 4.3), at(along + 9, -18, -0.1), 0.16), beam(at(along, -18, 5.5), at(along + 9, -18, 1.1), 0.07));
  }
  for (let i = 1; i < 12; i++) {
    const k = i / 12;
    pieces.push(beam(at(-34 + 9 * k, -18, 4.3 * (1 - k)), at(-31 + 9 * k, -18, 4.3 * (1 - k)), 0.07));
  }
  return pieces;
}

/** Arches of iron over the whole station, and what is left of the glass between them. */
export function roof(): BufferGeometry[] {
  const pieces: BufferGeometry[] = [];
  const random = seeded(131);
  const span = 11;
  const at = (along: number, a: number, into: Vector3): Vector3 => into.set(...track(along, Math.cos(a) * 31, Math.sin(a) * 13.5 - 0.3));
  const segments = 12;
  for (let i = -5; i <= 5; i++) {
    const along = i * span + 3;
    pieces.push(piece(tube((v, into) => at(along, v * Math.PI, into), 0.2, 0.2, 4, 20), DARK_GREEN, MATTE));
    if (i === 5) break;
    for (let k = 1; k < segments - 1; k++) {
      // Glass still hangs low on the sides; over the middle most of it has gone.
      const high = Math.sin(((k + 0.5) / segments) * Math.PI);
      if (random() > 0.72 - high * 0.5) continue;
      const broken = random() < 0.35 ? 0.35 + random() * 0.4 : 0;
      const pane = (side: number): BufferGeometry => piece(loft(3, 1, (u, v, into) => {
        const lost = broken * (side > 0 ? u : 1 - u) * v;
        const x = side > 0 ? u : 1 - u;
        return at(along + 0.35 + x * (span - 0.7), ((k + 0.08 + v * (0.84 - lost)) / segments) * Math.PI, into);
      }, (u, v) => [u, v]), 0x3b5148, GLOW, 0.3 + random() * 0.12);
      pieces.push(pane(1), pane(-1));
    }
  }
  for (const k of [1, 2.5, 4.5, 7.5, 9.5, 11]) {
    const a = (k / segments) * Math.PI;
    pieces.push(piece(bar(at(-52, a, new Vector3()), at(58, a, new Vector3()), 0.09, 0.09, 4), DARK_GREEN, MATTE));
  }
  return pieces;
}

/** Far down the line, one signal at red. */
export function signal(): BufferGeometry[] {
  const [x, , z] = track(62, 17);
  const post = new Vector3(x, -0.1, z);
  return [
    piece(bar(post, post.clone().setY(5.2), 0.16, 0.12, 5), IRON, MATTE),
    piece(new BoxGeometry(0.9, 1.5, 0.5).rotateY(TRAIN_BEARING + Math.PI / 2).translate(x, 5.6, z), IRON, MATTE),
    piece(new CircleGeometry(0.3, 12).rotateY(TRAIN_BEARING - Math.PI / 2).translate(x - Math.cos(TRAIN_BEARING) * 0.3, 5.9, z + Math.sin(TRAIN_BEARING) * 0.3), 0xff2414, GLOW, 5),
  ];
}

/** The signal box at the west end, up on its legs with its lamps still on: the one thing to look at down that side. */
export function signalBox(): BufferGeometry[] {
  const angle = (270 * Math.PI) / 180;
  const [x, , z] = bearing(angle, 27);
  // Built looking along +z, then turned to face the ring.
  const put = (g: BufferGeometry, color: number, kind: number, glow = 0): BufferGeometry => piece(g.rotateY(angle + Math.PI).translate(x, 0, z), color, kind, glow);
  const box = (w: number, h: number, d: number, px: number, y: number, pz: number): BufferGeometry => new BoxGeometry(w, h, d).translate(px, y, pz);
  const pieces = [
    put(box(6.4, 0.35, 3.6, 0, 3.9, 0), DARK_GREEN, MATTE),
    put(box(6, 1.1, 3.2, 0, 4.6, 0), 0x3a2420, MATTE),
    put(box(5.8, 1.5, 3, 0, 5.9, 0), 0xf2ae52, GLOW, 0.8),
    put(box(6.6, 0.3, 3.8, 0, 6.8, 0), DARK_GREEN, MATTE),
    put(new CylinderGeometry(0.5, 4.2, 1.5, 4).rotateY(Math.PI / 4).scale(1.12, 1, 0.66).translate(0, 7.65, 0), 0x1d2a26, MATTE),
  ];
  for (let i = -3; i <= 3; i++) pieces.push(put(box(0.12, 1.5, 0.08, i * 0.96, 5.9, 1.53), IRON, MATTE));
  pieces.push(put(box(5.8, 0.09, 0.08, 0, 6.15, 1.53), IRON, MATTE));
  for (const sx of [-2.7, 2.7]) for (const sz of [-1.3, 1.3]) pieces.push(put(box(0.22, 3.9, 0.22, sx, 1.85, sz), GREEN, MATTE));
  return pieces;
}
