/**
 * What belongs to the stage: its rim of old footlights behind little shells, the torn curtains and the painted flats of
 * a town, and overhead the catwalk, ropes, sandbags and a chandelier that hangs too low.
 */
import { BoxGeometry, BufferGeometry, CircleGeometry, LatheGeometry, OctahedronGeometry, TorusGeometry, Vector2, Vector3 } from 'three';
import { seeded } from '../geometry';
import { bearing } from './harbourAir';
import { GLOW, MATTE, piece } from './land';
import { bar, loft, tube } from './pieces';
import { GOLD } from './playhouseHouse';

const degrees = (d: number): number => (d * Math.PI) / 180;
const ROPE = 0x5e4c30;
const SHELLS = 70;

/** The curb of the stage, and on it a shell for every footlight, its hollow toward the fight. */
export function footlights(): BufferGeometry[] {
  const curb = [[17.22, -0.05], [17.22, 0.36], [17.3, 0.44], [17.7, 0.44], [17.75, -0.05]];
  const pieces = [
    piece(new LatheGeometry(curb.map(([r, y]) => new Vector2(r!, y!)).reverse(), 96), 0x2e1a10, MATTE),
    piece(new TorusGeometry(17.24, 0.035, 4, 96).rotateX(Math.PI / 2).translate(0, 0.38, 0), GOLD, MATTE),
  ];
  for (let i = 0; i < SHELLS; i++) {
    const angle = (i / SHELLS) * Math.PI * 2;
    const stand = (g: BufferGeometry): BufferGeometry => g.translate(0, 0, 17.5).rotateY(angle);
    // Fluted: a fan whose corners stand forward and back by turns. Seen from the stage and from the house.
    for (const side of [1, -1]) {
      const fan = loft(8, 1, (u, v, into) => {
        const a = (side > 0 ? 1 - u : u) * Math.PI;
        const flute = Math.round(u * 8) % 2 ? 0.07 : 0;
        const r = 0.1 + v * (0.42 - flute * 0.4);
        return into.set(Math.cos(a) * r * 1.25, 0.44 + Math.sin(a) * r, -v * 0.16 + flute * v + (side > 0 ? 0 : 0.02));
      }, (u, v) => [u, v]);
      // The hollow catches its own lamp.
      pieces.push(piece(stand(fan), side > 0 ? 0x3a2a10 : GOLD, side > 0 ? MATTE : GLOW, side > 0 ? 0 : 0.3));
    }
    pieces.push(piece(stand(new CircleGeometry(0.11, 8).rotateY(Math.PI).translate(0, 0.54, -0.06)), 0xffc46a, GLOW, 0.95));
  }
  return pieces;
}

/** A hanging cloth in folds between two bearings, its hem torn and stirring. */
function curtain(from: number, to: number, radius: number, top: number, foot: number, seed: number): BufferGeometry {
  const random = seeded(seed);
  const folds = 26;
  const hem = Array.from({ length: folds + 1 }, () => foot + random() ** 2 * 1.4);
  return piece(loft(folds, 5, (u, v, into) => {
    const i = Math.round(u * folds);
    // From the far end, so that the cloth's lit side faces the stage.
    const angle = to + (from - to) * u;
    const r = radius + (i % 2 ? 0.5 : -0.1) * (1 - v * 0.6);
    const [x, , z] = bearing(angle, r);
    return into.set(x, hem[i]! + v * (top - hem[i]!), z);
  }, (u, v) => [u, v]), 0x7a1a14, MATTE, (_, v) => (1 - v) * (1 - v) * 0.09);
}

export function curtains(): BufferGeometry[] {
  return [
    // Drawn back to either side of the scenery, and a short one all along the top.
    curtain(degrees(140), degrees(162), 21.5, 12, 0.2, 151),
    curtain(degrees(238), degrees(256), 21.5, 12, 0.2, 157),
    curtain(degrees(140), degrees(256), 21, 13, 7.4, 163),
  ];
}

/** A flat of painted canvas on its frame: a house front of Lowbell, gabled, with windows painted on. */
function flat(angle: number, radius: number, wide: number, high: number, color: number, random: () => number): BufferGeometry[] {
  const [x, , z] = bearing(angle, radius);
  const turn = angle + Math.PI;
  const put = (g: BufferGeometry, color_: number, forward = 0, glow = 0): BufferGeometry =>
    piece(g.translate(0, 0, forward).rotateY(turn).translate(x, 0, z), color_, glow ? GLOW : MATTE, glow);
  const gable = loft(2, 1, (u, v, into) => into.set(
    (u - 0.5) * wide * (1 - v), high + v * wide * 0.45, 0.01,
  ), (u, v) => [u, v]);
  const pieces = [put(new BoxGeometry(wide, high, 0.08).translate(0, high / 2, -0.04), color), put(gable, 0x3a1c18)];
  for (let row_ = 0; row_ < Math.floor(high / 1.5); row_++) {
    for (let c = 0; c < Math.floor(wide / 1.1); c++) {
      const lit = random() < 0.07;
      const at = (c - (Math.floor(wide / 1.1) - 1) / 2) * 1.05;
      pieces.push(
        put(new BoxGeometry(0.6, 0.85, 0.02).translate(at, 0.95 + row_ * 1.45, 0), GOLD, 0.02),
        put(new BoxGeometry(0.46, 0.7, 0.02).translate(at, 0.95 + row_ * 1.45, 0), lit ? 0xd8a24a : 0x0e0a10, 0.04, lit ? 0.9 : 1),
      );
    }
  }
  return pieces;
}

