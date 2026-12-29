/**
 * The theatre of Maboroshi: a paper screen nine metres wide in a wooden frame, its two cloth curtains, two cords, the
 * shadows of her dog and her heron jointed with pins, her scissors as high as the screen, and behind the paper a stool,
 * a lamp and a coat hook.
 *
 * The shadows are placed by what the seats see: a point is given where it shall look to be beside the two fighters, and
 * is put on the line from the camera through it, just before the paper.
 */
import { Color, Group, ShapeUtils, Vector2, Vector3, type Bone, type Object3D, type ShaderMaterial, type SkinnedMesh } from 'three';
import { B, RIG_BONES } from '../../characters/bones';
import { rigid, type MeshBuilder } from '../../characters/meshBuilder';
import { NELL_COLOURS as C } from '../../characters/nell/colours';
import { circleOutline, ellipsoid, loft, rod, torus, v, type Ring } from '../../characters/shapes';
import { clamp01, easeInOutCubic, easeOutCubic, lerp, smoothstep } from '../../core/math';
import { curtainAt, CUT_F, PAPER_FROM, PAPER_HIGH, PAPER_R, PAPER_TO, PHANTOM_SHOTS, UNROLL } from '../director/nell';
import { FLASH } from '../../render/shared';
import { VICTIM_AT } from '../director/build';
import { shotAt, type ShotSample } from '../director/sample';
import type { Scenery } from '../director/types';
import { createLight } from '../props/marlo';
import { createParts, hidePart, setPart, type Piece } from './kit';

/*
 * In the dark of the theatre there is no sun to speak of, so the stage has one lamp of its own: it borrows the light of
 * a blow, and a blow that burns meanwhile makes it brighter. Footlights before the play, a candle before her face.
 */
const FOOT = new Color(0xffd9a8);
const FOOT_STRENGTH = 8;
const CANDLE_STRENGTH = 2.4;
/** What a blow adds to it, against what it gives by itself from close by. */
const BLOW = 1.5;
/** By this tick the theatre is gone and the sun is back. */
const SUNNY = 411;

/** The height of the head bone of the foe the heron's pecks were drawn for. */
const STAND = 1.35;
/** How far each half of the cut paper stands from the cut when it has fallen open. */
const PARTED = 0.9;
/** Warm white, with a light of its own: the one bright thing. */
const PAPER = 0xf2e0b0;
const PAPER_GLOW = -0.9;
const PAPER_PATCH = 0xd9bf88;
/** Her card seen against the lamp: dark, and still not as black as who stands before it. */
const SHADE = 0x694632;
const SHADE_GLOW = -0.55;
const FRAME = 0x6d4628;
const FRAME_DEEP = 0x4c2f1a;
const ROPE = 0xb89a66;
const SACK = 0x8c7550;
/** What stands behind the paper is lit by the lamp there. */
const LIT = -0.45;

/** How far the shadows hang before the paper, and the curtain before them. */
const SHADOW_R = PAPER_R + 0.1;
const CURTAIN_R = PAPER_R + 0.32;
/** The blow that tears it. */
const LAND_AT = 360;
/** The cut to the bow. */
const AFTERMATH = 396;

/* Flat card. */

type Points = readonly (readonly [number, number])[];

/** A cut-out in the plane of x and y, seen from both sides, its holes right through it. */
function flat(b: MeshBuilder, outline: Points, color: number, glow = 0, holes: readonly Points[] = [], z = 0): void {
  const skin = rigid(0);
  const loops = [outline, ...holes].map((loop, i) => {
    const points = loop.map(([x, y]) => new Vector2(x, y));
    return ShapeUtils.isClockWise(points) === (i === 0) ? points.reverse() : points;
  });
  const all = loops.flat();
  const front = all.map((p) => b.vertex(v(p.x, p.y, z + 0.002), color, skin, glow));
  const back = all.map((p) => b.vertex(v(p.x, p.y, z - 0.002), color, skin, glow));
  for (const [i, j, k] of ShapeUtils.triangulateShape(loops[0]!, loops.slice(1))) {
    b.tri(front[i!]!, front[j!]!, front[k!]!);
    b.tri(back[i!]!, back[k!]!, back[j!]!);
  }
}

const round = (x: number, y: number, r: number, n = 12): [number, number][] => circleOutline(r, n).map((p) => [p.x + x, p.y + y]);
const shade = (b: MeshBuilder, outline: Points, holes: readonly Points[] = []): void => flat(b, outline, SHADE, SHADE_GLOW, holes);
/** A brass pin, a hair to each side of the card. */
function pin(b: MeshBuilder, x: number, y: number, r: number): void {
  for (const z of [0.004, -0.004]) flat(b, round(x, y, r, 10), C.brass, -0.7, [], z);
}
const card = (build: (b: MeshBuilder) => void): Piece => ({ bones: 1, build });

/*
 * The dog, in the metres of the puppet she carries, +x where it looks. The head and the jaw turn about their hinge.
 */

/** Where its teeth take hold, from the hinge. */
const BITE: readonly [number, number] = [0.13, -0.006];

const dogHead = card((b) => {
  shade(b, [[-0.06, -0.022], [-0.05, 0.05], [-0.024, 0.088], [0.012, 0.102], [0.066, 0.094], [0.096, 0.062], [0.17, 0.048], [0.184, 0.022], [0.176, 0.002],
    [0.162, 0], [0.152, -0.03], [0.14, 0], [0.118, 0], [0.108, -0.022], [0.094, 0], [0.072, 0], [0.062, -0.025], [0.048, 0], [0.004, 0], [-0.03, -0.035]],
  [round(0.064, 0.048, 0.017)]);
  shade(b, [[-0.032, 0.066], [-0.034, 0.196], [0.036, 0.096], [0.012, 0.074]]);
  pin(b, 0, 0, 0.0095);
  pin(b, -0.005, 0.078, 0.007);
});

