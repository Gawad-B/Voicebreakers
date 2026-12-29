/**
 * The basin of Arashi: three worn steps round a floor of wet stone, the grate with its twelve bars, gutters running to
 * it, a hand pump and a pair of boots; and the rain, which pours, stands, and comes down all at once.
 *
 * It also holds the two bodies where no pose of theirs can: the foe caught in a half step with an arm over the head,
 * and Sable's thrust brought to the height of whoever stands there. Both are laid over the pose of the frame, after it
 * is made and before it is drawn, so nothing has to be undone.
 */
import { Color, Group, Quaternion, Vector3, type Bone, type Mesh, type Object3D, type ShaderMaterial } from 'three';
import { rigid, type MeshBuilder } from '../../characters/meshBuilder';
import { ellipsoid, loft, rod, torus, v, type Ring } from '../../characters/shapes';
import type { FighterId } from '../../core/types';
import { clamp01, easeOutCubic, lerp, smoothstep } from '../../core/math';
import { FIGHTERS } from '../../sim/fighters';
import { VICTIM_AT as D } from '../director/build';
import { ARASHI_SHOTS, DRIP, EYES, HUSH, POUR, STRIKE_AT, THRUST, TOUCH } from '../director/sable';
import { shotAt, type ShotSample } from '../director/sample';
import type { Scenery } from '../director/types';
import { createLight, disc, halo } from '../props/marlo';
import { turnBone } from '../props/sable';
import { createParts, hidePart, setPart, type Piece } from './kit';

const LAND = THRUST[1];

/* Stone, wet and dark, its edges worn pale. All cloth colours: a metal's would flash across a floor this wide. */
const RISER = 0x3b4553;
const TREAD = 0x45505f;
const LIP = 0x93a3b5;
const LEDGE = 0x3a434f;
const JOINT = 0x252c36;
const GUTTER = 0x1c232d;
const GRATE = 0x40454e;
const HOLLOW = 0x0e1218;
const PUMP = 0x5b6c70;
const BOOT = 0x1a1721;
const DRY = 0x555d68;
const FOAM = 0xeef6ff;
const RUN = 0x8fb2d8;
/* Water: clear and blue of the sky through the middle, darker to its edges, one bright spot. */
const CLEAR_BLUE = 0xa9cdee;
const HIGH_BLUE = 0x8cb2da;
const EDGE_BLUE = 0x6890bc;
const SPARKLE = 0xffffff;
const RING = 0x7fa6cc;
/** The great splash, from its dark foot to its thin edge. */
const SHEET = [0x2c5688, 0x3f74b0, 0x5f97cc, 0x8cbce6, 0xc6e4fc] as const;
/** The line round each drop and splash: its darker rim. */
const RIM_INK = 0x395a82;

/** The middle of the basin, forward of where Sable begins. */
const MID = 2.4;
const RIM = 6.8;
const STEP_WIDE = 0.4;
const STEP_HIGH = 0.25;
const OUTER = 11.5;

/* The rain. */

/** A layer repeats over this height. */
const TALL = 9;
/** Sideways for each metre fallen. */
const SLANT = 0.22;
const FALL = 0.17;
const LONG = 0.55;
const LAYERS = 6;
const PER_LAYER = 28;
const FIELD = 8.2;
/** No bead stands nearer than this to any place the camera takes, seen from above. */
const CLEAR = 2.3;
/** The line of the thrust: from where to where it is bored, and how wide. */
const BORE = [3.9, 7.4] as const;
const BORE_WIDE = 0.4;
const BORE_HIGH = 1.2;
const SLABS = 8;
const PER_SLAB = 8;

/** The same numbers every time: no chance in scenery. */
const fraction = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Where the camera goes while the rain is in the picture, seen from above, as scenery places: x to the left, z forward. */
function camerasPlaces(): readonly (readonly [number, number])[] {
  const out: [number, number][] = [];
  const s: ShotSample = { eye: [0, 0, 0], look: [0, 0, 0], fov: 0, roll: 0 };
  for (let tick = POUR; tick < 396; tick += 3) {
    shotAt(ARASHI_SHOTS, tick, s);
    out.push([-s.eye[1], s.eye[0]]);
  }
  return out;
}

/** True where a bead may hang: away from every camera, from the two and from the line of the thrust. */
function free(places: readonly (readonly [number, number])[], x: number, y: number, z: number): boolean {
  for (const [cx, cz] of places) if (Math.hypot(x - cx, z - cz) < CLEAR) return false;
  for (const z0 of [0, STRIKE_AT, D]) if (Math.hypot(x, z - z0) < 0.42) return false;
  return !(Math.abs(x) < BORE_WIDE && z > BORE[0] && z < BORE[1] && Math.abs(y - BORE_HIGH) < BORE_WIDE);
}

/** Toward the light and the cameras, from the middle of a drop to its bright spot. */
const LIT = new Vector3(0.75, 0.55, 0.25).normalize();

/** A drop's rings, from low to high: height and width as shares of its size, and colour. */
type Profile = readonly (readonly [number, number, number])[];
/** The rain's own, and the finer one of the few that are seen from near. */
const FAR: Profile = [[-0.76, 0.7, EDGE_BLUE], [-0.08, 0.99, CLEAR_BLUE], [0.62, 0.72, HIGH_BLUE]];
const NEAR: Profile = [[-0.93, 0.52, EDGE_BLUE], [-0.6, 0.86, CLEAR_BLUE], [-0.1, 1, CLEAR_BLUE], [0.42, 0.88, HIGH_BLUE], [0.8, 0.54, HIGH_BLUE]];

/**
 * One drop: a small ball, a little longer downward. Its top point is on the bone `top`, which pulls it into a thin
 * stroke while it falls.
 */
