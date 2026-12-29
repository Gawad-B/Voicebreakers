import { Vector2 } from 'three';
import { B, SIDES, sideSign } from './bones';
import { armRings, chainSkin, hand, legRings, torsoRings, torsoSkin } from './body';
import type { Section } from './body';
import { uneven } from './faceTexture';
import type { FaceSpec, Uneven } from './faceTexture';
import type { FighterDesign } from './model';
import { rigid, SHIRT_WHITE } from './meshBuilder';
import type { MeshBuilder } from './meshBuilder';
import { buildHead, buildNeck } from './head';
import type { HeadDims } from './head';
import { addChain } from './rig';
import type { Proportions, Rig } from './rig';
import { ellipsoid, extrude, gearOutline, circleOutline, loft, shell, torus, v } from './shapes';
import type { Ring } from './shapes';
import type { ChainSpec } from './springs';
import { tamsinHair, tamsinWeapon } from './tamsinHair';

export const TAMSIN_COLOURS = {
  teal: 0x1f8a8c, deep: 0x0e4a52, copper: 0xc87941, brass: 0xe0b04a, cream: SHIRT_WHITE, placket: 0xaab8dc, hair: 0x14343b,
  skin: 0xb97a56, trousers: 0x302d3f, lining: 0xc87942, boot: 0x3f2a2b, sole: 0x1e1519,
} as const;
const C = TAMSIN_COLOURS;

const PROPORTIONS: Proportions = {
  hips: [0, 0.99, 0], spine1: [0, 1.08, 0], spine2: [0, 1.18, 0], spine3: [0, 1.29, 0], neck: [0, 1.435, -0.01], head: [0, 1.515, -0.005],
  shoulder: [0.03, 1.38, 0], upperArm: [0.165, 1.4, 0], foreArm: [0.445, 1.4, 0], hand: [0.7, 1.4, 0],
  thigh: [0.085, 0.99, 0], shin: [0.09, 0.54, 0.005], foot: [0.095, 0.09, -0.01], toe: [0.097, 0.035, 0.11],
  handScale: 0.95,
};
const HEAD: HeadDims = { height: 0.272, chinY: 1.468, round: 0.95, scale: 1.15 };

const PELVIS: readonly Section[] = [[0.925, 0.075, 0.06, 0], [0.965, 0.122, 0.092, 0], [1.02, 0.118, 0.088, 0], [1.09, 0.096, 0.072, 0]];
const SHIRT: readonly Section[] = [
  [1.07, 0.096, 0.073, 0], [1.11, 0.095, 0.073, 0], [1.19, 0.11, 0.083, 0.006], [1.27, 0.135, 0.1, 0.012],
  [1.34, 0.15, 0.094, 0.006], [1.4, 0.155, 0.076, 0], [1.432, 0.112, 0.062, 0], [1.455, 0.052, 0.05, -0.008],
];

/** The split skirt of the coat: the left tail is the long one. */
export function tail(b: MeshBuilder, rig: Rig, side: 1 | -1, reach: number, bottom: number): ChainSpec {
  const x = 0.085 * side;
  const step = (1.02 - reach) / 3;
  const points = [0, 1, 2].map((i) => v(x * (1 + i * 0.15), 1.02 - step * i, -0.105 - i * 0.028));
  const bones = addChain(rig, B.hips, points);
  const ring = (y: number, colour: number): Ring => {
    const down = (1.06 - y) / 0.66;
    const along = 1.02 - y;
    const skin = along < 0.07
      ? [bones[0], B.hips, Math.min(1, 1 - along / 0.07)] as const
      : chainSkin(along, bones[0], [[bones[1], step], [bones[2], step * 2]], 0.07);
    // Deeper pleats toward the hem, and room for the thigh at the side from the hip down.
    return { p: v(0, y, -0.004 - 0.05 * down * down), rx: 0.128 + 0.095 * down + 0.07 * Math.min(1, down * 2.2), rz: 0.104 + 0.115 * down, color: colour, skin, power: 2.2, fold: 0.04 * down, turn: side };
  };
  const rows = 14;
  const rings = [ring(bottom, C.deep), ring(bottom + 0.05, C.deep), ring(bottom + 0.051, C.teal)];
  for (let i = 1; i <= rows; i++) rings.push(ring(bottom + 0.051 + ((1.07 - bottom - 0.051) * i) / rows, C.teal));
  // The front edge hangs behind the leg: ahead of it, the thigh came through the cloth.
  const [a0, a1] = side > 0 ? [0.27, Math.PI / 2 - 0.02] : [Math.PI / 2 + 0.02, Math.PI - 0.27];
  b.line = 1.3;
  shell(b, rings, { segments: 12, a0, a1, thickness: 0.008, lining: C.lining, hem: C.lining, stitched: true, thin: [0.85, 0.1] });
  b.line = 1;
  return { bones, end: v(x * 1.45, reach, -0.19), stiffness: 0.075, damping: 0.88, gravity: 5, maxAngle: 1.25, keep: { side: -1, slack: -0.05 } };
}

