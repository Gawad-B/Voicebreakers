/** The house as one sees it from the stage: stalls and three balconies, and in every seat the same cardboard person. */
import { BoxGeometry, BufferAttribute, BufferGeometry, LatheGeometry, Vector2 } from 'three';
import { seeded } from '../geometry';
import { bearing } from './harbourAir';
import { FIGURE, GLOW, MATTE, piece } from './land';

export const GOLD = 0x8a6a28;
export const RED = 0x541210;
const DEEP = 0x1c0807;
const CARD = [0x8a7356, 0x7c664c, 0x927b60];

const degrees = (d: number): number => (d * Math.PI) / 180;
/** The house takes three sides: from this bearing round to that one. The fourth is the scenery's. */
const FROM = degrees(252);
const SWEEP = degrees(256);

/** A band round the house, seen from inside: the profile is given as `[radius, height]`, from top to bottom. */
function band(profile: readonly (readonly [number, number])[], color: number, segments = 72): BufferGeometry {
  return piece(new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), segments, FROM, SWEEP), color, MATTE);
}

/** Head and shoulders cut out of a flat sheet, facing the middle of the stage. */
function figure(angle: number, radius: number, y: number, color: number): BufferGeometry[] {
  const [x, , z] = bearing(angle, radius);
  // Across the sheet, to the right of one who looks at it from the stage.
  const [ax, az] = [-Math.cos(angle), Math.sin(angle)];
  // It faces the middle, and so the light of a blow.
  const [nx, , nz] = bearing(angle, -1);
  const neck = y + 0.62;
  const shape = (corners: readonly (readonly [number, number, number, number])[], param: number): BufferGeometry => {
    const positions = new Float32Array(corners.length * 3);
    const normals = new Float32Array(corners.length * 3);
    const uvs = new Float32Array(corners.length * 2);
    corners.forEach(([across, up, u, v], i) => {
      positions.set([x + ax * across, up, z + az * across], i * 3);
      normals.set([nx, 0, nz], i * 3);
      uvs.set([u, v], i * 2);
    });
    const index: number[] = [];
    for (let i = 1; i < corners.length - 1; i++) index.push(0, i, i + 1);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(positions, 3));
    g.setAttribute('normal', new BufferAttribute(normals, 3));
    g.setAttribute('uv', new BufferAttribute(uvs, 2));
    g.setIndex(index);
    return piece(g, color, FIGURE, param, [x, z]);
  };
  const body = shape([
    [-0.42, y, 9, 9], [0.42, y, 9, 9], [0.4, y + 0.36, 9, 9], [0.22, neck - 0.04, 9, 9], [-0.22, neck - 0.04, 9, 9], [-0.4, y + 0.36, 9, 9],
  ], 0);
  const head = shape(Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    return [c * 0.29, neck + 0.3 + s * 0.35, c, s] as const;
  }), neck);
  return [body, head];
}

/** A row of seats filled: one figure in each, a gap for the aisles. */
function row(pieces: BufferGeometry[], random: () => number, radius: number, y: number, apart: number): void {
  const count = Math.floor((SWEEP * radius) / apart);
  for (let i = 0; i < count; i++) {
    const angle = FROM + ((i + 0.5) / count) * SWEEP;
    // Two aisles, and here and there an empty seat.
    if (i % 14 === 13 || random() < 0.04) continue;
    pieces.push(...figure(angle + (random() - 0.5) * 0.008, radius + (random() - 0.5) * 0.15, y + random() * 0.1, CARD[Math.floor(random() * CARD.length)]!));
  }
}

export function stalls(): BufferGeometry[] {
  const random = seeded(139);
  // The raked floor in steps, each with its row.
  const pieces = [band([[27.2, 2.2], [24.8, 2.2], [24.8, 1.35], [22.4, 1.35], [22.4, 0.6], [20, 0.6], [20, -0.05]], DEEP)];
  row(pieces, random, 20.6, 0.35, 1.3);
  row(pieces, random, 23, 1.1, 1.4);
  row(pieces, random, 25.4, 1.95, 1.45);
  return pieces;
}

export function balconies(): BufferGeometry[] {
  const random = seeded(149);
  const pieces: BufferGeometry[] = [];
  for (const [i, y] of [3.3, 5.7, 8.1].entries()) {
    const radius = 27.4 + i * 0.9;
    pieces.push(
      // A gold lip, the red front, a gold foot, and the dark underside going back to the wall.
      band([[radius - 0.14, y + 0.62], [radius - 0.14, y + 0.48]], GOLD),
      band([[radius, y + 0.48], [radius, y - 0.18]], RED),
      band([[radius - 0.1, y - 0.18], [radius - 0.1, y - 0.3], [radius + 3.4, y - 0.3]], GOLD),
      band([[radius + 3.3, y + 2.1], [radius + 3.3, y - 0.3]], DEEP, 48),
    );
    // Bosses of gold along the front.
    for (let k = 0; k < 40; k++) {
      const angle = FROM + ((k + 0.5) / 40) * SWEEP;
      const [x, , z] = bearing(angle, radius - 0.06);
      pieces.push(piece(new BoxGeometry(0.34, 0.34, 0.08).rotateZ(Math.PI / 4).rotateY(angle).translate(x, y + 0.15, z), GOLD, MATTE));
    }
    row(pieces, random, radius + 0.55, y + 0.3, 1.55);
  }
  // Slim columns that carry them.
  for (let k = 0; k <= 8; k++) {
    const angle = FROM + (k / 8) * SWEEP;
    const [x, , z] = bearing(angle, 29.2);
    pieces.push(piece(new BoxGeometry(0.42, 10.6, 0.42).rotateY(angle).translate(x, 5.3, z), GOLD, MATTE));
  }
  return pieces;
}

/** The back wall of the house, all the way round, with its exit lamps and a few dim lights of the boxes. */
export function backWall(): BufferGeometry[] {
  const wall = piece(new LatheGeometry([new Vector2(37, 17), new Vector2(37, -0.1)], 72), 0x210b09, MATTE);
  const pieces = [wall, band([[36.8, 11.2], [36.8, 10.8]], GOLD, 72)];
  for (const d of [-62, -8, 52, 112]) {
    const angle = degrees(d);
    const [x, , z] = bearing(angle, 36.7);
    const flat = (w: number, h: number, y: number, color: number, glow: number): BufferGeometry =>
      piece(new BoxGeometry(w, h, 0.1).rotateY(angle).translate(x, y, z), color, GLOW, glow);
    pieces.push(flat(1.7, 3, 1.5, 0x0a0404, 1), flat(0.7, 0.26, 3.35, 0x6fae8a, 1.3));
  }
  return pieces;
}