function bead(b: MeshBuilder, x: number, y: number, z: number, r: number, low: number, top: number, sides = 6, profile = FAR): void {
  b.line = 0.4;
  const rings = profile.map(([high, wide, color]) => Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * Math.PI * 2;
    return b.vertex(v(x + Math.cos(a) * r * wide, y + low + r * high, z + Math.sin(a) * r * wide), color, rigid(low), -0.45);
  }));
  const foot = b.vertex(v(x, y + low - r * 1.1, z), EDGE_BLUE, rigid(low), -0.3);
  const head = b.vertex(v(x, y + top + r * 0.98, z), HIGH_BLUE, rigid(top), -0.45);
  for (let i = 0; i < sides; i++) {
    const n = (i + 1) % sides;
    b.tri(foot, rings[0]![i]!, rings[0]![n]!);
    for (let j = 0; j + 1 < rings.length; j++) b.quad(rings[j]![i]!, rings[j + 1]![i]!, rings[j + 1]![n]!, rings[j]![n]!);
    b.tri(rings[rings.length - 1]![i]!, head, rings[rings.length - 1]![n]!);
  }
  // The spot, lying on the skin and facing the light.
  b.line = 0;
  const east = new Vector3(0, 1, 0).cross(LIT).normalize();
  const north = new Vector3().crossVectors(LIT, east);
  const spot = (dx: number, dy: number): number => b.vertex(
    v(x, y + low, z).addScaledVector(LIT, r * 1.04).addScaledVector(east, dx * r).addScaledVector(north, dy * r),
    SPARKLE, rigid(low), -1.1,
  );
  b.quad(spot(-0.24, 0), spot(0, -0.2), spot(0.24, 0), spot(0, 0.3));
  b.line = 1;
}

/** Beads strewn over the basin, each twice: the second a layer's height up and against the slant, so that it wraps. */
const layer = (n: number, places: readonly (readonly [number, number])[]): Piece => ({
  bones: 2,
  build(b) {
    for (let i = 0, made = 0; made < PER_LAYER && i < PER_LAYER * 8; i++) {
      const k = n * 1000 + i;
      const a = fraction(k) * Math.PI * 2;
      const far = Math.sqrt(fraction(k + 0.3)) * FIELD;
      const x = Math.cos(a) * far;
      const z = MID + Math.sin(a) * far;
      const y = fraction(k + 0.6) * TALL;
      if (!free(places, x, y, z)) continue;
      made++;
      const r = 0.017 + fraction(k + 0.9) * 0.012;
      bead(b, x, y, z, r, 0, 1);
      bead(b, x - SLANT * TALL, y + TALL, z, r, 0, 1);
    }
  },
});

/** The beads on the line of the thrust, a slab of it: gone when the tip has been through. */
const slab = (n: number): Piece => ({
  bones: 1,
  build(b) {
    const long = (BORE[1] - BORE[0]) / SLABS;
    for (let i = 0; i < PER_SLAB; i++) {
      const k = 9000 + n * 100 + i;
      const a = fraction(k) * Math.PI * 2;
      const far = Math.sqrt(fraction(k + 0.3)) * BORE_WIDE;
      bead(b, Math.cos(a) * far, Math.sin(a) * far, BORE[0] + (n + fraction(k + 0.6)) * long, 0.02 + fraction(k + 0.9) * 0.012, 0, 0);
    }
  },
});

const CROWNS = 4;
const PER_CROWN = 15;
const FINGERS = 6;

/**
 * Splashes: a thin ring on the stone, a low wall of water inside it and short fingers leaning out of the wall, each with a small ball at its end.
 * The ends are on the second bone, and its height is the splash's.
 */
