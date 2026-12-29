/** The wrecks around the pier: the great hull that leans over the ring, the others further out, and their masts. */
import { BufferGeometry, Vector3 } from 'three';
import { seeded } from '../geometry';
import { bearing, HULL, SEA } from './harbourAir';
import { HULL_PLANKS, ROPE, tagged, WOOD } from './harbourPieces';
import { bar, loft, tube } from './pieces';

const TAR = 0x1a1c20;
const TIMBER = 0x342c26;
const CORDAGE = 0x4a4438;
const RAG = 0x59605c;

interface Wreck {
  angle: number;
  radius: number;
  /** Half its length, the height of its side and half its breadth. */
  half: number;
  height: number;
  beam: number;
  /** How far it leans over toward the pier, in radians, and how far one end lies lower than the middle, in metres. */
  lean: number;
  list: number;
  /** How deep it has settled. */
  sunk: number;
  /** Only the great hull's side is in reach of the painted row of round windows. */
  windows: boolean;
}

/** A place on a wreck's side: `s` from -1 to 1 along it, `t` from 0 at the keel to 1 at the rail. */
function place(w: Wreck, s: number, t: number, into: Vector3): Vector3 {
  const h = t * w.height * (1 + 0.26 * s ** 4);
  const out = w.beam * (1 - s ** 4) ** 0.7 * (0.35 + 0.65 * Math.sin(t * 1.9));
  const inward = out * Math.cos(w.lean) + h * Math.sin(w.lean);
  const y = h * Math.cos(w.lean) - out * Math.sin(w.lean) - s * w.list - w.sunk;
  const [sin, cos] = [Math.sin(w.angle), Math.cos(w.angle)];
  const along = s * w.half;
  return into.set(sin * (w.radius - inward) + cos * along, Math.max(SEA, y + SEA), cos * (w.radius - inward) - sin * along);
}

/** Its planked side, two thick strakes, the rail on its posts, and a bowsprit at the high end. */
function hull(w: Wreck): BufferGeometry[] {
  const side = loft(28, 9, (u, v, into) => place(w, 1 - 2 * u, v, into), (u, v) => [(1 - 2 * u) * w.half, v * w.height + (w.windows ? 0 : 40)]);
  const pieces = [tagged(side, TAR, HULL_PLANKS)];
  const along = (t: number, thick: number, color: number, out: number): void => {
    pieces.push(tagged(tube((v, into) => {
      place(w, 1 - 2 * v, t, into);
      into.x -= Math.sin(w.angle) * out;
      into.z -= Math.cos(w.angle) * out;
      return into;
    }, thick, thick, 4, 24), color, WOOD));
  };
  along(0.42, 0.22, TAR, 0.1);
  along(0.76, 0.2, TAR, 0.1);
  along(1, 0.3, TIMBER, 0.05);
  const [foot, top] = [new Vector3(), new Vector3()];
  for (let i = 1; i < 22; i++) {
    // Some of the rail's posts are gone.
    if (i % 5 === 3) continue;
    place(w, 1 - (2 * i) / 22, 1, foot);
    pieces.push(tagged(bar(foot, top.copy(foot).setY(foot.y + 0.9), 0.09, 0.07, 4), TIMBER, WOOD));
  }
  place(w, -1, 0.95, foot);
  const [sin, cos] = [Math.sin(w.angle), Math.cos(w.angle)];
  pieces.push(tagged(bar(foot, top.set(foot.x - cos * 7 - sin, foot.y + 3.4, foot.z + sin * 7 - cos), 0.34, 0.1, 5), TIMBER, WOOD));
  return pieces;
}

/** A hull whose planks are gone: its keel and the curved ribs that stand out of the water. */
function ribs(angle: number, radius: number): BufferGeometry[] {
  const pieces: BufferGeometry[] = [];
  const random = seeded(29);
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  for (let i = 0; i < 11; i++) {
    const along = (i - 5) * 2.1;
    const full = 1 - ((i - 5) / 7) ** 2;
    for (const which of [-1, 1]) {
      const tall = (4.5 + random() * 3.5) * full;
      const wide = which * (3.6 + random()) * full;
      // Some are broken off short.
      const reach = random() < 0.3 ? 0.72 + random() * 0.16 : 1;
      pieces.push(tagged(tube((v, into) => {
        const t = v * reach;
        const out = radius + wide * Math.sin(t * 2.3);
        return into.set(sin * out + cos * along, SEA - 0.3 + tall * t * t ** 0.2, cos * out - sin * along);
      }, 0.45, 0.2, 5, 7), TIMBER, WOOD));
    }
  }
  const end = (s: number, y: number): Vector3 => new Vector3(sin * radius + cos * s, y, cos * radius - sin * s);
  // What still holds them together: a few planks along the side that faces the pier, broken off where they end.
  for (const [t, from, to] of [[0.46, -9.5, 9.5], [0.66, -8.4, 0.5], [0.66, 4.2, 8.4]] as const) {
    pieces.push(tagged(tube((v, into) => {
      const along = from + (to - from) * v;
      const full = 1 - (along / 14.7) ** 2;
      const out = radius - 4 * full * Math.sin(t * 2.3);
      return into.set(sin * out + cos * along, SEA - 0.3 + 5.6 * full * t ** 2.2, cos * out - sin * along);
    }, 0.2, 0.2, 4, 10), TAR, WOOD));
  }
  pieces.push(
    tagged(bar(end(-13, SEA + 0.2), end(13, SEA + 0.4), 0.4, 0.4, 5), TAR, WOOD),
    tagged(tube((v, into) => into.copy(end(11 + Math.sin(v * 2) * 3, SEA + v * 9.5)), 0.45, 0.2, 5, 8), TAR, WOOD),
  );
  return pieces;
}