export function boots(b: MeshBuilder, rig: Rig): void {
  b.line = 1.3;
  for (const side of SIDES) {
    const s = sideSign(side);
    const foot = side === 'L' ? B.footL : B.footR;
    const toe = side === 'L' ? B.toeL : B.toeR;
    const x = rig.restPos[foot].x;
    const ring = (z: number, y: number, rx: number, rz: number, colour: number, bone: number): Ring =>
      ({ p: v(x, y, z), rx, rz, color: colour, skin: rigid(bone), power: 4 });
    loft(b, [ring(-0.072, 0.05, 0.032, 0.038, C.boot, foot), ring(-0.04, 0.062, 0.049, 0.05, C.boot, foot),
      ring(0.03, 0.054, 0.051, 0.042, C.boot, foot), ring(0.095, 0.042, 0.051, 0.03, C.boot, foot)], { segments: 18, capStart: true, stitched: true });
    loft(b, [ring(0.09, 0.043, 0.054, 0.032, C.copper, foot), ring(0.14, 0.038, 0.043, 0.026, C.copper, toe),
      ring(0.172, 0.03, 0.016, 0.014, C.copper, toe)], { segments: 18, capStart: true, capEnd: true });
    loft(b, [ring(-0.08, 0.014, 0.034, 0.014, C.sole, foot), ring(-0.04, 0.014, 0.054, 0.014, C.sole, foot),
      ring(0.09, 0.014, 0.056, 0.014, C.sole, foot), ring(0.172, 0.015, 0.028, 0.013, C.sole, toe)],
    { segments: 18, capStart: true, capEnd: true });
    loft(b, legRings(rig, side, [[1.42, 0.05, C.copper], [1.47, 0.056, C.copper], [1.48, 0.049, C.boot], [1.6, 0.052, C.boot, 0, 0, -0.008],
      [1.75, 0.043, C.boot], [1.9, 0.043, C.boot, 0.025, 1], [1.97, 0.047, C.boot]]), { segments: 20, side: v(s, 0, 0), capStart: true, stitched: true });
  }
  b.line = 1;
}

/** A gear worn as a pauldron: seated on the left shoulder and tipped outward, riding the shoulder bone. */
export function shoulderGear(b: MeshBuilder, centre = v(0.205, 1.445, -0.012), size = 1): void {
  const skin = rigid(B.shoulderL);
  b.line = 1.45;
  const out = v(0.45, 0.83, 0.33).normalize();
  const u = v(0, 0, -1).addScaledVector(out, out.z).normalize();
  const w = out.clone().cross(u).normalize();
  extrude(b, gearOutline(10, 0.128 * size, 0.1 * size), centre, u, w, 0.03 * size, C.brass, skin, 0, C.copper);
  torus(b, centre.clone().addScaledVector(out, 0.018 * size), u, w, 0.062 * size, 0.011 * size, C.copper, skin, 28);
  extrude(b, circleOutline(0.027 * size, 16), centre.clone().addScaledVector(out, 0.026 * size), u, w, 0.016 * size, C.deep, skin);
  b.line = 1;
}

