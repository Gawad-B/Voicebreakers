/** The pier's own things, bollards with rope and two lamps, and far off the drowned town and the lighthouse. */
import {
  BufferGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, LatheGeometry, TorusGeometry, Vector2, Vector3, BoxGeometry,
} from 'three';
import { WALL_HEIGHT } from '../layout';
import { seeded } from '../geometry';
import { bearing, LAMPS, LIGHTHOUSE, PIER_RADIUS, SEA } from './harbourAir';
import { BEACON, CLOCK_FACE, FAR, POST, ROPE, tagged, WARM_GLASS, WOOD } from './harbourPieces';
import { bar } from './pieces';

const PILE = 0x54483a;
const IRON = 0x23282e;
const CORDAGE = 0x6b5c3f;
export const BOLLARDS = 28;
export const BOLLARD_RADIUS = 17.28;

function column(
  top: number, bottom: number, height: number, segments: number, at: Vector3 | readonly number[], color: number, kind: number,
): BufferGeometry {
  const [x, y, z] = at instanceof Vector3 ? [at.x, at.y, at.z] : at;
  return tagged(new CylinderGeometry(top, bottom, height, segments).translate(x!, y!, z!), color, kind);
}

function bollards(): BufferGeometry[] {
  const pieces: BufferGeometry[] = [];
  const random = seeded(37);
  const post = (i: number, y: number): Vector3 => new Vector3(...bearing((i / BOLLARDS) * Math.PI * 2, BOLLARD_RADIUS, y));
  for (let i = 0; i < BOLLARDS; i++) {
    const height = WALL_HEIGHT - 0.04 - random() * 0.06;
    pieces.push(
      column(0.16, 0.21, height + 0.3, 8, post(i, height / 2 - 0.15), PILE, POST),
      column(0.13, 0.19, 0.08, 8, post(i, height + 0.04), IRON, POST),
      column(0.185, 0.185, 0.06, 8, post(i, height - 0.14), IRON, POST),
    );
    for (const [y, sag] of [[0.68, 0.11], [0.38, 0.17]] as const) {
      pieces.push(tagged(
        bar(post(i, y), post(i + 1, y), 0.045, 0.045, 4, 6, sag + random() * 0.04), CORDAGE, ROPE, (_, v) => Math.sin(v * Math.PI) * 0.012,
      ));
    }
  }
  return pieces;
}

/** The kerb at the planks' end, the beam below it, the pier's side and the piles that carry it. */
function rim(): BufferGeometry[] {
  const profile = [[PIER_RADIUS - 0.28, 0], [PIER_RADIUS - 0.26, 0.13], [PIER_RADIUS, 0.13], [PIER_RADIUS + 0.04, -0.2], [PIER_RADIUS - 0.1, -0.24], [PIER_RADIUS - 0.14, SEA - 0.1]];
  const pieces = [tagged(new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)).reverse(), 96), PILE, WOOD)];
  const random = seeded(41);
  // Old mooring piles in clusters round about, some taller than a man.
  for (let i = 0; i < 17; i++) {
    const angle = ((i + random() * 0.6) / 17) * Math.PI * 2;
    const radius = 20 + random() * 8;
    for (let k = 0; k < 1 + Math.floor(random() * 3); k++) {
      const top = -0.1 + random() ** 2 * 2.3;
      const at = bearing(angle + k * 0.02, radius + random(), SEA - 0.2);
      const foot = new Vector3(...at);
      const lean = new Vector3((random() - 0.5) * 0.5, top - foot.y, (random() - 0.5) * 0.5).add(foot);
      pieces.push(tagged(bar(foot, lean, 0.24, 0.17, 6), PILE, WOOD), column(0.17, 0.19, 0.05, 6, lean, IRON, WOOD));
    }
  }
  return pieces;
}

function lamps(): BufferGeometry[] {
  return LAMPS.flatMap(([x, y, z]) => {
    const out = new Vector3(x, 0, z).normalize();
    const behind = new Vector3(x, 0, z).addScaledVector(out, 0.42);
    const top = behind.clone().setY(y + 0.62);
    const hook = new Vector3(x, y + 0.5, z);
    return [
      tagged(bar(behind.clone().setY(-0.2), top, 0.13, 0.085, 6), PILE, WOOD),
      tagged(bar(top, hook, 0.04, 0.035, 4), IRON, WOOD),
      tagged(bar(behind.clone().setY(y - 0.2), hook, 0.03, 0.03, 4), IRON, WOOD),
      column(0.2, 0.15, 0.38, 8, [x, y, z], 0xffa238, WARM_GLASS),
      column(0.05, 0.28, 0.16, 8, [x, y + 0.29, z], IRON, WOOD),
      column(0.16, 0.1, 0.07, 8, [x, y - 0.23, z], IRON, WOOD),
    ];
  });
}