const crowns = (n: number): Piece => ({
  bones: 2,
  build(b) {
    for (let i = 0; i < PER_CROWN; i++) {
      const k = 4000 + n * 100 + i;
      const a = fraction(k) * Math.PI * 2;
      const far = Math.sqrt(fraction(k + 0.3)) * (RIM - 0.3);
      const x = Math.cos(a) * far;
      const z = MID + Math.sin(a) * far;
      const r = 0.02 + fraction(k + 0.6) * 0.007;
      // `y` is also the share of the second bone: at any height of the splash a point stands that share of the way up.
      const at = (turn: number, size: number, y: number, color: number): number =>
        b.vertex(v(x + Math.cos(turn) * size, y, z + Math.sin(turn) * size), color, y < 0.1 ? rigid(0) : [0, 1, y], -0.45);
      b.line = 0.4;
      for (let j = 0; j < FINGERS; j++) {
        const turn = (j / FINGERS) * Math.PI * 2 + k;
        const high = 1 + 0.016 * Math.sin(k + j * 2.4);
        const [ux, uz] = [Math.cos(turn), Math.sin(turn)];
        // Its piece of the low wall, then the finger rising from it, short and leaning well outward.
        const next = turn + (Math.PI * 2) / FINGERS;
        for (const front of [true, false]) {
          const foot = at(turn, r * 1.1, 0.012, EDGE_BLUE);
          const beside = at(next, r * 1.1, 0.012, EDGE_BLUE);
          const lip = at(turn, r * 1.7, 0.42, CLEAR_BLUE);
          const along = at(next, r * 1.7, 0.42, CLEAR_BLUE);
          if (front) b.quad(foot, beside, along, lip);
          else b.quad(lip, along, beside, foot);
        }
        const out = (side: number, far: number, y: number): number => at(turn + side, r * far, y, CLEAR_BLUE);
        const l = out(-0.42, 1.6, 0.34);
        const m = out(0.42, 1.6, 0.34);
        const n = b.vertex(v(x + Math.cos(turn + 0.11) * r * 2.9, high, z + Math.sin(turn + 0.11) * r * 2.9), CLEAR_BLUE, rigid(1), -0.45);
        const o = b.vertex(v(x + Math.cos(turn - 0.11) * r * 2.9, high, z + Math.sin(turn - 0.11) * r * 2.9), CLEAR_BLUE, rigid(1), -0.45);
        b.quad(l, m, n, o);
        b.quad(o, n, m, l);
        // The ball at its end: two rings, so that it is not a diamond from the side.
        const size = 0.0095;
        const cx = x + ux * r * 3;
        const cz = z + uz * r * 3;
        const band = (up: number, color: number): number[] => [0, 1, 2, 3].map((q) => b.vertex(
          v(cx + Math.cos((q * Math.PI) / 2 + turn) * size, high + up, cz + Math.sin((q * Math.PI) / 2 + turn) * size),
          color, rigid(1), -0.6,
        ));
        const upper = band(size * 0.55, CLEAR_BLUE);
        const lower = band(-size * 0.55, HIGH_BLUE);
        const crownOf = b.vertex(v(cx, high + size, cz), SPARKLE, rigid(1), -0.6);
        const under = b.vertex(v(cx, high - size, cz), CLEAR_BLUE, rigid(1), -0.45);
        for (let q = 0; q < 4; q++) {
          const w = (q + 1) % 4;
          b.tri(upper[q]!, crownOf, upper[w]!);
          b.quad(lower[q]!, upper[q]!, upper[w]!, lower[w]!);
          b.tri(lower[w]!, under, lower[q]!);
        }
      }
      b.line = 0;
      for (let j = 0; j < 8; j++) {
        const from = (j / 8) * Math.PI * 2;
        const to = ((j + 1) / 8) * Math.PI * 2;
        b.quad(at(from, r * 2.3, 0.008, RING), at(from, r * 2.6, 0.008, RING), at(to, r * 2.6, 0.008, RING), at(to, r * 2.3, 0.008, RING));
      }
      b.line = 1;
    }
  },
});

/** One single drop, larger than the rain and rounder to look at, about its own middle. */
const single: Piece = {
  bones: 1,
  build(b) {
    bead(b, 0, 0, 0, 0.027, 0, 0, 12, NEAR);
  },
};

/* The great splash of the thrust: a thin cup of water, open toward Sable, its edge drawn out into tongues. */

/** The cup's rows from foot to edge, each as height and reach: it flares outward. */
const CUP = [[0, 1], [0.3, 1.01], [0.58, 1.07], [0.82, 1.17], [1, 1.32]] as const;
/** From where to where round the middle, 0 being straight on; the side of the camera stays open. */
const CUP_FROM = -1.9;
const CUP_TO = 0.25;
/** Each tongue's height against the cup's, no two neighbours alike, and its ball's size. */
const TONGUES = [
  [0.62, 0.1], [0.86, 0.14], [0.7, 0.11], [1.02, 0.13], [0.84, 0.1], [1.2, 0.17], [0.92, 0.12], [1.08, 0.15], [0.74, 0.11], [0.9, 0.13],
] as const;
const PER_TONGUE = 3;
const CUP_COLUMNS = TONGUES.length * PER_TONGUE;

const turnOfColumn = (i: number): number => lerp(CUP_FROM, CUP_TO, i / CUP_COLUMNS);

/** The height of the cup's edge at a column: up to a point at each tongue, dipping between them. */
function edgeAt(i: number): number {
  const ahead = 0.62 + 0.38 * Math.cos(turnOfColumn(i) + 0.25);
  const n = Math.min(TONGUES.length - 1, Math.floor(i / PER_TONGUE));
  const tall = TONGUES[n]![0];
  const share = i % PER_TONGUE === 1 ? 0.86 * tall : i % PER_TONGUE === 2 ? 0.66 * tall : 0.5;
  return ahead * share;
}

/** The cup. Its second bone tears it: the columns weighted to it fall faster and leave deep notches. */
const sheetOfWater: Piece = {
  bones: 2,
  build(b) {
    // One light over the whole of it, so that only the colour shades it and no face of it shows.
    b.shaped((_, out) => {
      out.set(0.85, 0.5, -0.15).normalize();
      return 1;
    }, () => {
      b.line = 0;
      for (const front of [true, false]) {
        // The inner face stands a little inside the outer, or each would flicker through the other.
        const inside = front ? 1 : 0.975;
        const rows = CUP.map(([high, far], j) => Array.from({ length: CUP_COLUMNS + 1 }, (_, i) => {
          const turn = turnOfColumn(i);
          const notch = clamp01(Math.sin(i * 1.45) * 0.9 + Math.sin(i * 0.53 + 1) * 0.5);
          const weight = notch * high;
          return b.vertex(
            v(Math.sin(turn) * far * inside, high * edgeAt(i), Math.cos(turn) * far * inside), SHEET[j]!,
            weight > 0 ? [0, 1, weight] : rigid(0), -0.4,
          );
        }));
        for (let j = 0; j + 1 < rows.length; j++) {
          for (let i = 0; i < CUP_COLUMNS; i++) {
            const [p, q, r, s] = [rows[j]![i]!, rows[j]![i + 1]!, rows[j + 1]![i + 1]!, rows[j + 1]![i]!];
            if (front) b.quad(p, q, r, s);
            else b.quad(s, r, q, p);
          }
        }
      }
      b.line = 1;
    });
  },
};