/** Closed stand collar, a teal neckcloth bow and a buttoned placket. */
function shirtFront(b: MeshBuilder, rig: Rig): void {
  loft(b, [[1.425, 0.064], [1.45, 0.052], [1.48, 0.047]].map(([y, r]) => ({ p: v(0, y, -0.009), rx: r, rz: r, color: C.cream, skin: torsoSkin(rig, y) })),
    { segments: 24, stitched: true });
  // Small things near the face take a fine line.
  b.line = 0.7;
  loft(b, ([[1.11, 0.074], [1.19, 0.09], [1.27, 0.113], [1.34, 0.101], [1.4, 0.078], [1.43, 0.064]] as const)
    .map(([y, z]) => ({ p: v(0, y, z), rx: 0.017, rz: 0.005, color: C.placket, skin: torsoSkin(rig, y), power: 4 })),
  { segments: 10, capStart: true, capEnd: true, stitched: true });
  for (const [y, z] of [[1.33, 0.109], [1.26, 0.118], [1.19, 0.097]]) {
    extrude(b, circleOutline(0.01, 14), v(0, y, z), v(1, 0, 0), v(0, 1, 0), 0.01, C.brass, torsoSkin(rig, y));
  }

  const chest = rigid(B.spine3);
  for (const s of [1, -1]) {
    extrude(b, [new Vector2(0, 0), new Vector2(0.046 * s, 0.022), new Vector2(0.042 * s, -0.02)],
      v(0, 1.418, 0.082), v(1, 0, 0), v(0, 1, 0.3).normalize(), 0.012, C.teal, chest);
    extrude(b, [new Vector2(0, 0), new Vector2(0.032 * s, -0.052), new Vector2(0.008 * s, -0.058)],
      v(0, 1.412, 0.085), v(1, 0, 0), v(0, 1, 0.3).normalize(), 0.008, C.teal, chest);
  }
  ellipsoid(b, v(0, 1.416, 0.09), 0.012, 0.012, 0.009, C.brass, chest, 12, 8);
  b.line = 1;
}