/** Roofs that stick out of the water, each sunk and tipped its own way. */
function town(): BufferGeometry[] {
  const pieces: BufferGeometry[] = [];
  const random = seeded(53);
  // Where the town lay: stretches of bearing, in degrees.
  const quarters = [[130, 200], [222, 270], [325, 385]] as const;
  for (let i = 0; i < 90; i++) {
    const [from, to] = quarters[i % 3]!;
    const angle = ((from + random() * (to - from)) * Math.PI) / 180;
    const radius = 66 + random() * 120;
    const [x, , z] = bearing(angle, radius);
    const width = 3.5 + random() * 5;
    const wall = 0.4 + random() ** 2 * 5;
    const roof = 1.6 + random() * 3;
    const turn = random() * Math.PI;
    const tip = (random() - 0.5) * 0.3;
    const color = random() < 0.5 ? 0x141c26 : 0x1c2226;
    const house = new BoxGeometry(width, wall, width * 0.8).translate(0, wall / 2, 0);
    const gable = new CylinderGeometry(width * 0.6, width * 0.6, width * 1.06, 3).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2);
    gable.scale(1, roof / (width * 0.9), 1).translate(0, wall + roof / 3, 0);
    for (const part of [house, gable]) pieces.push(tagged(part.rotateZ(tip).rotateY(turn).translate(x, SEA - 0.3, z), color, FAR));
  }
  return pieces;
}

/** A leaning spire, and the clock tower that stands over the whole city, its hands at midnight. */
function towers(): BufferGeometry[] {
  const [sx, , sz] = bearing((168 * Math.PI) / 180, 96);
  const spire = [
    new BoxGeometry(4.2, 12, 4.2).translate(0, 5, 0),
    new ConeGeometry(3.1, 9, 4).rotateY(Math.PI / 4).translate(0, 15.5, 0),
  ].map((part) => tagged(part.rotateZ(0.13).translate(sx, SEA - 1, sz), 0x131a24, FAR));
  const angle = (338 * Math.PI) / 180;
  const [cx, , cz] = bearing(angle, 150);
  const face = angle + Math.PI;
  const onFace = (geometry: BufferGeometry, out: number, up: number): BufferGeometry =>
    geometry.translate(0, 0, out).rotateY(face).translate(cx, up, cz);
  return [
    ...spire,
    ...[
      new BoxGeometry(7, 14, 7).translate(0, 6, 0),
      new BoxGeometry(8.4, 6.6, 8.4).translate(0, 16, 0),
      new ConeGeometry(5.8, 8, 4).rotateY(Math.PI / 4).translate(0, 23.3, 0),
    ].map((part) => tagged(part.rotateY(face).translate(cx, SEA - 1, cz), 0x10161f, FAR)),
    tagged(onFace(new CircleGeometry(2.4, 20), 4.25, 15), 0x8fa6a2, CLOCK_FACE),
    tagged(onFace(new BoxGeometry(0.24, 2, 0.1).translate(0, 0.9, 0), 4.35, 15), 0x10161f, FAR),
    tagged(onFace(new BoxGeometry(0.42, 1.4, 0.1).translate(0, 0.65, 0), 4.33, 15), 0x10161f, FAR),
  ];
}

function lighthouse(): BufferGeometry[] {
  const [x, , z] = bearing(LIGHTHOUSE.angle, LIGHTHOUSE.radius);
  const { lamp } = LIGHTHOUSE;
  const tall = lamp - 2.4;
  const pieces = [
    column(4.5, 9, 3.4, 7, [x, SEA + 0.6, z], 0x10161c, FAR),
    // The gallery, the glass and its cap.
    column(2.5, 2.1, 0.5, 10, [x, lamp - 1.2, z], 0x161c22, FAR),
    column(1.35, 1.35, 1.9, 10, [x, lamp, z], 0xdff6ef, BEACON),
    tagged(new ConeGeometry(1.9, 1.7, 10).translate(x, lamp + 1.8, z), 0x161c22, FAR),
    tagged(new TorusGeometry(2.4, 0.12, 4, 16).rotateX(Math.PI / 2).translate(x, lamp - 0.2, z), 0x161c22, FAR),
  ];
  // Pale and dark bands up the tower.
  for (let i = 0; i < 4; i++) {
    const at = (k: number): number => 2.7 - (k / 4) * 1.1;
    pieces.push(column(at(i + 1), at(i), tall / 4, 10, [x, SEA + 1 + (i + 0.5) * (tall / 4), z], i % 2 ? 0x1c232a : 0x66737a, FAR));
  }
  return pieces;
}

export const pierPieces = (): BufferGeometry[] => [...bollards(), ...rim(), ...lamps()];
export const farPieces = (): BufferGeometry[] => [...town(), ...towers(), ...lighthouse()];