const dogJaw = card((b) => {
  shade(b, [[-0.03, 0.006], [0.028, -0.004], [0.04, 0.02], [0.054, -0.004], [0.082, -0.004], [0.093, 0.022], [0.106, -0.004], [0.126, -0.004],
    [0.139, 0.026], [0.152, -0.004], [0.168, -0.006], [0.163, -0.032], [0.09, -0.05], [0.028, -0.058], [-0.022, -0.048]]);
});

/** Chest and shoulder, the pin of the leg on it, a thick tail behind. About its own middle. */
const dogChest = card((b) => {
  shade(b, [[-0.13, -0.04], [-0.09, 0.05], [-0.02, 0.085], [0.05, 0.07], [0.09, 0.02], [0.075, -0.05], [0.01, -0.085], [-0.07, -0.08]],
    [[[-0.095, -0.035], [-0.07, 0.03], [-0.03, 0.045], [-0.055, 0.02], [-0.07, -0.035]]]);
  shade(b, [[-0.11, -0.01], [-0.19, 0], [-0.232, 0.055], [-0.242, 0.13], [-0.214, 0.172], [-0.182, 0.163], [-0.192, 0.11], [-0.162, 0.065], [-0.105, 0.05]]);
  pin(b, -0.103, 0.015, 0.008);
  pin(b, 0.03, -0.03, 0.009);
});

/** One long, from nought to one along x and one wide: a neck or a part of a leg between two pins. */
const link = (near: number, far: number): Piece => card((b) => {
  shade(b, [[-0.04, -near / 2], [1.04, -far / 2], [1.04, far / 2], [-0.04, near / 2]]);
});
/** The same with a paw or a foot at its end. */
const shank = card((b) => {
  shade(b, [[-0.04, -0.5], [0.86, -0.32], [1.0, -1.1], [1.1, -0.9], [1.06, 0.5], [0.9, 0.5], [-0.04, 0.5]]);
});

/* The heron. */

/** Its body about its own middle. */
const heronBody = card((b) => {
  shade(b, [[0.09, 0.015], [0.058, -0.045], [0, -0.062], [-0.06, -0.054], [-0.205, -0.105], [-0.17, -0.044], [-0.112, 0.018], [-0.04, 0.054],
    [0.03, 0.058], [0.075, 0.045]], [[[-0.115, -0.042], [-0.04, -0.022], [0.032, 0.012], [-0.042, 0.004]]]);
  pin(b, 0.056, 0.016, 0.01);
  pin(b, -0.018, -0.043, 0.01);
});

/** Where the point of its beak is, from the top of its neck. */
const BEAK: readonly [number, number] = [0.218, -0.012];

const heronHead = card((b) => {
  shade(b, [[-0.014, -0.018], [0.02, -0.042], [0.05, -0.014], [BEAK[0], BEAK[1]], [0.072, 0.03], [0.04, 0.052], [-0.006, 0.05], [-0.066, 0.072],
    [-0.028, 0.028], [-0.03, 0.002]], [round(0.026, 0.018, 0.0155)]);
  pin(b, -0.004, -0.014, 0.0095);
});

/*
 * Her scissors, in metres, the brass pin at nought: a blade upward and its round handle below on the other side, so
 * that turning it opens the pair. The other half is this one mirrored.
 */

/** How high its point is above the pin. */
const BLADE = 4;

const half = (way: 1 | -1, z: number, more?: (b: MeshBuilder) => void): Piece => card((b) => {
  const put = (points: Points): [number, number][] => points.map(([x, y]) => [way * x, y]);
  const piece = (outline: Points, holes: readonly Points[] = []): void =>
    flat(b, put(outline), SHADE, SHADE_GLOW, holes.map(put), z);
  // The long point, its cutting edge straight along the middle.
  piece([[0, -0.12], [0, BLADE], [-0.14, 3.15], [-0.36, 1.4], [-0.38, 0.14], [-0.18, -0.24]]);
  piece([[-0.34, 0.1], [0.06, -0.18], [0.52, -1.02], [0.2, -1.14]]);
  piece(round(0.5, -1.5, 0.56, 20), [round(0.5, -1.5, 0.34, 16)]);
  more?.(b);
});

const rivet = (b: MeshBuilder): void => {
  for (const [r, color, z] of [[0.17, C.brass, 0.02], [0.06, C.card, 0.025]] as const) flat(b, round(0, 0, r, 16), color, -0.7, [], z);
};

/* The screen and what holds it. Pieces of paper hang from their top edge, toward +x from their own left end. */

const paper = (from: number, to: number, more?: (b: MeshBuilder) => void): Piece => card((b) => {
  flat(b, [[from, 0], [to, 0], [to, -PAPER_HIGH], [from, -PAPER_HIGH]], PAPER, PAPER_GLOW);
  more?.(b);
});
/** An old tear higher up, with a strip of paper glued over it. */
const mended = (b: MeshBuilder): void => {
  const at = (points: Points): [number, number][] => points.map(([x, y]) => [x - (PAPER_TO - CUT_F) + 0.3, y]);
  flat(b, at([[0.5, -0.7], [1.55, -1.25], [1.45, -1.46], [0.4, -0.9]]), PAPER_PATCH, PAPER_GLOW, [], 0.006);
  flat(b, at([[0.62, -0.86], [0.9, -1.04], [0.82, -0.98], [1.34, -1.3], [1.06, -1.11], [1.12, -1.17]]), PAPER_PATCH, -0.45, [], 0.009);
};

const roller = card((b) => {
  const skin = rigid(0);
  const long = PAPER_TO - PAPER_FROM;
  rod(b, v(-0.06, 0, 0), v(long + 0.06, 0, 0), 0.08, 0.08, FRAME, skin, 8);
  for (const x of [-0.08, long + 0.08]) ellipsoid(b, v(x, 0, 0), 0.07, 0.12, 0.12, C.brass, skin, 8, 5);
});