function body(b: MeshBuilder, rig: Rig): ChainSpec[] {
  buildNeck(b, HEAD, C.skin, PROPORTIONS.neck[1], 0.04);
  const lock = b.scaled(v(0, HEAD.chinY, 0), HEAD.scale, () => {
    buildHead(b, HEAD, C.skin);
    return tamsinHair(b, rig, HEAD);
  });
  loft(b, torsoRings(rig, PELVIS, C.trousers), { segments: 28, capStart: true });
  loft(b, torsoRings(rig, SHIRT, C.cream), { segments: 28, capEnd: true });

  // Coat body: open over the shirt, wider on the left, gathered into folds at the waist.
  const coat = torsoRings(rig, SHIRT.slice(0, 7), C.teal, 0.014).map((r) => {
    const waist = Math.max(0, 1 - Math.abs(r.p.y - 1.18) / 0.065);
    return { ...r, fold: 0.03 * waist * Math.sin(r.p.y * 70), turn: r.p.y * 5 };
  });
  b.line = 1.25;
  shell(b, coat, { segments: 32, a0: -Math.PI / 2 + 0.78, a1: Math.PI * 1.5 - 0.34, thickness: 0.009, lining: C.lining, hem: C.copper, stitched: true });
  b.line = 1;
  // The coat's standing collar.
  shell(b, [[1.415, 0.085, 0.066], [1.46, 0.064, 0.064], [1.485, 0.07, 0.07]].map(([y, rx, rz]) => ({ p: v(0, y, -0.012), rx, rz, color: C.teal, skin: torsoSkin(rig, y) })),
    { segments: 24, a0: -Math.PI / 2 + 0.85, a1: Math.PI * 1.5 - 0.85, thickness: 0.007, lining: C.lining, hem: C.brass, stitched: true });
  shirtFront(b, rig);

  loft(b, torsoRings(rig, [[1.055, 0.103, 0.079, 0], [1.1, 0.101, 0.079, 0]], C.boot, 0.019), { segments: 32, stitched: true });
  extrude(b, gearOutline(8, 0.033, 0.025), v(0.012, 1.078, 0.093), v(1, 0, 0), v(0, 1, 0), 0.012, C.brass, rigid(B.spine1));

  for (const side of SIDES) {
    const s = sideSign(side);
    loft(b, armRings(rig, side, [[-0.21, 0.012, C.teal], [-0.17, 0.035, C.teal], [-0.08, 0.052, C.teal], [0.06, 0.057, C.teal], [0.2, 0.05, C.teal],
      [0.35, 0.044, C.teal], [0.6, 0.045, C.teal], [0.8, 0.039, C.teal], [0.9, 0.042, C.teal, 0.04, 2.4], [0.99, 0.038, C.teal],
      [1.09, 0.042, C.teal, 0.035, 0.8], [1.19, 0.039, C.teal], [1.45, 0.046, C.teal], [1.68, 0.047, C.teal]]),
    { segments: 20, side: v(0, 0, 1), capStart: true, thin: [0.2, 0.5] });
    const shoulder = side === 'L' ? B.shoulderL : B.shoulderR;
    const upper = side === 'L' ? B.upperArmL : B.upperArmR;
    ellipsoid(b, v(0.148 * s, 1.388, -0.002), 0.058, 0.05, 0.062, C.teal, [shoulder, upper, 0.3], 20, 12);
    // Cuffs, the outermost part of the arm.
    b.line = 1.4;
    loft(b, armRings(rig, side, [[1.62, 0.052, C.copper], [1.78, 0.05, C.copper], [1.8, 0.038, C.deep], [1.84, 0.033, C.deep]]),
      { segments: 20, side: v(0, 0, 1), capStart: true, capEnd: true, stitched: true });
    b.line = 0.65;
    loft(b, armRings(rig, side, [[1.8, 0.029, C.skin], [2.0, 0.026, C.skin]]), { segments: 14, side: v(0, 0, 1) });
    b.line = 1;
    hand(b, rig, side, C.skin, PROPORTIONS.handScale);
    loft(b, legRings(rig, side, [[-0.02, 0.07, C.trousers], [0.2, 0.079, C.trousers], [0.6, 0.061, C.trousers], [0.86, 0.051, C.trousers],
      [0.94, 0.052, C.trousers, 0.025, 1], [1.02, 0.05, C.trousers], [1.1, 0.053, C.trousers, 0, 0, -0.005],
      [1.24, 0.05, C.trousers, 0, 0, -0.008], [1.34, 0.052, C.trousers, 0.03, 2], [1.42, 0.045, C.trousers], [1.5, 0.036, C.trousers]]),
    { segments: 20, side: v(s, 0, 0), capStart: true });
  }
  boots(b, rig);
  shoulderGear(b);
  return [tail(b, rig, 1, 0.42, 0.34), tail(b, rig, -1, 0.64, 0.58), lock];
}

export const FACE: FaceSpec = {
  irisDark: '#7a3a10', iris: '#f2a93b', irisLight: '#ffdf82', lash: '#1d1016', brow: '#14343b', line: '#6a3428',
  eyeAspect: 0.66, eyeTilt: 0.09, freckles: false,
  fringe: [[-0.34, 0.38], [-0.25, 0.45], [-0.13, 0.5], [0.02, 0.55], [0.36, 0.4]], fringeShade: 'rgba(96,36,40,0.42)',
};

/** A half smile, one brow up, and her right eye a little narrower. */
export const CROOKED: Uneven = { brows: [-0.006, 0.026], eye: -1, lid: 0.2, calm: [4, 7, -9], fierce: [6, -6, -8] };

export const TAMSIN: FighterDesign = {
  id: 'tamsin',
  proportions: PROPORTIONS,
  head: HEAD,
  face: { ...FACE, over: (g, expression) => uneven(g, FACE, expression, CROOKED) },
  outline: 0x140d18,
  glow: 0xffe08a,
  ghost: 0x2fc7bd,
  body,
  weapon: tamsinWeapon,
  trail: [0.55, 1.12],
};