/** The town that was painted for the play: fronts one behind another, its clock tower, and a painted moon. */
export function town(): BufferGeometry[] {
  const random = seeded(167);
  const pieces: BufferGeometry[] = [];
  const fronts = [0x4a4038, 0x39424a, 0x56402c, 0x3c3a48, 0x4c3430];
  for (let i = 0; i < 9; i++) {
    const back = i % 2;
    pieces.push(...flat(degrees(163 + i * 9.2), 22.5 + back * 2, 3.6 + random() * 0.8, 2.8 + random() * 1.6 + back * 1.6, fronts[i % fronts.length]!, random));
  }
  // The tower, its hands at midnight.
  const angle = degrees(203);
  const [x, , z] = bearing(angle, 25.5);
  const put = (g: BufferGeometry, color: number, forward = 0): BufferGeometry =>
    piece(g.translate(0, 0, forward).rotateY(angle + Math.PI).translate(x, 0, z), color, MATTE);
  pieces.push(
    put(new BoxGeometry(2.2, 7, 0.1).translate(0, 3.5, 0), 0x4a4650),
    put(new CircleGeometry(1.7, 3, Math.PI / 2).translate(0, 7.85, 0), 0x3a1c18, 0.06),
    piece(new CircleGeometry(0.75, 18).translate(0, 5.9, 0.08).rotateY(angle + Math.PI).translate(x, 0, z), 0xc9b98a, GLOW, 0.55),
    put(new BoxGeometry(0.07, 0.6, 0.02).translate(0, 6.18, 0), 0x140c0c, 0.11),
    put(new BoxGeometry(0.12, 0.42, 0.02).translate(0, 6.08, 0), 0x140c0c, 0.12),
  );
  // The cloth behind it all, from its far end, so that it faces the stage, and the moon painted on it.
  pieces.push(piece(loft(24, 1, (u, v, into) => into.set(...bearing(degrees(246 - u * 94), 27, v * 12)), (u, v) => [u, v]), 0x1b2338, MATTE));
  const [mx, , mz] = bearing(degrees(181), 26.6);
  pieces.push(piece(new CircleGeometry(1.1, 20).rotateY(degrees(181) + Math.PI).translate(mx, 6.2, mz), 0xd9cf9e, GLOW, 0.65));
  return pieces;
}

/** Catwalk, ropes and sandbags over the scenery's side, and ropes that hang far down. */
export function rigging(): BufferGeometry[] {
  const pieces: BufferGeometry[] = [];
  const random = seeded(173);
  const at = (d: number, radius: number, y: number): Vector3 => new Vector3(...bearing(degrees(d), radius, y));
  for (let d = 130; d < 268; d += 6) {
    pieces.push(
      piece(bar(at(d, 19.6, 6.6), at(d + 6, 19.6, 6.6), 0.09, 0.09, 4), 0x2a1a10, MATTE),
      piece(bar(at(d, 19.6, 7.6), at(d + 6, 19.6, 7.6), 0.04, 0.04, 3), 0x2a1a10, MATTE),
      piece(bar(at(d, 19.6, 6.6), at(d, 19.6, 7.6), 0.035, 0.035, 3), 0x2a1a10, MATTE),
    );
  }
  for (let i = 0; i < 16; i++) {
    const d = 138 + i * 8 + random() * 4;
    const low = 2.6 + random() * 3;
    const top = at(d, 19.6, 14);
    const end = at(d + random(), 19.6 + (random() - 0.5), low);
    pieces.push(piece(bar(top, end, 0.025, 0.025, 3), ROPE, MATTE, (_, v) => v * 0.05));
    if (i % 2) continue;
    const bag = new LatheGeometry([[0.03, -0.45], [0.24, -0.34], [0.2, 0], [0.06, 0.14], [0.02, 0.22]].map(([r, y]) => new Vector2(r!, y!)), 8);
    pieces.push(piece(bag.translate(end.x, end.y, end.z), 0x7a6440, MATTE, 0.02));
  }
  return pieces;
}

/** Three tiers of candles and glass drops, hung over the stalls on one long chain, far lower than it should be. */
export function chandelier(): BufferGeometry[] {
  const [x, , z] = bearing(degrees(6), 19);
  const pieces = [piece(bar(new Vector3(x, 16, z), new Vector3(x, 6, z), 0.05, 0.05, 4), GOLD, MATTE)];
  for (const [radius, y, candles] of [[2.3, 3.7, 14], [1.5, 4.55, 10], [0.8, 5.35, 6]] as const) {
    pieces.push(piece(new TorusGeometry(radius, 0.07, 5, 28).rotateX(Math.PI / 2).translate(x, y, z), GOLD, MATTE));
    for (let i = 0; i < candles; i++) {
      const a = (i / candles) * Math.PI * 2;
      const [cx, cz] = [x + Math.sin(a) * radius, z + Math.cos(a) * radius];
      // Most have gone out.
      const lit = i % 3 === 0;
      pieces.push(
        piece(new BoxGeometry(0.06, 0.26, 0.06).translate(cx, y + 0.17, cz), 0xcbbd98, MATTE),
        piece(new OctahedronGeometry(0.07).scale(1, 1.7, 1).translate(cx, y - 0.2, cz), 0x9c8c6a, GLOW, 0.8, [0, 0]),
      );
      if (lit) pieces.push(piece(new OctahedronGeometry(0.06).scale(1, 1.9, 1).translate(cx, y + 0.4, cz), 0xffb24a, GLOW, 2.4));
      const chain = tube((v, into) => into.set(
        cx + (x - cx) * v * 0.6, y + v * 0.85 - Math.sin(v * Math.PI) * 0.25, cz + (z - cz) * v * 0.6,
      ), 0.02, 0.02, 3, 3);
      if (i % 2) pieces.push(piece(chain, GOLD, MATTE));
      else chain.dispose();
    }
  }
  return pieces;
}