/** Posts, the crossbar with its patch, the rail of the curtain, and outside each post a cord with its sandbag. */
const frame = card((b) => {
  const skin = rigid(0);
  const left = PAPER_FROM - 0.14;
  const right = PAPER_TO + 0.14;
  const top = PAPER_HIGH + 0.16;
  const box = (x0: number, x1: number, y0: number, y1: number, color: number, z = 0, deep = 0.09): void => {
    const rings: Ring[] = [y0, y1].map((y) => ({ p: v((x0 + x1) / 2, y, z), rx: (x1 - x0) / 2, rz: deep, color, skin, power: 8 }));
    loft(b, rings, { segments: 8, capStart: true, capEnd: true, spacing: 1 });
  };
  for (const x of [left, right]) {
    box(x - 0.12, x + 0.12, 0, top + 0.3, FRAME);
    box(x - 0.28, x + 0.28, 0, 0.14, FRAME_DEEP, 0, 0.3);
  }
  box(left - 0.3, right + 0.3, top - 0.14, top + 0.12, FRAME);
  box(left, right, 0, 0.09, FRAME_DEEP);
  // The patch nailed over a split in the crossbar.
  box(2.2, 2.95, top - 0.18, top + 0.16, FRAME_DEEP, 0.02, 0.1);
  for (const x of [2.3, 2.85]) ellipsoid(b, v(x, top - 0.02, 0.13), 0.04, 0.04, 0.03, C.brass, skin, 6, 4);
  rod(b, v(left, PAPER_HIGH + 0.02, 0.3), v(right, PAPER_HIGH + 0.02, 0.3), 0.035, 0.035, C.brass, skin, 6);
  for (const [x, low] of [[left - 0.24, 1.5], [right + 0.24, 2.4]] as const) {
    rod(b, v(x, low, 0), v(x, top, 0), 0.022, 0.022, ROPE, skin, 5);
    const rings: Ring[] = [[low - 0.55, 0.13], [low - 0.5, 0.2], [low - 0.2, 0.19], [low - 0.04, 0.09], [low, 0.04], [low + 0.08, 0.07]]
      .map(([y, r]) => ({ p: v(x, y!, 0), rx: r!, rz: r! * 0.8, color: SACK, skin }));
    loft(b, rings, { segments: 10, capStart: true, capEnd: true, spacing: 1 });
  }
});

/** The cord she jumps for: one long, downward. */
const cord = card((b) => {
  const skin = rigid(0);
  rod(b, v(0, 0, 0), v(0, -1, 0), 0.02, 0.02, ROPE, skin, 5);
});
const knot = card((b) => {
  const skin = rigid(0);
  ellipsoid(b, v(0, 0, 0), 0.045, 0.055, 0.045, ROPE, skin, 8, 5);
  rod(b, v(0, -0.03, 0), v(0, -0.17, 0), 0.03, 0.055, C.gold, skin, 8);
});

/** Half of the curtain, folded, from its rail toward +x: dark red like her coat, a gold hem and tassels. */
const CURTAIN_WIDE = (PAPER_TO - PAPER_FROM) / 2 + 0.1;
const curtain = card((b) => {
  const skin = rigid(0);
  const COLUMNS = 40;
  const rows = [[PAPER_HIGH, C.redDeep], [PAPER_HIGH - 0.55, C.red], [0.62, C.red], [0.6, C.gold], [0.42, C.gold], [0.4, C.redDeep], [0.14, C.redDeep]] as const;
  const fold = (i: number): number => Math.sin((i / COLUMNS) * Math.PI * 16) * 0.07;
  const made = rows.map(([y, color]) => Array.from({ length: COLUMNS + 1 }, (_, i) =>
    b.vertex(v((i / COLUMNS) * CURTAIN_WIDE, y, fold(i)), color, skin, -0.14)));
  for (let j = 0; j + 1 < rows.length; j++) {
    // Two rows of one height part two colours and have no face between them.
    if (Math.abs(rows[j]![0] - rows[j + 1]![0]) < 0.05) continue;
    for (let i = 0; i < COLUMNS; i++) {
      // Seen from both sides, for the two halves hang mirrored.
      b.quad(made[j + 1]![i]!, made[j + 1]![i + 1]!, made[j]![i + 1]!, made[j]![i]!);
      b.quad(made[j]![i]!, made[j]![i + 1]!, made[j + 1]![i + 1]!, made[j + 1]![i]!);
    }
  }
  for (let i = 1; i < COLUMNS; i += 4) {
    const x = (i / COLUMNS) * CURTAIN_WIDE;
    ellipsoid(b, v(x, 0.34, fold(i) + 0.05), 0.04, 0.045, 0.04, C.gold, skin, 6, 4, -0.3);
    rod(b, v(x, 0.32, fold(i) + 0.05), v(x, 0.07, fold(i) + 0.05), 0.025, 0.07, C.goldDeep, skin, 6, -0.3);
  }
});

/** What was behind it all along. About the middle of the stool on the floor. */
const behind = card((b) => {
  const skin = rigid(0);
  for (const [x, z] of [[-0.24, -0.2], [0.24, -0.2], [0, 0.25]] as const) rod(b, v(x * 1.35, 0, z * 1.35), v(x, 0.6, z), 0.04, 0.035, FRAME, skin, 6, LIT);
  loft(b, [[0.6, 0.3], [0.68, 0.33]].map(([y, r]) => ({ p: v(0, y!, 0), rx: r!, rz: r!, color: 0xa8744a, skin, glow: LIT })),
    { segments: 14, capStart: true, capEnd: true, spacing: 1 });
  torus(b, v(0, 0.28, 0), v(1, 0, 0), v(0, 0, 1), 0.24, 0.02, FRAME, skin, 16, LIT);
  // The lamp on it.
  loft(b, [[0.68, 0.14], [0.73, 0.16], [0.82, 0.06]].map(([y, r]) => ({ p: v(0, y!, 0), rx: r!, rz: r!, color: C.brass, skin, glow: LIT })),
    { segments: 12, capStart: true, capEnd: true, spacing: 1 });
  ellipsoid(b, v(0, 0.96, 0), 0.13, 0.17, 0.13, C.stageLight, skin, 12, 8, -2);
  rod(b, v(0, 1.11, 0), v(0, 1.22, 0), 0.07, 0.04, C.brass, skin, 8, LIT);
  // A post with a hook, and a coat that is not on it.
  rod(b, v(0.85, 0, -0.1), v(0.85, 1.85, -0.1), 0.05, 0.045, FRAME, skin, 6, LIT);
  rod(b, v(0.6, 0.04, -0.1), v(1.1, 0.04, -0.1), 0.045, 0.045, FRAME, skin, 6, LIT);
  for (const s of [1, -1]) {
    rod(b, v(0.85, 1.72, -0.1), v(0.85 + s * 0.22, 1.66, -0.1), 0.025, 0.022, C.brass, skin, 6, LIT);
    rod(b, v(0.85 + s * 0.22, 1.66, -0.1), v(0.85 + s * 0.26, 1.82, -0.1), 0.022, 0.016, C.brass, skin, 6, LIT);
  }
});

