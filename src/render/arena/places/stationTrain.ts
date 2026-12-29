/** The train that stands at the station and never leaves: long, dark, its windows lit and empty, and in one somebody. */
import { BoxGeometry, BufferGeometry, CircleGeometry, CylinderGeometry, Vector3 } from 'three';
import { seeded } from '../geometry';
import { GHOST, GLOW, MATTE, piece } from './land';
import { loft } from './pieces';
import { track, TRAIN_AT, TRAIN_BEARING } from './stationAir';

const BODY = 0x1b2b27;
const TRIM = 0x3f5246;
const IRON = 0x14181a;
const BRASS = 0x80683a;
const CURTAIN = 0x5c3a2c;
const AMBER = 0xc99a45;

const CARRIAGE = 13.6;
/** The window somebody stands in, as distance along the tracks: in view from where a fight begins. */
export const GHOST_AT = -2.55;
export const GHOST_PLACE = new Vector3(...track(GHOST_AT, TRAIN_AT, 2.7));

/** A box by its middle: along the tracks, toward the train and up. */
function block(along: number, toward: number, y: number, long: number, high: number, deep: number, color: number): BufferGeometry {
  const [x, , z] = track(along, toward);
  return piece(new BoxGeometry(long, high, deep).rotateY(TRAIN_BEARING).translate(x, y, z), color, MATTE);
}

/** A flat shape on the train's near side, facing the ring. `shape` gives each corner: across, up. */
function pane(
  toward: number, color: number, kind: number, param: number | ((u: number, v: number) => number),
  shape: (u: number, v: number) => readonly [number, number],
): BufferGeometry {
  return piece(loft(2, 3, (u, v, into) => {
    const [along, up] = shape(u, v);
    return into.set(...track(along, toward, up));
  }, (u, v) => [u, v]), color, kind, param);
}

/** Across the ring's side of the train u runs against the tracks' own direction, or the face would point away. */
const rect = (along: number, y: number, long: number, high: number) => (u: number, v: number): readonly [number, number] =>
  [along + (0.5 - u) * long, y + (v - 0.5) * high];

function carriage(middle: number, random: () => number): BufferGeometry[] {
  const side = TRAIN_AT;
  const pieces = [
    block(middle, side + 1.5, 2.55, CARRIAGE, 2.9, 3, BODY),
    block(middle, side + 1.5, 1.05, CARRIAGE - 0.4, 0.14, 3.1, TRIM),
    block(middle, side - 0.02, 1.74, CARRIAGE, 0.07, 0.06, BRASS),
    block(middle, side - 0.02, 3.72, CARRIAGE, 0.09, 0.06, BRASS),
    block(middle, side + 1.5, 0.72, CARRIAGE - 2.4, 0.45, 2.2, IRON),
  ];
  // A roof arched from side to side.
  pieces.push(piece(loft(1, 6, (u, v, into) => {
    const a = v * Math.PI;
    return into.set(...track(middle + (0.5 - u) * (CARRIAGE - 0.1), side + 1.5 - Math.cos(a) * 1.55, 4 + Math.sin(a) * 0.55));
  }, (u, v) => [u, v]), IRON, MATTE));
  for (const end of [-1, 1]) {
    for (const axle of [2.1, 3.4]) {
      const [x, , z] = track(middle + end * (CARRIAGE / 2 - axle), side + 0.35);
      const wheel = new CylinderGeometry(0.46, 0.46, 0.18, 12).rotateX(Math.PI / 2).rotateY(TRAIN_BEARING).translate(x, 0.46, z);
      pieces.push(piece(wheel, IRON, MATTE));
    }
    // A door at each end, its small window dark.
    const door = middle + end * (CARRIAGE / 2 - 0.75);
    pieces.push(block(door, side - 0.03, 2.35, 1.05, 2.45, 0.05, TRIM), pane(side - 0.07, 0x0a0f10, MATTE, 0, rect(door, 2.95, 0.55, 0.8)));
  }
  for (let i = 0; i < 7; i++) {
    const at = middle - 4.65 + i * 1.55;
    const bright = random();
    const lit = bright < 0.12 ? 0.07 : 0.55 + bright * 0.5;
    pieces.push(
      block(at, side - 0.02, 2.72, 1.16, 1.34, 0.05, TRIM),
      // Brighter at the top, where the lamp is.
      pane(side - 0.06, AMBER, GLOW, (_, v) => lit * (0.55 + 0.75 * v), rect(at, 2.72, 0.98, 1.16)),
      block(at, side - 0.08, 2.14, 1.1, 0.07, 0.08, BRASS),
      block(at, side - 0.075, 2.92, 0.98, 0.04, 0.02, TRIM),
    );
    // Curtains tied back at the sides, their hems stirring.
    for (const hand of [-1, 1]) {
      if (random() < 0.3) continue;
      pieces.push(pane(side - 0.09, CURTAIN, MATTE, (_, v) => (1 - v) * 0.035, (u, v) => {
        const spread = 0.1 + 0.2 * v * v + 0.09 * (1 - v);
        return [at + hand * (0.49 - (hand > 0 ? u : 1 - u) * spread), 2.18 + v * 1.12];
      }));
    }
  }
  return pieces;
}

/** Head and shoulders, grey, standing still. */
function ghost(): BufferGeometry[] {
  const [x, , z] = track(GHOST_AT, TRAIN_AT - 0.1);
  const head = new CircleGeometry(0.17, 14).scale(0.9, 1.15, 1).rotateY(TRAIN_BEARING + Math.PI).translate(x, 2.82, z);
  return [
    piece(head, 0x6c7472, GHOST, 0.8),
    pane(TRAIN_AT - 0.1, 0x555d5c, GHOST, 0.8, (u, v) => [GHOST_AT + (0.5 - u) * (0.62 - 0.4 * v ** 3), 2.15 + v * 0.5]),
  ];
}

export function train(): BufferGeometry[] {
  const random = seeded(113);
  const pieces = ghost();
  for (let i = -3; i <= 3; i++) {
    const middle = i * (CARRIAGE + 0.7) - 7.2;
    pieces.push(...carriage(middle, random), block(middle + CARRIAGE / 2 + 0.35, TRAIN_AT + 1.5, 2.4, 0.75, 2.4, 1.8, IRON));
  }
  return pieces;
}