/** A tongue of the cup, and loose from it a falling drop: a round head, and a tail that thickens toward its root. */
const tongue: Piece = {
  bones: 1,
  build(b) {
    const skin = rigid(0);
    const sides = 7;
    b.line = 0.45;
    const rings = ([[-2.15, 0.14, SHEET[3]], [-1.25, 0.48, SHEET[3]], [-0.45, 0.9, SHEET[2]], [0.42, 0.92, SHEET[3]]] as const)
      .map(([y, r, color]) => Array.from({ length: sides }, (_, i) => {
        const a = (i / sides) * Math.PI * 2;
        return b.vertex(v(Math.cos(a) * r, y, Math.sin(a) * r), color, skin, -0.3);
      }));
    const head = b.vertex(v(0, 1.02, 0), SHEET[4], skin, -0.4);
    for (let i = 0; i < sides; i++) {
      const n = (i + 1) % sides;
      for (let j = 0; j + 1 < rings.length; j++) b.quad(rings[j]![i]!, rings[j + 1]![i]!, rings[j + 1]![n]!, rings[j]![n]!);
      b.tri(rings[3]![i]!, head, rings[3]![n]!);
    }
    b.line = 1;
  },
};

/* The basin. */

const TURN = 48;

/** A flat band of the floor between two rounds about the middle, from height `y0` at the inner to `y1` at the outer. */
function annulus(b: MeshBuilder, r0: number, y0: number, r1: number, y1: number, color: number, other = color): void {
  const skin = rigid(0);
  for (let i = 0; i < TURN; i++) {
    const c = i % 2 ? color : other;
    const corner = (j: number, r: number, y: number): number => {
      const a = (j / TURN) * Math.PI * 2;
      return b.vertex(v(Math.sin(a) * r, y, MID + Math.cos(a) * r), c, skin);
    };
    b.quad(corner(i, r0, y0), corner(i, r1, y1), corner(i + 1, r1, y1), corner(i + 1, r0, y0));
  }
}

/** A thin bar on the floor from one place to another. */
function strip(b: MeshBuilder, x0: number, z0: number, x1: number, z1: number, wide: number, y: number, color: number, glow = 0): void {
  const skin = rigid(0);
  const long = Math.hypot(x1 - x0, z1 - z0);
  const sx = (-(z1 - z0) / long) * wide / 2;
  const sz = ((x1 - x0) / long) * wide / 2;
  const at = (x: number, z: number): number => b.vertex(v(x, y, z), color, skin, glow);
  const a = at(x0 + sx, z0 + sz);
  const c = at(x1 + sx, z1 + sz);
  const d = at(x1 - sx, z1 - sz);
  const e = at(x0 - sx, z0 - sz);
  b.quad(a, c, d, e);
}

const out = (r: number, a: number, y: number): Vector3 => v(Math.sin(a) * r, y, MID + Math.cos(a) * r);

/** Gutters: how many, and the turn of the first, so that none runs along the line between the two. */
const GUTTERS = 6;
const GUTTER_AT = 0.52;
const GRATE_WIDE = 0.95;

const stone: Piece = {
  bones: 1,
  build(b) {
    const skin = rigid(0);
    for (let n = 0; n < 3; n++) {
      const r = RIM + n * STEP_WIDE;
      const top = (n + 1) * STEP_HIGH;
      annulus(b, r, n * STEP_HIGH, r, top, RISER, JOINT);
      // The edge every foot has trodden.
      annulus(b, r, top, r + 0.07, top, LIP);
      annulus(b, r + 0.07, top, n < 2 ? r + STEP_WIDE : OUTER, top, n < 2 ? TREAD : LEDGE, n < 2 ? TREAD : RISER);
    }
    // Two gutter mouths of plain iron in the lowest riser, far side, where the gutters end.
    for (const a of [GUTTER_AT, -GUTTER_AT]) {
      for (let i = -3; i <= 3; i++) {
        rod(b, out(RIM - 0.03, a + i * 0.014, 0), out(RIM - 0.03, a + i * 0.014, 0.21), 0.016, 0.016, GRATE, skin, 5);
      }
      for (const y of [0.01, 0.22]) rod(b, out(RIM - 0.03, a - 0.055, y), out(RIM - 0.03, a + 0.055, y), 0.026, 0.026, GRATE, skin, 5);
      strip(b, ...flat(RIM - 0.4, a), ...flat(RIM, a), 0.62, 0.006, HOLLOW);
    }
    // The hand pump on the top step.
    const pump = out(8.3, -1.15, 0.75);
    const up = (x: number, y: number, z: number): Vector3 => v(pump.x + x, pump.y + y, pump.z + z);
    rod(b, up(0, 0, 0), up(0, 0.12, 0), 0.26, 0.2, PUMP, skin, 8);
    rod(b, up(0, 0.1, 0), up(0, 0.95, 0), 0.13, 0.11, PUMP, skin, 10);
    ellipsoid(b, up(0, 1.0, 0), 0.15, 0.12, 0.15, PUMP, skin, 8, 5);
    rod(b, up(0, 0.72, 0), up(0.42, 0.68, 0), 0.055, 0.045, PUMP, skin, 7);
    rod(b, up(0.42, 0.68, 0), up(0.44, 0.56, 0), 0.045, 0.045, PUMP, skin, 7);
    rod(b, up(0, 1.02, 0), up(-0.55, 1.34, 0), 0.03, 0.025, GRATE, skin, 6);
    ellipsoid(b, up(-0.57, 1.35, 0), 0.05, 0.05, 0.05, GRATE, skin, 6, 4);
    // A pair of boots somebody left.
    for (const [a, lean] of [[1.22, 0], [1.29, 0.22]] as const) {
      const at = out(7.0, a, STEP_HIGH);
      const rings: Ring[] = [[0.42, 0.075], [0.4, 0.085], [0.14, 0.07], [0.06, 0.085]].map(([y, r]) => ({
        p: v(at.x + lean * y!, at.y + y!, at.z), rx: r!, rz: r!, color: BOOT, skin,
      }));
      loft(b, rings, { segments: 6, capStart: true, capEnd: true, spacing: 1 });
      ellipsoid(b, v(at.x - 0.08, at.y + 0.055, at.z), 0.14, 0.06, 0.075, BOOT, skin, 6, 4);
    }
  },
};