/** A long strip off the cut, about its own middle. */
const scrap = card((b) => flat(b, [[-0.42, -0.025], [0.42, -0.025], [0.42, 0.025], [-0.42, 0.025]], PAPER, -0.6));

const SCRAPS = 8;

/*
 * The shadows' moves: a row for each moment, held in small steps as something moved by hand is.
 */

type Row = readonly number[];

/** The tick as the hand moves it: in steps of three, and on every key. */
function step(rows: readonly Row[], tick: number): number {
  let at = Math.floor(tick / 3) * 3;
  for (let k = 0; k < rows.length; k++) if (rows[k]![0]! > at && rows[k]![0]! <= tick) at = rows[k]![0]!;
  return at;
}

/** Fills `out` with the row at `tick`. */
function sample(rows: readonly Row[], tick: number, out: number[]): void {
  const at = step(rows, tick);
  let i = 0;
  while (i + 1 < rows.length && rows[i + 1]![0]! <= at) i++;
  const a = rows[i]!;
  const b = rows[i + 1];
  const t = b ? clamp01((at - a[0]!) / (b[0]! - a[0]!)) : 0;
  for (let k = 1; k < a.length; k++) out[k - 1] = b ? lerp(a[k]!, b[k]!, t) : a[k]!;
}

/* Tick; point of the bite (along, up); turn of the head, up being more; how far the jaw is open; chest (along, up). */
const DOG_NOSE: readonly Row[] = [[104, 2.3, 0.7, 0, 0.15, 0, 0], [110, 3.55, 0.75, 0.05, 0.2, 0, 0], [115, 3.6, 0.75, 0.2, 0.45, 0, 0], [122, 2.2, 0.7, 0, 0.1, 0, 0]];
const DOG_ONE: readonly Row[] = [
  [130, 3.2, 0.45, 0, 0.2, 2.2, 0.55], [136, 5.25, 0.42, 0.12, 0.85, 4.1, 0.6], [140, 5.92, 0.46, -0.05, 0.14, 4.75, 0.62],
  [150, 5.9, 0.52, 0.05, 0.14, 4.7, 0.66], [156, 5.3, 0.4, 0.1, 0.4, 4.2, 0.55], [184, 5.0, 0.42, 0, 0.3, 4.0, 0.55],
];
const DOG_THREE: readonly Row[] = [
  [244, 0.6, 2.2, 0.05, 0.35, -3.6, 1.6], [250, 4.7, 1.7, 0.2, 1.0, 0.2, 1.6], [254, 6.1, 1.25, 0.1, 1.05, 1.5, 1.45],
  [256, 6.4, 1.0, -0.02, 0.2, 1.8, 1.35], [259, 6.35, 1.15, 0.06, 0.2, 1.8, 1.4],
  [263, 5.75, 1.25, 0.2, 0.2, 1.3, 1.55], [270, 6.75, 1.1, -0.12, 0.2, 2.1, 1.4], [277, 5.8, 1.25, 0.2, 0.2, 1.35, 1.55],
  [282, 6.3, 2.3, 0.5, 0.85, 1.9, 1.9], [286, 6.2, 2.5, 0.55, 0.9, 1.9, 2.0], [292, 6.2, 2.5, 0.55, 0.9, 1.9, 2.0],
];
/* Tick; middle of the body (along, up); point of the beak (along, up); turn of the head, down being less; the two feet. */
const HERON_NOSE: readonly Row[] = [[116, 7.6, 1.6, 7.0, 2.05, -0.2, 7.5, 7.8], [120, 7.2, 1.6, 6.4, 2.0, -0.25, 7.1, 7.4], [125, 7.2, 1.6, 6.4, 1.9, -0.55, 7.1, 7.4], [130, 7.7, 1.6, 7.1, 2.0, -0.2, 7.6, 7.9]];
const HERON_ONE: readonly Row[] = [
  [146, 7.4, 3.0, 6.7, 3.6, -0.7, 7.5, 7.9], [155, 7.3, 1.6, 6.5, 2.7, -0.85, 7.1, 7.6], [160, 7.0, 1.35, 5.92, 1.5, -0.75, 6.9, 7.4],
  [166, 7.05, 1.35, 6.0, 1.55, -0.75, 6.9, 7.4], [172, 7.3, 1.5, 6.6, 2.3, -0.4, 7.1, 7.6], [184, 7.4, 1.5, 6.8, 2.4, -0.35, 7.2, 7.7],
];
const HERON_TWO: readonly Row[] = [
  [190, 7.6, 1.2, 6.9, 2.4, -0.3, 7.5, 8.1], [194, 7.4, 1.5, 6.6, 3.0, -0.3, 6.9, 8.0], [198, 7.5, 1.6, 6.3, 3.35, -0.5, 7.6, 7.0],
  [201, 7.25, 1.55, 6.05, 3.1, -0.95, 6.8, 7.8], [204, 7.1, 1.5, 5.95, 1.38, -0.95, 6.7, 7.7], [207, 7.2, 1.55, 6.3, 2.6, -0.8, 6.7, 7.7],
  [211, 7.1, 1.45, 5.85, 1.15, -1.0, 6.7, 7.7], [214, 7.2, 1.55, 6.25, 2.5, -0.8, 6.7, 7.7], [218, 7.1, 1.48, 5.92, 1.28, -0.95, 6.7, 7.7],
  [224, 7.25, 1.6, 6.3, 3.0, -0.5, 6.7, 7.7], [238, 7.25, 1.6, 6.3, 3.0, -0.5, 6.7, 7.7],
];
/* Tick; height of the pin; how far each half is turned from shut. */
const SNIP: readonly Row[] = [
  [326, -4.3, 0.6], [338, -0.7, 0.62], [344, 1.3, 0.66], [348, 2.1, 0.68], [353, 2.1, 0.68], [356, 2.1, 0.4],
  [LAND_AT, 2.1, 0.02], [362, 2.1, 0.02], [369, -4.6, 0.02],
];

