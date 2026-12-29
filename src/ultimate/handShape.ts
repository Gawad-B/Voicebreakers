/** Geometry of one hand from its 21 landmarks. */
import type { HandPoint } from '../core/contracts';

const WRIST = 0;
const THUMB_BASE = 2;
const THUMB_JOINT = 3;
const THUMB_TIP = 4;
const INDEX_BASE = 5;
const MIDDLE_BASE = 9;
const RING_BASE = 13;
const PINKY_BASE = 17;

export interface HandShape {
  /** The long fingers that are extended. The thumb is not among them. */
  index: boolean;
  middle: boolean;
  ring: boolean;
  little: boolean;
  /** The thumb is stretched away from the hand and points up. Only tells anything about a fist. */
  thumbUp: boolean;
  /** Unit direction of the index finger on screen, y down. */
  indexX: number;
  indexY: number;
  size: number;
}

/** Palm length plus width, scaled: length alone changes too much as the hand tips toward the camera. */
const PALM_SCALE = 0.85;
/** How far a thumb that points up may lean: a raised one leans in by itself, and the hand may tilt 35 degrees. */
const THUMB_LEAN = Math.cos((65 * Math.PI) / 180);
/** A thumb laid over a fist keeps its tip this close to the index finger's base, as a share of the palm's length. */
const THUMB_AWAY = 0.55;

type Point = readonly [number, number, number];

function distance(a: Point, b: Point): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function extended(p: readonly Point[], base: number): boolean {
  const [mcp, pip, dip, tip] = [p[base]!, p[base + 1]!, p[base + 2]!, p[base + 3]!];
  const chain = distance(mcp, pip) + distance(pip, dip) + distance(dip, tip);
  return distance(mcp, tip) > chain * 0.8 && distance(p[WRIST]!, tip) > distance(p[WRIST]!, pip) * 1.1;
}

function raisedThumb(p: readonly Point[]): boolean {
  const [base, joint, tip] = [p[THUMB_BASE]!, p[THUMB_JOINT]!, p[THUMB_TIP]!];
  const straight = distance(base, tip) > (distance(base, joint) + distance(joint, tip)) * 0.9;
  const away = distance(tip, p[INDEX_BASE]!) > distance(p[WRIST]!, p[MIDDLE_BASE]!) * THUMB_AWAY;
  const across = tip[0] - base[0];
  const down = tip[1] - base[1];
  return straight && away && -down > Math.hypot(across, down) * THUMB_LEAN;
}

/** `aspect` is the image's width over height, so that both axes use the same unit. */
export function handShape(hand: readonly HandPoint[], aspect: number): HandShape | null {
  if (hand.length < 21) return null;
  const p: Point[] = hand.map((q) => [q.x * aspect, q.y, q.z * aspect]);
  const base = p[INDEX_BASE]!;
  const tip = p[INDEX_BASE + 3]!;
  const length = Math.hypot(tip[0] - base[0], tip[1] - base[1]) || 1;
  return {
    index: extended(p, INDEX_BASE),
    middle: extended(p, MIDDLE_BASE),
    ring: extended(p, RING_BASE),
    little: extended(p, PINKY_BASE),
    thumbUp: raisedThumb(p),
    indexX: (tip[0] - base[0]) / length,
    indexY: (tip[1] - base[1]) / length,
    size: (distance(p[WRIST]!, p[MIDDLE_BASE]!) + distance(base, p[PINKY_BASE]!)) * PALM_SCALE,
  };
}