/** The place on the floor `r` from the middle at the turn `a`, as x and z. */
function flat(r: number, a: number): [number, number] {
  return [Math.sin(a) * r, MID + Math.cos(a) * r];
}

/** What lies flat on the floor: the gutters and the round grate whose twelve bars are an hour ring. */
const floor: Piece = {
  bones: 1,
  build(b) {
    const skin = rigid(0);
    for (let i = 0; i < GUTTERS; i++) {
      const a = GUTTER_AT + (i / GUTTERS) * Math.PI * 2;
      strip(b, ...flat(GRATE_WIDE + 0.14, a), ...flat(RIM - 0.02, a), 0.26, 0.008, GUTTER);
      for (const side of [1, -1]) {
        const [x0, z0] = flat(GRATE_WIDE + 0.14, a);
        const [x1, z1] = flat(RIM - 0.02, a);
        const sx = Math.cos(a) * 0.15 * side;
        const sz = -Math.sin(a) * 0.15 * side;
        strip(b, x0 + sx, z0 + sz, x1 + sx, z1 + sz, 0.035, 0.012, LIP);
      }
    }
    annulus(b, 0.01, 0.006, GRATE_WIDE, 0.006, HOLLOW);
    annulus(b, GRATE_WIDE, 0.012, GRATE_WIDE + 0.16, 0.012, GRATE);
    torus(b, v(0, 0.014, MID), v(1, 0, 0), v(0, 0, 1), GRATE_WIDE, 0.028, GRATE, skin, 36);
    torus(b, v(0, 0.014, MID), v(1, 0, 0), v(0, 0, 1), 0.2, 0.024, GRATE, skin, 16);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      rod(b, out(0.2, a, 0.018), out(GRATE_WIDE, a, 0.018), 0.022, 0.03, GRATE, skin, 5);
      // The quarter hours are marked heavier.
      strip(b, ...flat(GRATE_WIDE + 0.02, a), ...flat(GRATE_WIDE + 0.15, a), i % 3 ? 0.035 : 0.09, 0.018, LIP);
    }
  },
};

/** Water in one gutter, laid along +z from the grate, with pale tongues on it. */
const stream: Piece = {
  bones: 1,
  build(b) {
    strip(b, 0, GRATE_WIDE + 0.16, 0, RIM - 0.05, 0.22, 0, RUN, -0.35);
    for (let z = GRATE_WIDE + 0.5; z < RIM - 0.5; z += 0.62) {
      strip(b, -0.05, z, 0.03, z + 0.3, 0.05, 0.004, FOAM, -0.8);
    }
  },
};

/** The round under the canopy that stays dry. */
const dry: Piece = {
  bones: 1,
  build(b) {
    const skin = rigid(0);
    const middle = b.vertex(v(0, 0, 0), DRY, skin);
    const edge = Array.from({ length: 28 }, (_, i) => {
      const a = (i / 28) * Math.PI * 2;
      return b.vertex(v(Math.sin(a), 0, Math.cos(a)), DRY, skin);
    });
    edge.forEach((p, i) => b.tri(middle, p, edge[(i + 1) % edge.length]!));
  },
};

/* The two bodies. */

/** The nth bone that hangs from another: the rig is built in one order, and its bones have no names. */
function boneChild(parent: Object3D, n: number): Object3D {
  for (let i = 0, seen = 0; i < parent.children.length; i++) {
    const c = parent.children[i]!;
    if ((c as Bone).isBone && seen++ === n) return c;
  }
  return parent;
}

/** The bones that are turned here, found from the hips down through each one's parent. */
export function rigParts(root: Object3D) {
  const hips = boneChild(root, 0);
  const chest = boneChild(boneChild(boneChild(hips, 0), 0), 0);
  const head = boneChild(boneChild(chest, 0), 0);
  const upperArmL = boneChild(boneChild(chest, 1), 0);
  const upperArmR = boneChild(boneChild(chest, 2), 0);
  const foreArmL = boneChild(upperArmL, 0);
  const foreArmR = boneChild(upperArmR, 0);
  const thighL = boneChild(hips, 1);
  const thighR = boneChild(hips, 2);
  return {
    hips, chest, head, upperArmL, foreArmL, handL: boneChild(foreArmL, 0), upperArmR, handR: boneChild(foreArmR, 0),
    thighL, shinL: boneChild(thighL, 0), footL: boneChild(boneChild(thighL, 0), 0),
    thighR, shinR: boneChild(thighR, 0), footR: boneChild(boneChild(thighR, 0), 0),
  };
}

type Body = ReturnType<typeof rigParts>;

/** The point of the umbrella: the far mark on what hangs from the right hand. */
function pointOf(hand: Object3D): Object3D | null {
  for (let i = 0; i < hand.children.length; i++) {
    const holder = hand.children[i]!;
    for (let k = 0; k < holder.children.length; k++) {
      const mark = holder.children[k]!;
      if (!(mark as Bone).isBone && !(mark as Mesh).isMesh && mark.position.z > 0.9) return mark;
    }
  }
  return null;
}

export interface Basin extends Scenery {
  triangles: number;
  draws: number;
  bones: number;
}