/** Sizes of the puppets on the screen, as many times as large as in her hands. */
const AS_LIFE = 3.4;
const LIFE_DOG = 3.6;
const TWICE = 6.6;
/** Its head is cut smaller against the body than the puppet's, so that the large one shows its neck. */
const HEAD_CUT = 0.74;
const HUGE = 12.5;

export interface Theatre extends Scenery {
  triangles: number;
  draws: number;
  bones: number;
}

export function nellScenery(): Theatre {
  const parts = createParts([
    frame, paper(0, CUT_F - PAPER_FROM), paper(CUT_F - PAPER_TO, 0, mended), roller,
    cord, knot, curtain, curtain, behind,
    dogChest, link(0.9, 0.7), link(1, 0.8), link(1, 0.8), dogHead, dogJaw,
    heronBody, link(1, 0.75), link(1, 0.9), link(1, 1), heronHead, link(1, 0.7), shank, link(1, 0.7), shank,
    half(1, 0), half(-1, 0.006, rivet), ...Array.from({ length: SCRAPS }, () => scrap),
  ], null);
  const bones = parts.bones as Bone[];
  const [wood, sheetL, sheetR, roll, rope, tassel, curtainL, curtainR, stool] = bones as
    [Bone, Bone, Bone, Bone, Bone, Bone, Bone, Bone, Bone];
  const [chest, neck, legA, legB, head, jaw] = bones.slice(9, 15) as [Bone, Bone, Bone, Bone, Bone, Bone];
  const [body, neckA, neckB, neckC, beak, thighA, shinA, thighB, shinB] = bones.slice(15, 24) as
    [Bone, Bone, Bone, Bone, Bone, Bone, Bone, Bone, Bone];
  const [bladeL, bladeR] = bones.slice(24, 26) as [Bone, Bone];
  const scraps = bones.slice(26);

  /** Darkens the paper toward its edges, and all of it until the lamp is lit. */
  const lamp = createLight(400, 'multiply', 1);
  /** The lamp's own light, seen through the cut. */
  const glare = createLight(200, 'add', 2);
  const root = new Group();
  root.add(parts.root, lamp.mesh, glare.mesh);

  const shot: ShotSample = { eye: [0, 0, 0], look: [0, 0, 0], fov: 0, roll: 0 };
  const row: number[] = [];
  const grey = new Color(0xffffff);
  const warm = new Color(0xffc070);
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const d = new Vector3();

  /** How high the foe's head stands: 0 until it has been looked at. */
  let stand = 0;

  /** The foe is whichever body stands where the victim is put; a head bone is all that is wanted of it. */
  function measure(): void {
    root.updateWorldMatrix(true, false);
    root.localToWorld(a.set(0, 0, VICTIM_AT));
    for (const other of root.parent?.children ?? []) {
      if (Math.hypot(other.position.x - a.x, other.position.z - a.z) > 0.6) continue;
      other.traverse((o: Object3D) => {
        const found = (o as SkinnedMesh).skeleton?.bones;
        if (!stand && found && found.length >= RIG_BONES) stand = found[B.head]!.getWorldPosition(b).y;
      });
    }
  }

  /* What the lamp should be, and what it was last set to: anything else found there is a blow's. */
  const place = new Vector3();
  let strength = 0;
  const burning = new Color(0, 0, 0);
  const blow = new Color(0, 0, 0);

  function lamplight(power: number, f: number, r: number, up: number): void {
    strength = power;
    if (power > 0) root.localToWorld(place.set(-r, up, f));
  }

  /** After the effects have had their turn with the light, and before anything it falls on is drawn. */
  function shineOnAll(): void {
    const now = FLASH.uFlashColor.value;
    if (strength <= 0) return;
    if (!now.equals(burning)) blow.copy(now);
    FLASH.uFlashPlace.value.copy(place);
    now.copy(burning.copy(blow).multiplyScalar(BLOW).add(put.copy(FOOT).multiplyScalar(strength)));
  }
  const put = new Color();

  function putOut(): void {
    strength = 0;
    if (FLASH.uFlashColor.value.equals(burning)) FLASH.uFlashColor.value.setRGB(0, 0, 0);
    burning.setRGB(0, 0, 0);
    blow.setRGB(0, 0, 0);
  }
  parts.root.traverse((o) => {
    if (!(o as SkinnedMesh).isSkinnedMesh) return;
    o.renderOrder = -1;
    o.onBeforeRender = shineOnAll;
  });

  /** `shot` is the one on. */
  function illuminate(tick: number): void {
    const [eyeF, eyeR] = shot.eye;
    if (tick >= 300 && tick < 326) {
      // A little over a metre before her face, toward whoever looks.
      const away = Math.hypot(eyeF - 4.2, eyeR);
      lamplight(CANDLE_STRENGTH, 4.2 + (eyeF - 4.2) * 1.1 / away, eyeR * 1.1 / away, 1.75);
    } else if (tick >= 58 && tick < SUNNY) {
      // Stronger for the bow, where the two stand far apart.
      const bow = tick < AFTERMATH ? 1 : 2.5;
      lamplight(FOOT_STRENGTH * bow * clamp01((tick - 58) / 6) * clamp01((SUNNY - tick) / 4), shot.look[0], 2.6, 0.9);
    } else putOut();
  }

  /* Seats: `u` along and `v` up where the two fighters stand, onto the shadows' plane. */
  const onPlane = (): number => (shot.eye[1] - SHADOW_R) / shot.eye[1];
  const alongOn = (u: number): number => shot.eye[0] + (u - shot.eye[0]) * onPlane();
  const upOn = (h: number): number => shot.eye[2] + (h - shot.eye[2]) * onPlane();
  /** The seat point that falls on a place along the paper: what is kept inside these stays on it. */
  const seatOf = (f: number): number => shot.eye[0] + (f - shot.eye[0]) / onPlane();

  /**
   * A flat part with its pin at a seat point, looking `way` along the screen, turned by `turn`. `wide` below 1 shows it
   * on its way round.
   */
  function show(bone: Bone, u: number, h: number, size: number, turn: number, way: 1 | -1 = 1, wide = 1): void {
    setPart(bone, -SHADOW_R, upOn(h), alongOn(u), size * onPlane(), (-way * Math.PI) / 2, 0, turn);
    if (size > 0) bone.scale.x *= wide;
  }

  /** A part one long stretched from one seat point to another, `thick` wide. */
  function span(bone: Bone, u0: number, h0: number, u1: number, h1: number, thick: number): void {
    const k = onPlane();
    const du = (u1 - u0) * k;
    const dh = (h1 - h0) * k;
    const long = Math.hypot(du, dh);
    if (long < 0.01 || thick <= 0) {
      hidePart(bone);
      return;
    }
    setPart(bone, -SHADOW_R, upOn(h0), alongOn(u0), 1, -Math.PI / 2, 0, Math.atan2(dh, du));
    bone.scale.set(long, thick * k, 1);
  }

  /** The dog at `size`; without its `whole` only its head and neck look in. */
  function dog(size: number, whole: boolean): void {
    const [u, h, turn, open, cu, ch] = row as [number, number, number, number, number, number];
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const hu = u - (BITE[0] * cos - BITE[1] * sin) * size;
    const hh = h - (BITE[0] * sin + BITE[1] * cos) * size;
    show(head, hu, hh, size, turn);
    show(jaw, hu, hh, size, turn - open);
    const back = 0.035 * size;
    if (!whole) {
      span(neck, seatOf(PAPER_FROM), hh - 0.03 * size, hu - back * cos, hh - back * sin, 0.1 * size);
      return;
    }
    show(chest, cu, ch, size, turn * 0.4);
    span(neck, cu + 0.04 * size, ch + 0.02 * size, hu - back * cos * 0.4, hh - back * sin * 0.4, 0.1 * size);
    // Two forelegs from the shoulder to the floor, or hanging where the floor is far.
    const paw = Math.max(0.02, ch - 0.2 * size);
    span(legA, cu + 0.03 * size, ch - 0.03 * size, cu + 0.15 * size, paw, 0.035 * size);
    span(legB, cu - 0.01 * size, ch - 0.04 * size, cu + 0.05 * size, paw, 0.035 * size);
  }

  function noDog(): void {
    for (const bone of [chest, neck, legA, legB, head, jaw]) hidePart(bone);
  }

  /** A leg bent backward, from the hip at (u, h) to the foot on the floor. */
  function leg(upper: Bone, lower: Bone, u: number, h: number, foot: number, size: number): void {
    const knee = (u + foot) / 2 + 0.06 * size;
    const low = h * 0.48;
    span(upper, u, h, knee, low, 0.022 * size);
    span(lower, knee, low, foot, 0.015 * size, 0.018 * size);
  }

  /** The heron at `size`, looking back toward her. */
  function heron(size: number, whole: boolean): void {
    const [u, h, bu, drawn, turn, footA, footB] = row as [number, number, number, number, number, number, number];
    // Low, where it pecks, the beak goes by the foe's own height.
    const bh = drawn + (stand ? Math.max(-0.35, Math.min(0.6, stand - STAND)) * clamp01(2.4 - drawn) : 0);
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    // Mirrored: its own x runs back along the screen.
    const headSize = size * (size > AS_LIFE + 1 ? HEAD_CUT : 1);
    const nu = bu + (BEAK[0] * cos - BEAK[1] * sin) * headSize;
    const nh = bh - (BEAK[0] * sin + BEAK[1] * cos) * headSize;
    show(beak, nu, nh, headSize, turn, -1);
    const su = u - 0.075 * size;
    const sh = h + 0.025 * size;
    // The neck in an S: out from the breast, back over it, and up to the head.
    const c1u = su - 0.14 * size;
    const c1h = sh + 0.01 * size;
    const c2u = nu + 0.13 * size;
    const c2h = nh - 0.05 * size;
    const bend = (t: number, p0: number, p1: number, p2: number, p3: number): number => {
      const s = 1 - t;
      return s * s * s * p0 + 3 * s * s * t * p1 + 3 * s * t * t * p2 + t * t * t * p3;
    };
    const u1 = bend(1 / 3, su, c1u, c2u, nu);
    const h1 = bend(1 / 3, sh, c1h, c2h, nh);
    const u2 = bend(2 / 3, su, c1u, c2u, nu);
    const h2 = bend(2 / 3, sh, c1h, c2h, nh);
    if (!whole) {
      // A head on its neck, in from the edge of the paper.
      span(neckA, seatOf(PAPER_TO), nh - 0.3, nu, nh, 0.036 * size);
      return;
    }
    span(neckA, su, sh, u1, h1, 0.046 * size);
    span(neckB, u1, h1, u2, h2, 0.038 * size);
    span(neckC, u2, h2, nu, nh, 0.034 * size);
    show(body, u, h, size, -0.06, -1);
    leg(thighA, shinA, u - 0.01 * size, h - 0.045 * size, footA, size);
    leg(thighB, shinB, u + 0.03 * size, h - 0.035 * size, footB, size);
  }

  function noHeron(): void {
    for (const bone of [body, neckA, neckB, neckC, beak, thighA, shinA, thighB, shinB]) hidePart(bone);
  }

  function shadows(tick: number): void {
    noDog();
    noHeron();
    hidePart(bladeL);
    hidePart(bladeR);
    const covered = curtainAt(tick) > 0.985;
    // The first two noses.
    if (tick >= 104 && tick < 122) {
      // A shadow grows as its card comes nearer the lamp: in from small, and out again.
      sample(DOG_NOSE, tick, row);
      dog(4 * clamp01((tick - 102) / 8) * clamp01((124 - tick) / 5), false);
    } else if (tick >= 130 && tick < 183 && !covered) {
      sample(DOG_ONE, tick, row);
      dog(LIFE_DOG * clamp01((tick - 129) / 5), true);
    } else if (tick >= 244 && tick < 294) {
      sample(DOG_THREE, tick, row);
      dog(HUGE, true);
    }
    if (tick >= 116 && tick < 130) {
      sample(HERON_NOSE, tick, row);
      heron(5.5 * clamp01((tick - 114) / 8) * clamp01((132 - tick) / 5), false);
    } else if (tick >= 146 && tick < 183) {
      sample(HERON_ONE, tick, row);
      heron(AS_LIFE, true);
    } else if (tick >= 190 && tick < 237) {
      sample(HERON_TWO, tick, row);
      heron(TWICE * lerp(0.5, 1, clamp01((tick - 190) / 9)), true);
    }
    // Her scissors: up from below, the points first and the handles last, and shut.
    if (tick >= 326 && tick < 369) {
      sample(SNIP, tick, row);
      const [h, open] = row as [number, number];
      show(bladeL, CUT_F, h, 1, open);
      show(bladeR, CUT_F, h, 1, -open);
    }
  }

  /** How much of the paper is down, and how bright the lamp behind it is. */
  const unrolled = (tick: number): number => easeOutCubic(clamp01((tick - UNROLL[0]) / (UNROLL[1] - UNROLL[0])));
  const lit = (tick: number): number => smoothstep(clamp01((tick - UNROLL[1]) / 9));
  /** How far the two halves have fallen open. */
  const parted = (tick: number): number => (tick < LAND_AT ? 0 : easeOutCubic(clamp01((tick - LAND_AT) / 5)));
  /** The turn that parts a half `wide` metres across from the cut by `PARTED`. */
  const swingOf = (wide: number, tick: number): number => parted(tick) * Math.acos(1 - PARTED / wide);
  /** 1 until the last shot, which looks at the two of them alone: the theatre is struck at its cut. */
  const standing = (tick: number): number => (tick < AFTERMATH ? 1 : 0);

  function screen(tick: number): void {
    const up = easeOutCubic(clamp01((tick - 50) / 18)) * standing(tick);
    if (up <= 0.001) {
      for (const bone of [wood, sheetL, sheetR, roll, curtainL, curtainR, stool]) hidePart(bone);
      return;
    }
    const sunk = (1 - up) * (PAPER_HIGH + 0.8);
    setPart(wood, -PAPER_R, -sunk, 0, 1, -Math.PI / 2);
    const down = unrolled(tick);
    const top = PAPER_HIGH + 0.08 - sunk;
    const quarter = -Math.PI / 2;
    const sheet = (bone: Bone, along: number, yaw: number): void => {
      if (down <= 0.001) {
        hidePart(bone);
        return;
      }
      setPart(bone, -PAPER_R, top, along, 1, yaw);
      bone.scale.y = down;
    };
    // Each swings back on its outer edge, like a curtain: its cut edge stays straight.
    sheet(sheetL, PAPER_FROM, quarter + swingOf(CUT_F - PAPER_FROM, tick));
    sheet(sheetR, PAPER_TO, quarter - swingOf(PAPER_TO - CUT_F, tick));
    if (tick >= UNROLL[0] - 6 && tick < LAND_AT) {
      setPart(roll, -PAPER_R + 0.03, top - PAPER_HIGH * down, PAPER_FROM, 1, quarter);
    } else hidePart(roll);

    const drawn = curtainAt(tick);
    if (tick >= 100) {
      // Bunched at its own side while it is open.
      const wide = lerp(0.07, 1, smoothstep(drawn)) * smoothstep(clamp01((tick - 100) / 8));
      setPart(curtainL, -CURTAIN_R, -sunk, PAPER_FROM - 0.06, 1, quarter);
      setPart(curtainR, -CURTAIN_R, -sunk, PAPER_TO + 0.06, 1, -quarter);
      curtainL.scale.x = curtainR.scale.x = Math.max(0.001, wide);
    } else {
      hidePart(curtainL);
      hidePart(curtainR);
    }
    // Put there while the curtain hides everything.
    if (tick >= 290) setPart(stool, -(PAPER_R - 1.25), -sunk, CUT_F - 0.1, 1, quarter);
    else hidePart(stool);
  }

  /** Her cord: it comes down, she takes it at the top of her jump and brings it down with her. */
  function pull(tick: number): void {
    if (tick < 52 || tick >= 100) {
      hidePart(rope);
      hidePart(tassel);
      return;
    }
    let low = lerp(7, 2.12, easeOutCubic(clamp01((tick - 52) / 7)));
    if (tick >= 66) {
      const jumped = tick < 70 ? lerp(0.68, 0.6, (tick - 66) / 4) : lerp(0.6, 0, clamp01((tick - 70) / 7));
      low = jumped + lerp(1.44, 0.66, smoothstep(clamp01((tick - 68) / 12)));
    }
    if (tick >= 88) low = lerp(low, 7, easeInOutCubic(clamp01((tick - 88) / 12)));
    const top = 7.2;
    setPart(rope, 0, top, 0.27, 1);
    rope.scale.y = Math.max(0.05, top - low);
    setPart(tassel, 0, low, 0.27, 1);
  }

  /** The lamp's light on the paper: brightest behind the middle, gone where the curtain hides it anyway. */
  function paint(tick: number): void {
    const down = unrolled(tick);
    if (down <= 0.001 || standing(tick) < 0.999) return;
    const on = lit(tick);
    const top = PAPER_HIGH + 0.08;
    const low = top - PAPER_HIGH * down;
    const gap = parted(tick) * PARTED;
    const x = -PAPER_R - 0.02;
    const value = (z: number, y: number): number => {
      const near = 1 - smoothstep(clamp01((Math.hypot((z - 4.8) * 0.8, (y - 2.2)) - 0.8) / 4.4));
      return lerp(0.02, 0.42 + 0.58 * near, on);
    };
    // Nothing is laid over the gap.
    sheetLight(PAPER_FROM, CUT_F - gap, low, top, x, value);
    sheetLight(CUT_F + gap, PAPER_TO, low, top, x, value);
  }

  function sheetLight(from: number, to: number, low: number, top: number, x: number, value: (z: number, y: number) => number): void {
    const COLUMNS = 6;
    const ROWS = 6;
    const put = (z: number, y: number): void => lamp.corner(x, y, z, grey, value(z, y));
    for (let i = 0; i < COLUMNS; i++) {
      const z0 = lerp(from, to, i / COLUMNS);
      const z1 = lerp(from, to, (i + 1) / COLUMNS);
      for (let j = 0; j < ROWS; j++) {
        const y0 = lerp(low, top, j / ROWS);
        const y1 = lerp(low, top, (j + 1) / ROWS);
        put(z0, y0);
        put(z1, y0);
        put(z1, y1);
        put(z0, y0);
        put(z1, y1);
        put(z0, y1);
      }
    }
  }

  /** Through the cut: the little lamp's glow behind it, and one band of its light down across the boards. */
  function shine(tick: number): void {
    const open = parted(tick) * standing(tick);
    if (open <= 0) return;
    const fade = 1 - 0.45 * clamp01((tick - 372) / 20);
    const behindX = -(PAPER_R - 1.25);
    const z = CUT_F - 0.1;
    for (let i = 0; i < 16; i++) {
      const s = (i / 16) * Math.PI * 2;
      const t = ((i + 1) / 16) * Math.PI * 2;
      glare.corner(behindX - 0.2, 0.96, z, warm, 0.8 * open);
      glare.corner(behindX - 0.2, 0.96 + Math.sin(s) * 0.8, z + Math.cos(s) * 0.8, warm, 0);
      glare.corner(behindX - 0.2, 0.96 + Math.sin(t) * 0.8, z + Math.cos(t) * 0.8, warm, 0);
    }
    a.set(-PAPER_R - 0.1, 0.03, CUT_F - 0.55);
    b.set(-PAPER_R - 0.1, 0.03, CUT_F + 0.55);
    c.set(-2.4, 0.03, CUT_F + 1.1);
    d.set(-2.4, 0.03, CUT_F - 1.1);
    const floor = 0.5 * open * fade;
    glare.corner(a.x, a.y, a.z, warm, floor);
    glare.corner(b.x, b.y, b.z, warm, floor);
    glare.corner(c.x, c.y, c.z, warm, 0);
    glare.corner(a.x, a.y, a.z, warm, floor);
    glare.corner(c.x, c.y, c.z, warm, 0);
    glare.corner(d.x, d.y, d.z, warm, 0);
  }

  /** Long strips off the cut as it parts, and one more that sails down between the two afterwards. */
  function litter(tick: number): void {
    for (let k = 0; k < SCRAPS - 1; k++) {
      const since = tick - LAND_AT - (k % 3);
      if (since < 0 || since > 34) {
        hidePart(scraps[k]!);
        continue;
      }
      const t = since / 60;
      // From all down the cut, turning slowly as they drop.
      const z = CUT_F + (k % 2 ? 1 : -1) * (0.1 + t * (0.8 + (k % 3) * 0.4));
      const y = 0.8 + k * 0.75 - t * t * 5;
      setPart(scraps[k]!, -PAPER_R - t * (1.5 + (k % 4) * 0.6), Math.max(0.03, y), z, 1 - smoothstep(clamp01((since - 26) / 8)),
        -Math.PI / 2, since * 0.03 * k, Math.PI / 2 - 0.4 + k * 0.13 + since * 0.04 * (k % 2 ? 1 : -1));
    }
    const last = scraps[SCRAPS - 1]!;
    if (tick < 396) {
      hidePart(last);
      return;
    }
    const t = clamp01((tick - 396) / 22);
    setPart(last, -0.3 + Math.sin(t * 8) * 0.25, lerp(2.3, 0.03, t), 3 + Math.sin(t * 8) * 0.3, 1 - smoothstep(clamp01((tick - 414) / 5)),
      0.6, t < 1 ? Math.sin(t * 9) : -Math.PI / 2, Math.sin(t * 7) * 0.6);
  }

  function reset(): void {
    stand = 0;
    putOut();
    for (const bone of parts.bones) hidePart(bone);
    lamp.begin();
    lamp.end();
    glare.begin();
    glare.end();
  }

  return {
    root,
    triangles: parts.triangles + lamp.triangles + glare.triangles,
    draws: parts.draws + 2,
    bones: parts.bones.length,
    update(tick) {
      shotAt(PHANTOM_SHOTS, tick, shot);
      if (!stand && tick >= 96 && tick < 130) measure();
      lamp.begin();
      glare.begin();
      screen(tick);
      pull(tick);
      shadows(tick);
      paint(tick);
      shine(tick);
      litter(tick);
      illuminate(tick);
      lamp.end();
      glare.end();
    },
    reset,
    dispose() {
      parts.dispose();
      for (const l of [lamp, glare]) {
        l.mesh.geometry.dispose();
        (l.mesh.material as ShaderMaterial).dispose();
      }
      root.removeFromParent();
    },
  };
}