/** A sheet of torn canvas under a yard, its lower edge in tatters. Built from both sides. */
function rag(left: Vector3, right: Vector3, drop: number, seed: number): BufferGeometry[] {
  const random = seeded(seed);
  const hems = Array.from({ length: 9 }, () => 0.25 + random() * 0.75);
  return [false, true].map((back) => tagged(loft(8, 5, (u, v, into) => {
    const at = back ? 1 - u : u;
    into.lerpVectors(left, right, at);
    into.y -= v * drop * hems[Math.round(at * 8)]!;
    into.x += Math.sin(at * 7 + seed) * v * 0.5;
    return into;
  }, (u, v) => [u, v]), RAG, ROPE, (_, v) => v * v * 0.45));
}

/** A mast that stands crooked out of the water, with its yards, what is left of rope and canvas, and its stays. */
function mast(angle: number, radius: number, height: number, tilt: number, seed: number): BufferGeometry[] {
  const random = seeded(seed);
  const foot = new Vector3(...bearing(angle, radius, SEA - 0.2));
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const top = foot.clone().add(new Vector3(cos * tilt * height, height, -sin * tilt * height));
  const pieces = [tagged(bar(foot, top, 0.36, 0.13, 6), TIMBER, WOOD)];
  const yards = height > 15 ? [0.62, 0.86] : [0.78];
  for (const [k, share] of yards.entries()) {
    const middle = new Vector3().lerpVectors(foot, top, share);
    const half = height * (0.2 - k * 0.05);
    const skew = (random() - 0.5) * 0.5;
    const left = middle.clone().add(new Vector3(cos * half, half * skew, -sin * half));
    const right = middle.clone().sub(new Vector3(cos * half, half * skew, -sin * half));
    pieces.push(tagged(bar(left, right, 0.13, 0.1, 5), TIMBER, WOOD));
    if (k === 0 && random() < 0.75) pieces.push(...rag(left, right, 2.5 + random() * 3, seed * 3 + k));
    // Ends of rope that hang loose from the yard.
    for (let i = 0; i < 3; i++) {
      const from = new Vector3().lerpVectors(left, right, random());
      const long = 1.5 + random() * Math.min(5, from.y - 1);
      const end = from.clone().add(new Vector3((random() - 0.5) * 0.8, -long, (random() - 0.5) * 0.8));
      pieces.push(tagged(bar(from, end, 0.035, 0.035, 3, 5), CORDAGE, ROPE, (_, v) => v * v * 0.3));
    }
  }
  for (const side of [-1, 1]) {
    const to = new Vector3(foot.x + cos * side * height * 0.4, SEA, foot.z - sin * side * height * 0.4);
    pieces.push(tagged(bar(top, to, 0.04, 0.04, 3, 8, 0.6 + random()), CORDAGE, ROPE, (_, v) => Math.sin(v * Math.PI) * 0.12));
  }
  return pieces;
}

const degrees = (d: number): number => (d * Math.PI) / 180;

export function wrecks(): BufferGeometry[] {
  const great: Wreck = { ...HULL, half: 21, height: 13.5, beam: 5, lean: 0.3, list: 5.5, sunk: 1.5, windows: true };
  return [
    ...hull(great),
    // A bow that rises steeply where the stern has gone under, against the moon.
    ...hull({ angle: degrees(287), radius: 43, half: 15, height: 9, beam: 3.6, lean: 0.12, list: 9, sunk: 5, windows: false }),
    // And one that lies deep, far out.
    ...hull({ angle: degrees(155), radius: 58, half: 17, height: 8, beam: 4, lean: -0.22, list: -3, sunk: 2.5, windows: false }),
    ...ribs(degrees(206), 34),
    // Its own broken masts.
    ...mast(degrees(46), 34, 24, -0.2, 3),
    ...mast(degrees(75), 40, 19, 0.16, 5),
    ...mast(degrees(122), 55, 17, -0.1, 7),
    ...mast(degrees(141), 30, 14, 0.24, 11),
    ...mast(degrees(178), 47, 21, -0.13, 13),
    ...mast(degrees(233), 29, 17, -0.27, 17),
    ...mast(degrees(262), 52, 22, 0.08, 19),
    ...mast(degrees(318), 33, 13, 0.3, 23),
    ...mast(degrees(350), 44, 20, -0.17, 31),
  ];
}