export function sableScenery(): Basin {
  const places = camerasPlaces();
  const ground = createParts([
    stone, floor, ...Array.from({ length: GUTTERS }, () => stream), dry,
  ], null);
  const rain = createParts([
    ...Array.from({ length: LAYERS }, (_, n) => layer(n, places)),
    ...Array.from({ length: CROWNS }, (_, n) => crowns(n)),
    ...Array.from({ length: SLABS }, (_, n) => slab(n)),
    // Two into the palm, one past the sign, the one moved, the one let go, the late one off a rib.
    single, single, single, single, single, single,
    sheetOfWater, ...TONGUES.map(() => tongue),
  ], RIM_INK);
  const light = createLight(320, 'add', 2);
  const root = new Group();
  root.add(ground.root, rain.root, light.mesh);

  const [steps, lie] = ground.bones as unknown as [Bone, Bone];
  const streams = ground.bones.slice(2, 2 + GUTTERS) as Bone[];
  const dryRound = ground.bones[2 + GUTTERS]!;
  let next = 0;
  const take = (n: number): Bone[] => (rain.bones as Bone[]).slice(next, (next += n));
  const layers = take(LAYERS * 2);
  const splashes = take(CROWNS * 2);
  const slabs = take(SLABS);
  const [palmA, palmB, past, moved, loosed, late] = take(6) as [Bone, Bone, Bone, Bone, Bone, Bone];
  const [sheet, torn] = take(2) as [Bone, Bone];
  const tongues = take(TONGUES.length);

  const shot: ShotSample = { eye: [0, 0, 0], look: [0, 0, 0], fov: 0, roll: 0 };
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const d = new Vector3();
  const q = new Quaternion();
  const none = new Quaternion();
  const u = new Vector3();
  const w = new Vector3();
  const PALE = new Color(0xbcd4ff);
  const WHITE = new Color(0xf0f8ff);

  /* Who stands in the picture: looked for anew each frame, nothing kept that could go stale. */
  let sable: Object3D | null = null;
  let foe: Object3D | null = null;
  let mine: Body | null = null;
  let theirs: Body | null = null;
  let point: Object3D | null = null;

  function look(): void {
    const all = root.parent?.children;
    if (!all) return;
    let me: Object3D | null = null;
    let them: Object3D | null = null;
    for (let i = 0; i < all.length; i++) {
      const o = all[i]!;
      if (!o.visible || !(o.name in FIGHTERS)) continue;
      if ((o.name as FighterId) === 'sable') me = o;
      else them = o;
    }
    if (me !== sable) {
      sable = me;
      mine = me ? rigParts(me) : null;
      point = mine ? pointOf(mine.handR) : null;
    }
    if (them !== foe) {
      foe = them;
      theirs = them ? rigParts(them) : null;
    }
  }

  /** Turns `bone` so that `child` lies the unit way `dir` from it, the share `k` of the way there. */
  function aim(bone: Object3D, child: Object3D, dir: Vector3, k: number): void {
    bone.getWorldPosition(c);
    child.getWorldPosition(d).sub(c).normalize();
    q.setFromUnitVectors(d, dir).slerp(none, 1 - k);
    turnBone(bone, q);
  }


  /** Of the foe's chest as it stood: where the thrust goes. */
  let theirHeight = 0;

  /** A way told as the foe's own: x to their left, z their front. */
  const theirWay = (x: number, y: number, z: number): Vector3 => u.set(x, y, z).normalize().applyQuaternion(foe!.quaternion)
    .applyQuaternion(root.getWorldQuaternion(q));

  /** Caught half way through a step, an arm up over the head against the rain, the face turned from it. */
  function holdFoe(tick: number): void {
    if (!theirs || !foe) return;
    const k = smoothstep(clamp01((tick - 56) / 14)) * (tick < LAND ? 1 : 1 - clamp01((tick - LAND) / 4));
    if (k <= 0) return;
    foe.updateWorldMatrix(true, true);
    root.updateWorldMatrix(true, false);
    const t = theirs;
    aim(t.thighL, t.shinL, theirWay(0.08, -0.72, 0.68), k);
    aim(t.shinL, t.footL, theirWay(0.02, -0.96, -0.28), k);
    aim(t.thighR, t.shinR, theirWay(-0.06, -0.96, -0.27), k);
    aim(t.shinR, t.footR, theirWay(-0.02, -0.92, -0.38), k);
    aim(t.upperArmL, t.foreArmL, theirWay(0.55, 0.78, 0.42), k);
    aim(t.foreArmL, t.handL, theirWay(-0.88, 0.45, 0.2), k);
    // Down and away from it, until the eyes find Sable.
    const bowed = k * (1 - smoothstep(clamp01((tick - EYES) / 5)));
    if (bowed > 0) {
      q.setFromAxisAngle(theirWay(1, 0, 0), 0.34 * bowed);
      turnBone(t.head, q);
      q.setFromAxisAngle(w.set(0, 1, 0), 0.6 * bowed);
      turnBone(t.head, q);
    }
    // Then the face comes up out of the shelter of the arm: that is all that can move.
    const lifted = k * smoothstep(clamp01((tick - EYES) / 5));
    if (lifted > 0) {
      q.setFromAxisAngle(theirWay(1, 0, 0), -0.42 * lifted);
      turnBone(t.head, q);
    }
  }

  /** The thrust goes to the body that is there, whatever its height: the arm is brought down or up to meet it. */
  function aimThrust(tick: number): void {
    if (!mine || !theirs || !point || !sable) return;
    const k = smoothstep(clamp01((tick - THRUST[0]) / 4)) * (1 - clamp01((tick - 396) / 6));
    if (k <= 0) return;
    sable.updateWorldMatrix(true, true);
    // The chest as it stood: afterwards the foe is in the air.
    root.localToWorld(b.set(0, 0, D - 0.2));
    foe!.updateWorldMatrix(true, true);
    theirs.chest.getWorldPosition(a);
    const high = tick < LAND ? a.y : theirHeight;
    if (tick < LAND) theirHeight = a.y;
    mine.upperArmR.getWorldPosition(c);
    point.getWorldPosition(d);
    u.set(b.x - c.x, (high || 1.2) - c.y, b.z - c.z).normalize();
    w.copy(d).sub(c).normalize();
    q.setFromUnitVectors(w, u).slerp(none, 1 - k);
    turnBone(mine.upperArmR, q);
  }
  /** How far the rain has fallen. It stands from `HUSH` on, within two ticks. */
  const fallen = (tick: number): number => (Math.min(tick, HUSH + 1) - POUR) * FALL;
  /** How long a drop is drawn. */
  const drawn = (tick: number): number => (tick < HUSH ? 1 : tick < LAND ? 1 - clamp01((tick - HUSH) / 2) : 1 + clamp01((tick - LAND) / 3) * 1.6);

  function pour(tick: number): void {
    const long = drawn(tick) * LONG;
    // It comes down into the picture from above, and after the blow it all comes down and none follows.
    const coming = Math.max(0, 10 - (tick - POUR) * 0.75);
    const rush = Math.max(0, tick - LAND) * 0.62;
    for (let n = 0; n < LAYERS; n++) {
      const low = layers[n * 2]!;
      const high = layers[n * 2 + 1]!;
      if (tick < POUR || tick >= 398) {
        hidePart(low);
        hidePart(high);
        continue;
      }
      const down = (fallen(tick) + (n / LAYERS) * TALL) % TALL;
      const y = coming - down - rush;
      const x = SLANT * (down + rush - coming);
      setPart(low, x, y, 0, 1);
      setPart(high, x - SLANT * long, y + long, 0, 1);
    }
  }

  function splash(tick: number): void {
    for (let n = 0; n < CROWNS; n++) {
      const base = splashes[n * 2]!;
      const tips = splashes[n * 2 + 1]!;
      // Each set rises and sinks in its turn; where the hand closes all four are up, each at another height.
      const at = ((Math.min(tick, HUSH) - HUSH) / 11 + 0.22 + n * 0.19) % 1;
      const turnOf = at < 0 ? at + 1 : at;
      const loud = tick < LAND ? clamp01((tick - POUR - 8) / 6) : 1 - clamp01((tick - 372) / 18);
      if (loud <= 0) {
        hidePart(base);
        hidePart(tips);
        continue;
      }
      const size = tick >= LAND ? 1.8 : 1;
      setPart(base, 0, 0, 0, 1);
      setPart(tips, 0, Math.max(0.004, (0.055 + Math.sin(turnOf * Math.PI) * 0.025) * loud * size), 0, 1);
    }
  }

  function bore(tick: number): void {
    const long = (BORE[1] - BORE[0]) / SLABS;
    // The point of the thrust, along the floor.
    const front = BORE[0] + clamp01((tick - THRUST[0]) / 6) * (BORE[1] - BORE[0]);
    const height = theirHeight || 1.15;
    for (let n = 0; n < SLABS; n++) {
      if (tick < POUR + 6 || tick >= LAND || (tick > THRUST[0] && front >= BORE[0] + (n + 0.5) * long)) {
        hidePart(slabs[n]!);
        continue;
      }
      // They come down to their places and are there as the hand closes.
      setPart(slabs[n]!, 0, lerp(BORE_HIGH, height, clamp01((tick - 300) / 40)) + Math.max(0, HUSH + 1 - tick) * FALL * 1.4, 0, 1);
    }
  }

  /** A single drop that falls from `from` to `to` over `ticks`, and is gone. */
  function falls(bone: Bone, tick: number, at: number, ticks: number, x: number, from: number, to: number, z: number): void {
    const t = (tick - at) / ticks;
    if (t < 0 || t > 1) {
      hidePart(bone);
      return;
    }
    setPart(bone, x, lerp(from, to, t * t), z, 1);
    // Small ones, and not drawn out far: some pass close to the lens.
    bone.scale.set(0.7, 0.7 + 1.3 * t, 0.7);
  }

  function drops(tick: number): void {
    falls(past, tick, 7, 13, 0.34, 2.15, 1.25, 0.33);
    falls(palmA, tick, 28, 8, 0.2, 2.1, 1.2, 0.62);
    falls(palmB, tick, 33, 7, 0.27, 2.0, 1.19, 0.57);
    // They lie in the hand until it shuts.
    if (tick >= 36 && tick < HUSH) setPart(palmA, 0.2, 1.2, 0.62, 0.6);
    if (tick >= 40 && tick < HUSH) setPart(palmB, 0.27, 1.19, 0.57, 0.45);
    // The one bead: it hangs before them, two fingers move it, and there it stays.
    if (tick >= HUSH && tick < LAND) {
      const t = smoothstep(clamp01((tick - TOUCH[0]) / (TOUCH[1] - TOUCH[0])));
      setPart(moved, lerp(0.12, 0.56, t), lerp(1.55, 1.52, t), lerp(1.1 + 0.68, 1.5 + 0.45, t), 2);
    } else hidePart(moved);
    // And the one that lets go, between the two.
    if (tick >= HUSH && tick < DRIP[1]) {
      const t = clamp01((tick - DRIP[0]) / (DRIP[1] - DRIP[0]));
      setPart(loosed, -0.12, lerp(1.25, 0.03, t * t), STRIKE_AT + 1.05, 1.5);
      loosed.scale.y = 1.5 * (1 + 1.5 * t);
    } else hidePart(loosed);
    // One late drop off a rib.
    falls(late, tick, 402, 14, 0.5, 1.95, 0.02, 0.25);
    if (late.scale.x > 0.5) late.scale.multiplyScalar(1.6);
  }

  function water(tick: number): void {
    // Full in the pour and in the wave, still between, then low.
    const flow = tick < LAND ? clamp01((tick - 58) / 16) : tick < 384 ? 1.5 : lerp(1.5, 0.45, clamp01((tick - 384) / 14));
    for (let i = 0; i < GUTTERS; i++) {
      const bone = streams[i]!;
      if (flow <= 0 || tick >= 410) {
        hidePart(bone);
        continue;
      }
      const at = GUTTER_AT + (i / GUTTERS) * Math.PI * 2;
      setPart(bone, 0, 0.018, MID, 1, at);
      bone.scale.x = Math.max(0.05, flow);
    }
    const round = smoothstep(clamp01((tick - 364) / 8)) * (1 - clamp01((tick - 398) / 10));
    setPart(dryRound, 0, 0.022, STRIKE_AT + 0.15, 1.15 * round);
  }

  /** The steps rise out of the ground as the circle opens, and sink as it closes. */
  function basin(tick: number): void {
    const up = easeOutCubic(clamp01((tick - POUR) / 16)) * (1 - smoothstep(clamp01((tick - 397) / 13)));
    if (up <= 0.001) {
      hidePart(steps);
      hidePart(lie);
      return;
    }
    setPart(steps, 0, (up - 1) * 1.1, 0, 1);
    setPart(lie, 0, (up - 1) * 0.08, 0, 1);
  }

  /** The ring the one drop leaves. */
  function rings(tick: number): void {
    const since = tick - DRIP[1];
    if (since < 0 || since > 40) return;
    a.set(-0.12, 0.03, STRIKE_AT + 1.05);
    u.set(1, 0, 0);
    w.set(0, 0, 1);
    const fade = 1 - since / 40;
    for (let k = 0; k < 2; k++) {
      const r = 0.06 + Math.max(0, since - k * 8) * 0.028;
      if (k && since < 8) continue;
      halo(light, a, u, w, r, r + 0.07, WHITE, 1.1 * fade, 32);
      halo(light, a, u, w, r, Math.max(0, r - 0.04), WHITE, 1.1 * fade, 32);
    }
    if (since < 6) disc(light, a, u, w, 0.14, PALE, 1 - since / 6);
  }

  /* The great splash, by the tick since the blow: up at once, out, then sinking while its tongues fly off. */
  const cupReach = (since: number): number => 0.5 + easeOutCubic(clamp01(since / 12)) * 2.1 + since * 0.035;
  const cupHigh = (since: number): number => 1.75 * easeOutCubic(clamp01(since / 6)) * (1 - smoothstep(clamp01((since - 11) / 14)));
  const cupMiddle = STRIKE_AT + 1.55;

  function wall(tick: number): void {
    const since = tick - LAND;
    if (since < 0 || since >= 30) {
      hidePart(sheet);
      hidePart(torn);
      for (let n = 0; n < TONGUES.length; n++) hidePart(tongues[n]!);
      return;
    }
    const reach = cupReach(since);
    const high = Math.max(0.02, cupHigh(since));
    const tear = smoothstep(clamp01((since - 11) / 9)) * 0.85;
    setPart(sheet, 0, 0, cupMiddle, 1);
    setPart(torn, 0, high * (1 - tear), cupMiddle, 1);
    sheet.scale.set(reach, high, reach * 0.85);
    torn.scale.copy(sheet.scale);
    for (let n = 0; n < TONGUES.length; n++) {
      const column = n * PER_TONGUE + 1;
      const turn = turnOfColumn(column);
      const size = TONGUES[n]![1] * easeOutCubic(clamp01(since / 5)) * (1 - clamp01((since - 22) / 8));
      // Let loose one after another from 14 on.
      const loose = 14 + (n % 3) * 1.6;
      const held = Math.min(since, loose);
      const flown = Math.max(0, since - loose) / 60;
      const out = cupReach(held) * 1.32;
      const speed = 2.2 + (n % 3) * 0.8;
      const rise = 1.4 + TONGUES[n]![0];
      const x = Math.sin(turn) * (out + speed * flown);
      const z = cupMiddle + Math.cos(turn) * (out * 0.85 + speed * flown);
      const y = edgeAt(column) * cupHigh(held) + size * 1.2 + rise * flown - 7 * flown * flown;
      // It leans out with the cup's lip; loose, it points the way it is going.
      const lean = flown > 0 ? Math.atan2(speed, rise - 14 * flown) : 0.55;
      setPart(tongues[n]!, x, Math.max(0.03, y), z, size, turn, lean);
    }
  }

  function reset(): void {
    theirHeight = 0;
    for (const bone of ground.bones) hidePart(bone);
    for (const bone of rain.bones) hidePart(bone);
    light.begin();
    light.end();
  }

  return {
    root,
    triangles: ground.triangles + rain.triangles + light.triangles,
    draws: ground.draws + rain.draws + 1,
    bones: Math.max(ground.bones.length, rain.bones.length),
    update(tick) {
      shotAt(ARASHI_SHOTS, tick, shot);
      look();
      holdFoe(tick);
      aimThrust(tick);
      basin(tick);
      pour(tick);
      splash(tick);
      bore(tick);
      drops(tick);
      water(tick);
      wall(tick);
      light.begin();
      rings(tick);
      light.end();
    },
    reset,
    dispose() {
      ground.dispose();
      rain.dispose();
      light.mesh.geometry.dispose();
      (light.mesh.material as ShaderMaterial).dispose();
      root.removeFromParent();
    },
  };
}
